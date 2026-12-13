import { z } from 'zod';
import { ComplianceStatus, DocumentType, RiskLevel } from '@prisma/client';
import { ParsedDocumentOutput } from './documentParser.js';

const DocumentExtractionSchema = z.object({
  classifiedType: z.nativeEnum(DocumentType),
  companyName: z.string().nullable(),
  gstNumber: z.string().nullable(),
  panNumber: z.string().nullable(),
  issueDate: z.string().nullable(),
  expiryDate: z.string().nullable(),
  keyFacts: z.array(z.string()),
  warnings: z.array(z.string()),
  confidenceScore: z.number().min(0).max(1),
  summary: z.string(),
});

const ComplianceEvalSchema = z.object({
  overallPercentage: z.number().min(0).max(100),
  technicalScore: z.number().min(0).max(100),
  financialScore: z.number().min(0).max(100),
  summaryExplanation: z.string(),
  results: z.array(
    z.object({
      requirementId: z.string(),
      status: z.nativeEnum(ComplianceStatus),
      scoreAwarded: z.number().min(0),
      evidenceText: z.string(),
      aiExplanation: z.string(),
      sourceDocumentName: z.string().nullable(),
    })
  ),
});

const RiskEvalSchema = z.object({
  riskLevel: z.nativeEnum(RiskLevel),
  riskScore: z.number().min(0).max(100),
  summary: z.string(),
  alerts: z.array(
    z.object({
      category: z.string(),
      severity: z.nativeEnum(RiskLevel),
      title: z.string(),
      explanation: z.string(),
      evidence: z.string(),
    })
  ),
});

export type AIProviderUsed = 'GEMINI' | 'OPENAI' | 'FALLBACK_MODE';

function detectConfiguredProvider(): { provider: AIProviderUsed; apiKey: string | null } {
  const pref = (process.env.AI_PROVIDER || 'auto').toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  const openaiKey = process.env.OPENAI_API_KEY?.trim() || '';

  if (pref === 'gemini' && geminiKey) return { provider: 'GEMINI', apiKey: geminiKey };
  if (pref === 'openai' && openaiKey) return { provider: 'OPENAI', apiKey: openaiKey };
  if (pref === 'fallback') return { provider: 'FALLBACK_MODE', apiKey: null };

  if (geminiKey) return { provider: 'GEMINI', apiKey: geminiKey };
  if (openaiKey) return { provider: 'OPENAI', apiKey: openaiKey };
  return { provider: 'FALLBACK_MODE', apiKey: null };
}

export function getAIStatus() {
  const { provider } = detectConfiguredProvider();
  return {
    configuredProvider: provider,
    isFallbackMode: provider === 'FALLBACK_MODE',
    model: provider === 'FALLBACK_MODE' ? 'deterministic-rule-nlp-v1' : process.env.AI_MODEL || 'gemini-2.5-flash',
    notice:
      provider === 'FALLBACK_MODE'
        ? 'No LLM API key configured (GEMINI_API_KEY / OPENAI_API_KEY). Running in transparent FALLBACK_MODE using deterministic OCR/PDF parsing and rule-based compliance evaluation.'
        : `Live LLM verification active via ${provider}.`,
  };
}

async function callLLMJson<T>(systemPrompt: string, userPrompt: string, schema: z.ZodType<T>): Promise<{ data: T; provider: AIProviderUsed } | null> {
  const { provider, apiKey } = detectConfiguredProvider();
  if (!apiKey || provider === 'FALLBACK_MODE') {
    return null;
  }

  try {
    let rawJsonText = '';
    if (provider === 'GEMINI') {
      const model = process.env.AI_MODEL || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        }),
      });
      if (!resp.ok) {
        console.warn(`[AI] Gemini HTTP ${resp.status}, falling back to FALLBACK_MODE.`);
        return null;
      }
      const json = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawJsonText = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } else if (provider === 'OPENAI') {
      const model = process.env.AI_MODEL?.startsWith('gpt') ? process.env.AI_MODEL : 'gpt-4o-mini';
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!resp.ok) {
        console.warn(`[AI] OpenAI HTTP ${resp.status}, falling back to FALLBACK_MODE.`);
        return null;
      }
      const json = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawJsonText = json.choices?.[0]?.message?.content || '';
    }

    const parsed = JSON.parse(rawJsonText);
    const validated = schema.parse(parsed);
    return { data: validated, provider };
  } catch (err) {
    console.warn('[AI] LLM call or Zod validation failed, using FALLBACK_MODE:', err);
    return null;
  }
}

