import fs from 'node:fs';
import path from 'node:path';
import mammoth from 'mammoth';
import { createRequire } from 'node:module';
import { DocumentType } from '@prisma/client';

const require = createRequire(import.meta.url);
// pdf-parse v1 exports a function directly via CommonJS
const pdfParse = require('pdf-parse') as (buffer: Buffer) => Promise<{ text: string; numpages: number; info?: Record<string, unknown> }>;

export interface ParsedDocumentOutput {
  rawText: string;
  extractionMethod: 'PDF_TEXT' | 'TESSERACT_OCR' | 'DOCX_MAMMOTH' | 'PLAIN_TEXT' | 'HYBRID';
  pageCount: number;
  extractedGst: string | null;
  extractedPan: string | null;
  extractedCin: string | null;
  extractedUdyam: string | null;
  extractedCompanyName: string | null;
  extractedIssueDate: Date | null;
  extractedExpiryDate: Date | null;
  isExpired: boolean;
  classifiedType: DocumentType;
  confidenceScore: number;
  detectedKeywords: string[];
  monetaryValuesInr: number[];
  warnings: string[];
}

const GST_REGEX = /\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]\b/g;
const PAN_REGEX = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
const CIN_REGEX = /\b[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}\b/g;
const UDYAM_REGEX = /\bUDYAM-[A-Z]{2}-\d{2}-\d{7}\b/gi;

function parseDateFlexible(raw: string): Date | null {
  const cleaned = raw.trim();
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = cleaned.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]) - 1;
    const year = Number(dmy[3]);
    const d = new Date(Date.UTC(year, month, day));
    if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() === year) return d;
  }
  // YYYY-MM-DD
  const ymd = cleaned.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (ymd) {
    const d = new Date(Date.UTC(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3])));
    if (!Number.isNaN(d.getTime())) return d;
  }
  const parsed = new Date(cleaned);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function extractLabeledDate(text: string, labels: string[]): Date | null {
  for (const label of labels) {
    const pattern = new RegExp(
      `(?:${label})[^\\n:]{0,25}[:\\s]+(\\d{1,2}[\\/\\-]\\d{1,2}[\\/\\-]\\d{4}|\\d{4}[\\/\\-]\\d{1,2}[\\/\\-]\\d{1,2}|\\d{1,2}\\s+[A-Za-z]{3,9}\\s+\\d{4})`,
      'i'
    );
    const match = text.match(pattern);
    if (match?.[1]) {
      const parsed = parseDateFlexible(match[1]);
      if (parsed) return parsed;
    }
  }
  return null;
}

