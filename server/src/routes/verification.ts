import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { parseDocumentFile } from '../services/documentParser.js';
import { analyzeDocumentWithAI, assessRiskWithAI, evaluateComplianceWithAI, getAIStatus } from '../services/aiService.js';
import { createNotification, logAudit } from '../utils/audit.js';
import { BidStatus, EvaluationDecision, VerificationStatus } from '@prisma/client';

const router = Router();

router.get('/status', authenticate, (_req, res) => {
  res.json(getAIStatus());
});

// Run OCR/PDF extraction + AI Document Verification + Automated Compliance + AI Risk on a bid
router.post('/bids/:bidId/run', authenticate, requireRoles('SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'EVALUATION_OFFICER', 'VENDOR'), async (req, res) => {
  try {
    const bidId = String(req.params.bidId);
    const bid = await prisma.bid.findUnique({
      where: { id: bidId },
      include: {
        vendor: true,
        tender: { include: { requirements: { orderBy: { code: 'asc' } } } },
        documents: true,
      },
    });

    if (!bid) {
      res.status(404).json({ error: 'Bid not found' });
      return;
    }

    if (req.user!.role === 'VENDOR' && req.user!.vendorId !== bid.vendorId) {
      res.status(403).json({ error: 'Vendors can only verify their own bids' });
      return;
    }

    await prisma.bid.update({ where: { id: bid.id }, data: { status: BidStatus.UNDER_VERIFICATION } });

    // Step 1: Parse & verify every document
    const processedDocs = [];
    for (const doc of bid.documents) {
      const parsed = await parseDocumentFile(doc.filePath, doc.mimeType, doc.originalName);
      const aiDoc = await analyzeDocumentWithAI({
        originalName: doc.originalName,
        parsed,
        vendorName: bid.vendor.companyName,
        vendorGst: bid.vendor.gstNumber,
        vendorPan: bid.vendor.panNumber,
      });

      const expiryDate = aiDoc.expiryDate ? new Date(aiDoc.expiryDate) : parsed.extractedExpiryDate;
      const isExpired = expiryDate ? expiryDate.getTime() < Date.now() : parsed.isExpired;
      const verStatus: VerificationStatus = isExpired
        ? VerificationStatus.EXPIRED
        : aiDoc.warnings.length > 0
          ? VerificationStatus.NEEDS_REVIEW
          : VerificationStatus.VERIFIED;

      await prisma.bidDocument.update({
        where: { id: doc.id },
        data: {
          classifiedType: aiDoc.classifiedType,
          verificationStatus: verStatus,
          isExpired,
          expiryDate,
        },
      });

      await prisma.documentExtraction.upsert({
        where: { bidDocumentId: doc.id },
        update: {
          extractionMethod: parsed.extractionMethod,
          aiProvider: aiDoc.aiProvider,
          isFallbackMode: aiDoc.isFallbackMode,
          rawText: parsed.rawText.slice(0, 50000),
          structuredDataJson: aiDoc as object,
          extractedGst: aiDoc.gstNumber || parsed.extractedGst,
          extractedPan: aiDoc.panNumber || parsed.extractedPan,
          extractedCompanyName: aiDoc.companyName || parsed.extractedCompanyName,
          extractedIssueDate: aiDoc.issueDate ? new Date(aiDoc.issueDate) : parsed.extractedIssueDate,
          extractedExpiryDate: expiryDate,
          confidenceScore: aiDoc.confidenceScore,
          warningsJson: aiDoc.warnings,
        },
        create: {
          bidDocumentId: doc.id,
          extractionMethod: parsed.extractionMethod,
          aiProvider: aiDoc.aiProvider,
          isFallbackMode: aiDoc.isFallbackMode,
          rawText: parsed.rawText.slice(0, 50000),
          structuredDataJson: aiDoc as object,
          extractedGst: aiDoc.gstNumber || parsed.extractedGst,
          extractedPan: aiDoc.panNumber || parsed.extractedPan,
          extractedCompanyName: aiDoc.companyName || parsed.extractedCompanyName,
          extractedIssueDate: aiDoc.issueDate ? new Date(aiDoc.issueDate) : parsed.extractedIssueDate,
          extractedExpiryDate: expiryDate,
          confidenceScore: aiDoc.confidenceScore,
          warningsJson: aiDoc.warnings,
        },
      });

      processedDocs.push({
        id: doc.id,
        originalName: doc.originalName,
        documentType: doc.documentType,
        classifiedType: aiDoc.classifiedType,
        fileHash: doc.fileHash,
        isExpired,
        expiryDate,
        rawText: parsed.rawText,
        extractedGst: aiDoc.gstNumber || parsed.extractedGst,
        extractedPan: aiDoc.panNumber || parsed.extractedPan,
      });
    }

    // Step 2: Automated Compliance Engine
    const complianceOutput = await evaluateComplianceWithAI({
      tenderTitle: bid.tender.title,
      tenderEstimatedValue: bid.tender.estimatedValue,
      minTurnoverCr: bid.tender.minTurnoverCr,
      minExperienceYears: bid.tender.minExperienceYears,
      quotedAmount: bid.quotedAmount,
      vendor: bid.vendor,
      requirements: bid.tender.requirements,
      documents: processedDocs,
    });

    const passedCount = complianceOutput.results.filter((r) => r.status === 'PASSED').length;
    const failedCount = complianceOutput.results.filter((r) => r.status === 'FAILED').length;
    const missingCount = complianceOutput.results.filter((r) => r.status === 'MISSING').length;
    const warningCount = complianceOutput.results.filter((r) => r.status === 'WARNING').length;

    const complianceCheck = await prisma.complianceCheck.create({
      data: {
        bidId: bid.id,
        overallPercentage: complianceOutput.overallPercentage,
        technicalScore: complianceOutput.technicalScore,
        financialScore: complianceOutput.financialScore,
        passedCount,
        failedCount,
        missingCount,
        warningCount,
        aiProvider: complianceOutput.aiProvider,
        isFallbackMode: complianceOutput.isFallbackMode,
        summaryExplanation: complianceOutput.summaryExplanation,
        rawAiOutputJson: complianceOutput as object,
        results: {
          create: complianceOutput.results.map((r) => {
            const reqMatch = bid.tender.requirements.find((tr) => tr.id === r.requirementId);
            return {
              tenderRequirementId: r.requirementId,
              status: r.status,
              scoreAwarded: r.scoreAwarded,
              maxScore: reqMatch?.weight || 10,
              evidenceText: r.evidenceText,
              aiExplanation: r.aiExplanation,
              sourceDocumentName: r.sourceDocumentName,
            };
          }),
        },
      },
      include: { results: { include: { tenderRequirement: true } } },
    });

    // Step 3: Risk & Fraud Detection Engine (check duplicate hashes across OTHER bids)
    const hashes = processedDocs.map((d) => d.fileHash);
    const conflictingDocs =
      hashes.length > 0
        ? await prisma.bidDocument.findMany({
            where: {
              fileHash: { in: hashes },
              bidId: { not: bid.id },
            },
            include: {
              bid: {
                include: { vendor: { select: { companyName: true } } },
              },
            },
          })
        : [];

    const duplicateDocsAcrossOtherBids = conflictingDocs.map((cd) => ({
      originalName: cd.originalName,
      otherBidNumber: cd.bid.bidNumber,
      otherVendorName: cd.bid.vendor.companyName,
      fileHash: cd.fileHash,
    }));

    const peerBids = await prisma.bid.findMany({
      where: { tenderId: bid.tenderId, id: { not: bid.id } },
      select: { quotedAmount: true },
    });

    const riskOutput = await assessRiskWithAI({
      bidId: bid.id,
      bidNumber: bid.bidNumber,
      quotedAmount: bid.quotedAmount,
      tenderEstimatedValue: bid.tender.estimatedValue,
      vendor: bid.vendor,
      documents: processedDocs,
      duplicateDocsAcrossOtherBids,
      peerBidQuotes: peerBids.map((p) => p.quotedAmount),
    });

    const riskAssessment = await prisma.riskAssessment.create({
      data: {
        bidId: bid.id,
        riskLevel: riskOutput.riskLevel,
        riskScore: riskOutput.riskScore,
        duplicateDetected: riskOutput.duplicateDetected,
        expiredCertsCount: riskOutput.expiredCertsCount,
        aiProvider: riskOutput.aiProvider,
        isFallbackMode: riskOutput.isFallbackMode,
        summary: riskOutput.summary,
        alertsJson: riskOutput.alerts as object,
      },
    });

    // Update Bid summary status (without auto-approving award!)
    const nextStatus: BidStatus =
      riskOutput.riskLevel === 'HIGH'
        ? BidStatus.FLAGGED
        : complianceOutput.overallPercentage >= 80 && failedCount === 0 && missingCount === 0
          ? BidStatus.COMPLIANT
          : complianceOutput.overallPercentage < 60 || failedCount > 0
            ? BidStatus.NON_COMPLIANT
            : BidStatus.VERIFIED;

    const updatedBid = await prisma.bid.update({
      where: { id: bid.id },
      data: {
        status: nextStatus,
        overallCompliance: complianceOutput.overallPercentage,
        technicalScore: complianceOutput.technicalScore,
        financialScore: complianceOutput.financialScore,
        riskLevel: riskOutput.riskLevel,
        riskScore: riskOutput.riskScore,
        aiModeUsed: complianceOutput.aiProvider,
      },
    });

    await logAudit({
      userId: req.user!.id,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      action: 'AI_VERIFICATION_EXECUTED',
      module: 'AI Verification',
      entityType: 'Bid',
      entityId: bid.id,
      details: {
        aiProvider: complianceOutput.aiProvider,
        isFallbackMode: complianceOutput.isFallbackMode,
        overallCompliance: complianceOutput.overallPercentage,
        riskLevel: riskOutput.riskLevel,
        riskScore: riskOutput.riskScore,
      },
      ipAddress: req.ip,
    });

    if (riskOutput.riskLevel === 'HIGH') {
      const officers = await prisma.user.findMany({
        where: { role: { name: { in: ['SUPER_ADMIN', 'EVALUATION_OFFICER'] } } },
        select: { id: true },
      });
      for (const off of officers) {
        await createNotification({
          userId: off.id,
          title: `High-Risk Bid Alert: ${bid.bidNumber}`,
          message: `${bid.vendor.companyName} flagged with Risk Score ${riskOutput.riskScore}/100. Officer review required.`,
          type: 'ALERT',
          module: 'Risk',
          entityId: bid.id,
        });
      }
    }

    res.json({
      bid: updatedBid,
      complianceCheck,
      riskAssessment,
      documentsProcessed: processedDocs.length,
      aiMode: complianceOutput.aiProvider,
      isFallbackMode: complianceOutput.isFallbackMode,
    });
  } catch (err) {
    console.error('[Verification/run]', err);
    res.status(500).json({ error: 'AI verification workflow failed' });
  }
});