export async function analyzeDocumentWithAI(params: {
  originalName: string;
  parsed: ParsedDocumentOutput;
  vendorName: string;
  vendorGst: string;
  vendorPan: string;
}) {
  const { parsed, originalName, vendorName, vendorGst, vendorPan } = params;

  const systemPrompt = `You are a Government e-Marketplace (GeM) procurement document verification engine.
Extract verified entities and classify the document strictly from the provided text. Return valid JSON matching the schema.`;

  const userPrompt = JSON.stringify({
    fileName: originalName,
    expectedVendor: { companyName: vendorName, gst: vendorGst, pan: vendorPan },
    regexHints: {
      gst: parsed.extractedGst,
      pan: parsed.extractedPan,
      company: parsed.extractedCompanyName,
      issueDate: parsed.extractedIssueDate?.toISOString().slice(0, 10) ?? null,
      expiryDate: parsed.extractedExpiryDate?.toISOString().slice(0, 10) ?? null,
    },
    documentTextSnippet: parsed.rawText.slice(0, 8000),
    validDocumentTypes: Object.values(DocumentType),
  });

  const aiResult = await callLLMJson(systemPrompt, userPrompt, DocumentExtractionSchema);
  if (aiResult) {
    return {
      ...aiResult.data,
      aiProvider: aiResult.provider,
      isFallbackMode: false,
    };
  }

  // Transparent FALLBACK_MODE using deterministic extracted facts
  const warnings = [...parsed.warnings];
  if (parsed.extractedGst && parsed.extractedGst !== vendorGst) {
    warnings.push(`Extracted GST (${parsed.extractedGst}) differs from registered vendor GST (${vendorGst}).`);
  }
  if (parsed.extractedPan && parsed.extractedPan !== vendorPan) {
    warnings.push(`Extracted PAN (${parsed.extractedPan}) differs from registered vendor PAN (${vendorPan}).`);
  }

  const keyFacts: string[] = [];
  if (parsed.extractedCompanyName) keyFacts.push(`Entity: ${parsed.extractedCompanyName}`);
  if (parsed.extractedGst) keyFacts.push(`GSTIN: ${parsed.extractedGst}`);
  if (parsed.extractedPan) keyFacts.push(`PAN: ${parsed.extractedPan}`);
  if (parsed.extractedUdyam) keyFacts.push(`Udyam: ${parsed.extractedUdyam}`);
  if (parsed.extractedCin) keyFacts.push(`CIN: ${parsed.extractedCin}`);
  if (parsed.detectedKeywords.length > 0) keyFacts.push(`Keywords: ${parsed.detectedKeywords.slice(0, 6).join(', ')}`);

  return {
    classifiedType: parsed.classifiedType,
    companyName: parsed.extractedCompanyName,
    gstNumber: parsed.extractedGst,
    panNumber: parsed.extractedPan,
    issueDate: parsed.extractedIssueDate ? parsed.extractedIssueDate.toISOString().slice(0, 10) : null,
    expiryDate: parsed.extractedExpiryDate ? parsed.extractedExpiryDate.toISOString().slice(0, 10) : null,
    keyFacts,
    warnings,
    confidenceScore: parsed.confidenceScore,
    summary: `[FALLBACK_MODE - Deterministic Parser] Extracted ${parsed.rawText.length} characters via ${parsed.extractionMethod}. Classified as ${parsed.classifiedType}.`,
    aiProvider: 'FALLBACK_MODE' as AIProviderUsed,
    isFallbackMode: true,
  };
}

export interface RequirementForEval {
  id: string;
  code: string;
  title: string;
  description: string;
  category: string;
  isMandatory: boolean;
  requiredDocType: DocumentType | null;
  weight: number;
  expectedRuleJson: unknown;
}

export interface DocForEval {
  id: string;
  originalName: string;
  documentType: DocumentType;
  classifiedType: DocumentType | null;
  isExpired: boolean;
  expiryDate: Date | null;
  rawText: string;
  extractedGst: string | null;
  extractedPan: string | null;
}