function extractCompanyName(text: string): string | null {
  const patterns = [
    /(?:Legal Name|Trade Name|Company Name|Name of Bidder|M\/s|Vendor Name|Certified that)\s*[:\-]?\s*([A-Z0-9][A-Za-z0-9\s&.,()'-]{3,70}(?:Pvt\.?\s*Ltd\.?|Private Limited|LLP|Limited|Ltd\.?|Enterprises|Solutions|Systems|Technologies|Industries|Corp\.?))/i,
    /([A-Z][A-Za-z0-9\s&.,'-]{2,55}\s+(?:Private Limited|Pvt\.?\s*Ltd\.?|LLP|Limited|Industries|Technologies|Solutions))/,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m?.[1]) {
      return m[1].replace(/\s+/g, ' ').trim();
    }
  }
  return null;
}

function classifyDocument(text: string, fileName: string): { type: DocumentType; confidence: number; keywords: string[] } {
  const combined = `${fileName} ${text}`.toLowerCase();
  const scores: Array<{ type: DocumentType; hits: string[]; weight: number }> = [
    { type: 'GST_CERTIFICATE', hits: ['gstin', 'goods and services tax', 'form gst reg', 'gst certificate'], weight: 0 },
    { type: 'PAN_CARD', hits: ['permanent account number', 'income tax department', 'pan card', 'pan no'], weight: 0 },
    { type: 'INCORPORATION_CERTIFICATE', hits: ['certificate of incorporation', 'registrar of companies', 'corporate identity number', 'cin'], weight: 0 },
    { type: 'TURNOVER_CERTIFICATE', hits: ['annual turnover', 'chartered accountant', 'udin', 'balance sheet', 'financial statement', 'net worth'], weight: 0 },
    { type: 'ISO_CERTIFICATE', hits: ['iso 9001', 'iso 27001', 'iso 14001', 'iso/iec', 'quality management system', 'certification body'], weight: 0 },
    { type: 'EXPERIENCE_CERTIFICATE', hits: ['work order', 'completion certificate', 'past performance', 'experience certificate', 'satisfactorily completed'], weight: 0 },
    { type: 'TECHNICAL_PROPOSAL', hits: ['technical proposal', 'technical compliance', 'bill of material', 'specifications', 'architecture', 'sla'], weight: 0 },
    { type: 'FINANCIAL_BOQ', hits: ['boq', 'bill of quantities', 'price schedule', 'quoted price', 'unit rate', 'total bid value'], weight: 0 },
    { type: 'EMD_RECEIPT', hits: ['earnest money deposit', 'emd', 'bank guarantee', 'bid security', 'utr'], weight: 0 },
    { type: 'MSME_CERTIFICATE', hits: ['udyam', 'msme', 'micro, small and medium', 'nsic'], weight: 0 },
    { type: 'MAKE_IN_INDIA_DECLARATION', hits: ['make in india', 'local content', 'class-i local supplier', 'dpiit', 'mii'], weight: 0 },
  ];

  const allKeywords: string[] = [];
  for (const entry of scores) {
    for (const kw of entry.hits) {
      if (combined.includes(kw)) {
        entry.weight += kw.length > 6 ? 2 : 1;
        allKeywords.push(kw);
      }
    }
  }

  scores.sort((a, b) => b.weight - a.weight);
  if (scores[0].weight > 0) {
    const conf = Math.min(0.97, 0.58 + scores[0].weight * 0.08);
    return { type: scores[0].type, confidence: Number(conf.toFixed(2)), keywords: [...new Set(allKeywords)] };
  }
  return { type: 'OTHER', confidence: 0.45, keywords: [] };
}

function extractMonetaryValues(text: string): number[] {
  const matches = text.match(/(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)/gi) || [];
  const nums: number[] = [];
  for (const m of matches) {
    const cleaned = m.replace(/[^\d.]/g, '');
    const n = Number(cleaned);
    if (!Number.isNaN(n) && n > 0) nums.push(n);
  }
  return nums.slice(0, 15);
}

async function runImageOcr(filePath: string): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng');
  try {
    const result = await worker.recognize(filePath);
    return result.data.text || '';
  } finally {
    await worker.terminate();
  }
}

export async function parseDocumentFile(filePath: string, mimeType: string, originalName: string): Promise<ParsedDocumentOutput> {
  const ext = path.extname(originalName || filePath).toLowerCase();
  const warnings: string[] = [];
  let rawText = '';
  let pageCount = 1;
  let extractionMethod: ParsedDocumentOutput['extractionMethod'] = 'PLAIN_TEXT';

  if (ext === '.pdf' || mimeType === 'application/pdf') {
    const buffer = fs.readFileSync(filePath);
    try {
      const parsed = await pdfParse(buffer);
      rawText = (parsed.text || '').trim();
      pageCount = parsed.numpages || 1;
      extractionMethod = 'PDF_TEXT';
    } catch (pdfErr) {
      warnings.push(`PDF parser encountered non-standard PDF structure (${pdfErr instanceof Error ? pdfErr.message : 'parse error'}). Falling back to raw text extraction.`);
      rawText = buffer.toString('latin1').replace(/[^\x20-\x7E\n\r]/g, ' ').replace(/\s+/g, ' ').trim();
      extractionMethod = 'HYBRID';
    }
    if (rawText.length < 40) {
      warnings.push('PDF contains minimal embedded text (likely scanned image PDF). Manual or image OCR review advised.');
      extractionMethod = 'HYBRID';
    }
  } else if (ext === '.docx' || mimeType.includes('wordprocessingml')) {
    const result = await mammoth.extractRawText({ path: filePath });
    rawText = (result.value || '').trim();
    extractionMethod = 'DOCX_MAMMOTH';
  } else if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext) || mimeType.startsWith('image/')) {
    rawText = (await runImageOcr(filePath)).trim();
    extractionMethod = 'TESSERACT_OCR';
    if (rawText.length < 20) {
      warnings.push('Low OCR text yield from image; verify scan resolution.');
    }
  } else {
    rawText = fs.readFileSync(filePath, 'utf8').trim();
    extractionMethod = 'PLAIN_TEXT';
  }

  const upperText = rawText.toUpperCase();
  const gstMatch = upperText.match(GST_REGEX);
  const panMatch = upperText.match(PAN_REGEX);
  const cinMatch = upperText.match(CIN_REGEX);
  const udyamMatch = upperText.match(UDYAM_REGEX);

  const extractedGst = gstMatch?.[0] ?? null;
  // GST contains PAN as chars 2..12; prefer standalone PAN if different or extract from GST
  const extractedPan = panMatch?.find((p) => !extractedGst || extractedGst.includes(p)) ?? panMatch?.[0] ?? (extractedGst ? extractedGst.slice(2, 12) : null);
  const extractedCin = cinMatch?.[0] ?? null;
  const extractedUdyam = udyamMatch?.[0]?.toUpperCase() ?? null;

  const extractedIssueDate = extractLabeledDate(rawText, ['Date of Issue', 'Issued On', 'Issue Date', 'Date of Registration', 'Registration Date']);
  const extractedExpiryDate = extractLabeledDate(rawText, ['Valid Until', 'Valid Upto', 'Expiry Date', 'Valid Till', 'Validity', 'Expires On']);

  const now = new Date();
  const isExpired = extractedExpiryDate ? extractedExpiryDate.getTime() < now.getTime() : false;
  if (isExpired && extractedExpiryDate) {
    warnings.push(`Document appears expired as of ${extractedExpiryDate.toISOString().slice(0, 10)}.`);
  }

  const classified = classifyDocument(rawText, originalName);
  const extractedCompanyName = extractCompanyName(rawText);
  const monetaryValuesInr = extractMonetaryValues(rawText);

  return {
    rawText,
    extractionMethod,
    pageCount,
    extractedGst,
    extractedPan,
    extractedCin,
    extractedUdyam,
    extractedCompanyName,
    extractedIssueDate,
    extractedExpiryDate,
    isExpired,
    classifiedType: classified.type,
    confidenceScore: classified.confidence,
    detectedKeywords: classified.keywords,
    monetaryValuesInr,
    warnings,
  };
}