// Officer Risk Review acknowledgement
router.patch('/risk/:assessmentId/review', authenticate, requireRoles('SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'EVALUATION_OFFICER'), async (req, res) => {
  try {
    const assessmentId = String(req.params.assessmentId);
    const note = typeof req.body.officerReviewNote === 'string' ? req.body.officerReviewNote : 'Reviewed by officer';
    const updated = await prisma.riskAssessment.update({
      where: { id: assessmentId },
      data: { officerReviewed: true, officerReviewNote: note },
    });

    await logAudit({
      userId: req.user!.id,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      action: 'RISK_CASE_REVIEWED',
      module: 'Risk',
      entityType: 'RiskAssessment',
      entityId: updated.id,
      details: { note },
      ipAddress: req.ip,
    });

    res.json({ riskAssessment: updated });
  } catch (err) {
    console.error('[Verification/riskReview]', err);
    res.status(500).json({ error: 'Failed to save risk review' });
  }
});

// Evaluation Officer Decision (Approve / Reject / Request Clarification)
router.post('/bids/:bidId/evaluate', authenticate, requireRoles('SUPER_ADMIN', 'EVALUATION_OFFICER'), async (req, res) => {
  try {
    const bidId = String(req.params.bidId);
    const EvalSchema = z.object({
      decision: z.nativeEnum(EvaluationDecision),
      decisionReason: z.string().min(5),
      technicalRemarks: z.string().optional(),
      financialRemarks: z.string().optional(),
      complianceOverride: z.boolean().optional(),
      finalScore: z.coerce.number().min(0).max(100).optional(),
    });

    const parsed = EvalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid evaluation input', details: parsed.error.flatten() });
      return;
    }

    const bid = await prisma.bid.findUnique({
      where: { id: bidId },
      include: { vendor: { include: { user: true } }, tender: true },
    });
    if (!bid) {
      res.status(404).json({ error: 'Bid not found' });
      return;
    }

    const evaluation = await prisma.bidEvaluation.create({
      data: {
        bidId: bid.id,
        officerId: req.user!.id,
        decision: parsed.data.decision,
        decisionReason: parsed.data.decisionReason,
        technicalRemarks: parsed.data.technicalRemarks,
        financialRemarks: parsed.data.financialRemarks,
        complianceOverride: Boolean(parsed.data.complianceOverride),
        finalScore: parsed.data.finalScore ?? bid.overallCompliance,
      },
      include: { officer: { select: { fullName: true, designation: true } } },
    });

    const newBidStatus: BidStatus =
      parsed.data.decision === 'APPROVED'
        ? BidStatus.APPROVED
        : parsed.data.decision === 'REJECTED'
          ? BidStatus.REJECTED
          : BidStatus.UNDER_VERIFICATION;

    await prisma.bid.update({
      where: { id: bid.id },
      data: { status: newBidStatus },
    });

    await createNotification({
      userId: bid.vendor.userId,
      title: `Bid ${bid.bidNumber} Evaluation: ${parsed.data.decision}`,
      message: `Evaluation officer recorded decision (${parsed.data.decision}): ${parsed.data.decisionReason}`,
      type: parsed.data.decision === 'APPROVED' ? 'SUCCESS' : parsed.data.decision === 'REJECTED' ? 'ALERT' : 'WARNING',
      module: 'Evaluation',
      entityId: bid.id,
    });

    await logAudit({
      userId: req.user!.id,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      action: `BID_EVALUATION_${parsed.data.decision}`,
      module: 'Evaluation',
      entityType: 'Bid',
      entityId: bid.id,
      details: { bidNumber: bid.bidNumber, reason: parsed.data.decisionReason },
      ipAddress: req.ip,
    });

    res.status(201).json({ evaluation, bidStatus: newBidStatus });
  } catch (err) {
    console.error('[Verification/evaluate]', err);
    res.status(500).json({ error: 'Failed to submit officer evaluation' });
  }
});