export async function evaluateComplianceWithAI(params: {
  tenderTitle: string;
  tenderEstimatedValue: number;
  minTurnoverCr: number;
  minExperienceYears: number;
  quotedAmount: number;
  vendor: {
    companyName: string;
    gstNumber: string;
    panNumber: string;
    annualTurnoverCr: number;
    yearsOfExperience: number;
    msmeRegistered: boolean;
  };
  requirements: RequirementForEval[];
  documents: DocForEval[];
}) {
  const { tenderTitle, tenderEstimatedValue, minTurnoverCr, minExperienceYears, quotedAmount, vendor, requirements, documents } = params;

  const systemPrompt = `You are an automated GeM Bid Compliance Engine.
Evaluate each TenderRequirement strictly against the vendor profile and extracted document texts.
IMPORTANT: Never invent missing evidence. Cite exact document names and text snippets. Mark missing mandatory documents as MISSING and expired certificates as FAILED or WARNING.
Return JSON matching the schema with requirementId matching each input requirement's id.`;

  const userPrompt = JSON.stringify({
    tender: { tenderTitle, tenderEstimatedValue, minTurnoverCr, minExperienceYears },
    bid: { quotedAmount },
    vendor,
    requirements,
    uploadedDocuments: documents.map((d) => ({
      originalName: d.originalName,
      documentType: d.classifiedType || d.documentType,
      isExpired: d.isExpired,
      expiryDate: d.expiryDate?.toISOString().slice(0, 10) ?? null,
      extractedGst: d.extractedGst,
      extractedPan: d.extractedPan,
      textExcerpt: d.rawText.slice(0, 2500),
    })),
  });

  const aiResult = await callLLMJson(systemPrompt, userPrompt, ComplianceEvalSchema);
  if (aiResult && aiResult.data.results.length > 0) {
    return {
      ...aiResult.data,
      aiProvider: aiResult.provider,
      isFallbackMode: false,
    };
  }

  // Deterministic FALLBACK_MODE Compliance Engine
  const results: Array<{
    requirementId: string;
    status: ComplianceStatus;
    scoreAwarded: number;
    maxScore: number;
    evidenceText: string;
    aiExplanation: string;
    sourceDocumentName: string | null;
  }> = [];

  let totalWeight = 0;
  let earnedWeight = 0;
  let techWeight = 0;
  let techEarned = 0;
  let finWeight = 0;
  let finEarned = 0;

  for (const req of requirements) {
    const maxScore = req.weight || 10;
    totalWeight += maxScore;

    const matchingDoc = req.requiredDocType
      ? documents.find((d) => d.documentType === req.requiredDocType || d.classifiedType === req.requiredDocType)
      : documents.find((d) => {
          const keywords = req.title.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
          const hay = `${d.originalName} ${d.rawText}`.toLowerCase();
          return keywords.some((kw) => hay.includes(kw));
        });

    let status: ComplianceStatus = 'PASSED';
    let scoreAwarded = maxScore;
    let evidenceText = '';
    let aiExplanation = '';
    const sourceDocumentName = matchingDoc?.originalName ?? null;

    if (req.category === 'FINANCIAL' && req.title.toLowerCase().includes('turnover')) {
      if (vendor.annualTurnoverCr >= minTurnoverCr) {
        status = 'PASSED';
        scoreAwarded = maxScore;
        evidenceText = `Vendor declared annual turnover: INR ${vendor.annualTurnoverCr} Cr (Required: >= ${minTurnoverCr} Cr).`;
        aiExplanation = `[FALLBACK_MODE] Financial turnover threshold satisfied (${vendor.annualTurnoverCr} Cr >= ${minTurnoverCr} Cr).`;
      } else {
        status = 'FAILED';
        scoreAwarded = 0;
        evidenceText = `Vendor turnover INR ${vendor.annualTurnoverCr} Cr is below tender requirement INR ${minTurnoverCr} Cr.`;
        aiExplanation = `[FALLBACK_MODE] Failed minimum turnover criterion by ${(minTurnoverCr - vendor.annualTurnoverCr).toFixed(2)} Cr.`;
      }
    } else if (req.category === 'EXPERIENCE') {
      if (vendor.yearsOfExperience >= minExperienceYears) {
        status = 'PASSED';
        scoreAwarded = maxScore;
        evidenceText = `Vendor experience: ${vendor.yearsOfExperience} years (Minimum required: ${minExperienceYears} years).`;
        aiExplanation = `[FALLBACK_MODE] Experience requirement met (${vendor.yearsOfExperience} yrs >= ${minExperienceYears} yrs).`;
      } else {
        status = 'FAILED';
        scoreAwarded = 0;
        evidenceText = `Vendor experience ${vendor.yearsOfExperience} years < required ${minExperienceYears} years.`;
        aiExplanation = `[FALLBACK_MODE] Insufficient years of operational experience.`;
      }
    } else if (req.category === 'FINANCIAL' && quotedAmount > tenderEstimatedValue * 1.25) {
      status = 'WARNING';
      scoreAwarded = maxScore * 0.5;
      evidenceText = `Quoted bid INR ${quotedAmount.toLocaleString('en-IN')} exceeds estimated value INR ${tenderEstimatedValue.toLocaleString('en-IN')} by >25%.`;
      aiExplanation = `[FALLBACK_MODE] Financial quote is significantly above tender estimate; requires Financial Officer justification.`;
    } else if (req.requiredDocType && !matchingDoc) {
      status = req.isMandatory ? 'MISSING' : 'WARNING';
      scoreAwarded = req.isMandatory ? 0 : maxScore * 0.4;
      evidenceText = `No uploaded document classified as ${req.requiredDocType}.`;
      aiExplanation = `[FALLBACK_MODE] Mandatory supporting document (${req.requiredDocType}) was not found in bid submission.`;
    } else if (matchingDoc?.isExpired) {
      status = 'FAILED';
      scoreAwarded = 0;
      evidenceText = `Document "${matchingDoc.originalName}" expired on ${matchingDoc.expiryDate?.toISOString().slice(0, 10) || 'unknown date'}.`;
      aiExplanation = `[FALLBACK_MODE] Supporting certificate is expired and invalid for current procurement cycle.`;
    } else if (matchingDoc) {
      const gstMismatch = matchingDoc.extractedGst && matchingDoc.extractedGst !== vendor.gstNumber;
      if (gstMismatch) {
        status = 'WARNING';
        scoreAwarded = maxScore * 0.5;
        evidenceText = `Extracted GST ${matchingDoc.extractedGst} in ${matchingDoc.originalName} mismatches vendor profile GST ${vendor.gstNumber}.`;
        aiExplanation = `[FALLBACK_MODE] Document present, but GSTIN inconsistency flagged for officer verification.`;
      } else {
        status = 'PASSED';
        scoreAwarded = maxScore;
        const snippet = matchingDoc.rawText.slice(0, 180).replace(/\s+/g, ' ');
        evidenceText = snippet ? `Verified in ${matchingDoc.originalName}: "${snippet}..."` : `Document ${matchingDoc.originalName} uploaded and matched type ${matchingDoc.classifiedType || matchingDoc.documentType}.`;
        aiExplanation = `[FALLBACK_MODE] Requirement verified against submitted document ${matchingDoc.originalName}.`;
      }
    } else {
      status = documents.length > 0 ? 'WARNING' : 'MISSING';
      scoreAwarded = documents.length > 0 ? maxScore * 0.6 : 0;
      evidenceText = documents.length > 0 ? `Evaluated across ${documents.length} submitted document(s); no explicit keyword match.` : 'No bid documents uploaded.';
      aiExplanation = `[FALLBACK_MODE] Requires human officer verification of technical specification annexure.`;
    }

    earnedWeight += scoreAwarded;
    if (req.category === 'FINANCIAL') {
      finWeight += maxScore;
      finEarned += scoreAwarded;
    } else {
      techWeight += maxScore;
      techEarned += scoreAwarded;
    }

    results.push({
      requirementId: req.id,
      status,
      scoreAwarded: Number(scoreAwarded.toFixed(1)),
      maxScore,
      evidenceText,
      aiExplanation,
      sourceDocumentName,
    });
  }

  const overallPercentage = totalWeight > 0 ? Number(((earnedWeight / totalWeight) * 100).toFixed(1)) : 0;
  const technicalScore = techWeight > 0 ? Number(((techEarned / techWeight) * 100).toFixed(1)) : overallPercentage;
  const financialScore = finWeight > 0 ? Number(((finEarned / finWeight) * 100).toFixed(1)) : overallPercentage;

  const passedCount = results.filter((r) => r.status === 'PASSED').length;
  const failedCount = results.filter((r) => r.status === 'FAILED').length;
  const missingCount = results.filter((r) => r.status === 'MISSING').length;
  const warningCount = results.filter((r) => r.status === 'WARNING').length;

  return {
    overallPercentage,
    technicalScore,
    financialScore,
    summaryExplanation: `[FALLBACK_MODE - Deterministic Compliance Engine] Evaluated ${requirements.length} tender requirements: ${passedCount} passed, ${warningCount} warnings, ${failedCount} failed, ${missingCount} missing. Final procurement decision requires authorised officer review.`,
    results,
    aiProvider: 'FALLBACK_MODE' as AIProviderUsed,
    isFallbackMode: true,
  };
}

export interface RiskAlertItem {
  category: string;
  severity: RiskLevel;
  title: string;
  explanation: string;
  evidence: string;
}

export async function assessRiskWithAI(params: {
  bidId: string;
  bidNumber: string;
  quotedAmount: number;
  tenderEstimatedValue: number;
  vendor: { id: string; companyName: string; gstNumber: string; panNumber: string };
  documents: Array<{
    id: string;
    originalName: string;
    fileHash: string;
    isExpired: boolean;
    expiryDate: Date | null;
    extractedGst: string | null;
    extractedPan: string | null;
  }>;
  duplicateDocsAcrossOtherBids: Array<{ originalName: string; otherBidNumber: string; otherVendorName: string; fileHash: string }>;
  peerBidQuotes: number[];
}) {
  const alerts: RiskAlertItem[] = [];
  let riskScore = 8; // baseline

  // 1. Duplicate document hash check across different bids/vendors
  for (const dup of params.duplicateDocsAcrossOtherBids) {
    riskScore += 35;
    alerts.push({
      category: 'DUPLICATE_DOCUMENT',
      severity: 'HIGH',
      title: 'Duplicate Document Hash Detected Across Bids',
      explanation: `File "${dup.originalName}" has an identical SHA-256 fingerprint to a document submitted in bid ${dup.otherBidNumber} by ${dup.otherVendorName}. This may indicate bid rigging or shared documentation.`,
      evidence: `SHA-256: ${dup.fileHash.slice(0, 16)}... | Conflicting Bid: ${dup.otherBidNumber}`,
    });
  }

  // 2. Expired certificate detection
  const expiredDocs = params.documents.filter((d) => d.isExpired);
  for (const exp of expiredDocs) {
    riskScore += 22;
    alerts.push({
      category: 'EXPIRED_CERTIFICATE',
      severity: 'MEDIUM',
      title: `Expired Certificate: ${exp.originalName}`,
      explanation: `Uploaded certificate "${exp.originalName}" has passed its validity date and cannot satisfy active tender compliance.`,
      evidence: `Extracted Expiry Date: ${exp.expiryDate?.toISOString().slice(0, 10) || 'Expired'}`,
    });
  }

  // 3. Inconsistent GST / PAN details
  for (const doc of params.documents) {
    if (doc.extractedGst && doc.extractedGst !== params.vendor.gstNumber) {
      riskScore += 30;
      alerts.push({
        category: 'VENDOR_INCONSISTENCY',
        severity: 'HIGH',
        title: 'GSTIN Mismatch Between Document and Vendor Profile',
        explanation: `GSTIN extracted from "${doc.originalName}" does not match the registered GSTIN of ${params.vendor.companyName}.`,
        evidence: `Document GSTIN: ${doc.extractedGst} vs Registered GSTIN: ${params.vendor.gstNumber}`,
      });
    }
    if (doc.extractedPan && doc.extractedPan !== params.vendor.panNumber) {
      riskScore += 25;
      alerts.push({
        category: 'VENDOR_INCONSISTENCY',
        severity: 'HIGH',
        title: 'PAN Mismatch Detected in Uploaded Document',
        explanation: `PAN number extracted from "${doc.originalName}" differs from vendor's registered PAN.`,
        evidence: `Document PAN: ${doc.extractedPan} vs Registered PAN: ${params.vendor.panNumber}`,
      });
    }
  }

  // 4. Unusual bidding pattern (abnormally low predatory bid < 60% of estimate or > 130% of estimate)
  if (params.tenderEstimatedValue > 0) {
    const ratio = params.quotedAmount / params.tenderEstimatedValue;
    if (ratio < 0.6) {
      riskScore += 24;
      alerts.push({
        category: 'UNUSUAL_BIDDING_PATTERN',
        severity: 'MEDIUM',
        title: 'Abnormally Low Quoted Price (Predatory / Execution Risk)',
        explanation: `Quoted bid amount is ${(ratio * 100).toFixed(1)}% of the estimated tender value, which is >40% below benchmark.`,
        evidence: `Quoted: INR ${params.quotedAmount.toLocaleString('en-IN')} vs Estimate: INR ${params.tenderEstimatedValue.toLocaleString('en-IN')}`,
      });
    } else if (ratio > 1.3) {
      riskScore += 18;
      alerts.push({
        category: 'UNUSUAL_BIDDING_PATTERN',
        severity: 'MEDIUM',
        title: 'Quoted Bid Significantly Above Tender Estimate',
        explanation: `Quoted bid amount is ${(ratio * 100).toFixed(1)}% of estimated value, exceeding standard +30% variance threshold.`,
        evidence: `Quoted: INR ${params.quotedAmount.toLocaleString('en-IN')} vs Estimate: INR ${params.tenderEstimatedValue.toLocaleString('en-IN')}`,
      });
    }
  }

  // 5. Missing documents check
  if (params.documents.length === 0) {
    riskScore += 30;
    alerts.push({
      category: 'INCOMPLETE_SUBMISSION',
      severity: 'HIGH',
      title: 'Zero Supporting Documents Attached',
      explanation: 'Bid was submitted without any verifiable supporting documentation.',
      evidence: 'Document count: 0',
    });
  }

  riskScore = Math.min(100, riskScore);
  const riskLevel: RiskLevel = riskScore >= 60 ? 'HIGH' : riskScore >= 30 ? 'MEDIUM' : 'LOW';

  // Optionally enrich with LLM narrative if API key is configured
  const systemPrompt = `You are a GeM Procurement Fraud & Risk Analyst. Review the deterministic risk findings and bid metrics and return a concise JSON risk assessment. Keep all deterministic evidence accurate.`;
  const aiResult = await callLLMJson(
    systemPrompt,
    JSON.stringify({
      bidNumber: params.bidNumber,
      vendor: params.vendor,
      quotedAmount: params.quotedAmount,
      tenderEstimatedValue: params.tenderEstimatedValue,
      deterministicRiskScore: riskScore,
      deterministicAlerts: alerts,
    }),
    RiskEvalSchema
  );

  if (aiResult) {
    return {
      riskLevel: aiResult.data.riskLevel,
      riskScore: Math.max(riskScore, aiResult.data.riskScore),
      duplicateDetected: params.duplicateDocsAcrossOtherBids.length > 0,
      expiredCertsCount: expiredDocs.length,
      summary: aiResult.data.summary,
      alerts: aiResult.data.alerts.length > 0 ? aiResult.data.alerts : alerts,
      aiProvider: aiResult.provider,
      isFallbackMode: false,
    };
  }

  return {
    riskLevel,
    riskScore,
    duplicateDetected: params.duplicateDocsAcrossOtherBids.length > 0,
    expiredCertsCount: expiredDocs.length,
    summary:
      alerts.length === 0
        ? `[FALLBACK_MODE] No anomalies, duplicate hashes, or identity mismatches detected across ${params.documents.length} document(s).`
        : `[FALLBACK_MODE] Identified ${alerts.length} risk indicator(s) (${riskLevel} Risk, score ${riskScore}/100). Authorised officer review required.`,
    alerts,
    aiProvider: 'FALLBACK_MODE' as AIProviderUsed,
    isFallbackMode: true,
  };
}