// List all risk assessments
router.get('/risks', authenticate, requireRoles('SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'EVALUATION_OFFICER'), async (_req, res) => {
  try {
    const risks = await prisma.riskAssessment.findMany({
      include: {
        bid: {
          include: {
            vendor: { select: { id: true, companyName: true, gstNumber: true, state: true } },
            tender: { select: { id: true, tenderNumber: true, title: true, estimatedValue: true } },
          },
        },
      },
      orderBy: [{ riskScore: 'desc' }, { assessedAt: 'desc' }],
    });
    res.json({ risks });
  } catch (err) {
    console.error('[Verification/risks]', err);
    res.status(500).json({ error: 'Failed to load risk assessments' });
  }
});

// List all compliance checks
router.get('/compliance', authenticate, async (req, res) => {
  try {
    const checks = await prisma.complianceCheck.findMany({
      where:
        req.user!.role === 'VENDOR' && req.user!.vendorId
          ? { bid: { vendorId: req.user!.vendorId } }
          : undefined,
      include: {
        bid: {
          include: {
            vendor: { select: { id: true, companyName: true, gstNumber: true } },
            tender: { select: { id: true, tenderNumber: true, title: true } },
            evaluations: { orderBy: { evaluatedAt: 'desc' }, take: 1, include: { officer: { select: { fullName: true } } } },
          },
        },
        results: { include: { tenderRequirement: true } },
      },
      orderBy: { checkedAt: 'desc' },
    });
    res.json({ checks });
  } catch (err) {
    console.error('[Verification/compliance]', err);
    res.status(500).json({ error: 'Failed to load compliance checks' });
  }
});

export default router;
