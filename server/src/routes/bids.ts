import { Router } from 'express';
import { z } from 'zod';
import fs from 'node:fs';
import { prisma } from '../db/prisma.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { computeFileHash, documentUpload } from '../middleware/upload.js';
import { createNotification, logAudit } from '../utils/audit.js';
import { BidStatus, DocumentType } from '@prisma/client';

const router = Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const tenderId = typeof req.query.tenderId === 'string' ? req.query.tenderId : undefined;
    const status = typeof req.query.status === 'string' && req.query.status !== 'ALL' ? req.query.status : undefined;

    const bids = await prisma.bid.findMany({
      where: {
        ...(req.user!.role === 'VENDOR' && req.user!.vendorId ? { vendorId: req.user!.vendorId } : {}),
        ...(tenderId ? { tenderId } : {}),
        ...(status ? { status: status as BidStatus } : {}),
      },
      include: {
        vendor: { select: { id: true, companyName: true, gstNumber: true, state: true, annualTurnoverCr: true, yearsOfExperience: true, performanceScore: true } },
        tender: { select: { id: true, tenderNumber: true, title: true, estimatedValue: true, status: true, minTurnoverCr: true, minExperienceYears: true } },
        documents: { include: { extraction: true }, orderBy: { uploadedAt: 'desc' } },
        complianceChecks: { orderBy: { checkedAt: 'desc' }, take: 1 },
        riskAssessments: { orderBy: { assessedAt: 'desc' }, take: 1 },
        evaluations: { orderBy: { evaluatedAt: 'desc' }, take: 1, include: { officer: { select: { fullName: true } } } },
      },
      orderBy: { submittedAt: 'desc' },
    });

    res.json({ bids });
  } catch (err) {
    console.error('[Bids/list]', err);
    res.status(500).json({ error: 'Failed to load bids' });
  }
});

router.get('/:id', authenticate, async (req, res) => {
  try {
    const bidId = String(req.params.id);
    const bid = await prisma.bid.findUnique({
      where: { id: bidId },
      include: {
        vendor: true,
        tender: { include: { requirements: { orderBy: { code: 'asc' } } } },
        documents: { include: { extraction: true }, orderBy: { uploadedAt: 'desc' } },
        complianceChecks: {
          orderBy: { checkedAt: 'desc' },
          take: 1,
          include: { results: { include: { tenderRequirement: true } } },
        },
        riskAssessments: { orderBy: { assessedAt: 'desc' }, take: 1 },
        evaluations: { orderBy: { evaluatedAt: 'desc' }, include: { officer: { select: { id: true, fullName: true, designation: true } } } },
      },
    });

    if (!bid) {
      res.status(404).json({ error: 'Bid not found' });
      return;
    }

    if (req.user!.role === 'VENDOR' && req.user!.vendorId !== bid.vendorId) {
      res.status(403).json({ error: 'Access denied: vendors may only inspect their own bids' });
      return;
    }

    res.json({ bid });
  } catch (err) {
    console.error('[Bids/get]', err);
    res.status(500).json({ error: 'Failed to load bid details' });
  }
});

router.post('/', authenticate, async (req, res) => {
  try {
    const BidCreateSchema = z.object({
      tenderId: z.string().min(1),
      vendorId: z.string().optional(),
      quotedAmount: z.coerce.number().positive(),
      deliveryTimelineDays: z.coerce.number().int().min(1).default(45),
      technicalSummary: z.string().min(5),
    });

    const parsed = BidCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid bid submission data', details: parsed.error.flatten() });
      return;
    }

    const vendorId =
      req.user!.role === 'VENDOR' ? req.user!.vendorId : parsed.data.vendorId || req.user!.vendorId;

    if (!vendorId) {
      res.status(400).json({ error: 'Vendor profile is required to submit a bid' });
      return;
    }

    const tender = await prisma.tender.findUnique({ where: { id: parsed.data.tenderId } });
    if (!tender) {
      res.status(404).json({ error: 'Tender not found' });
      return;
    }

    const existing = await prisma.bid.findUnique({
      where: { tenderId_vendorId: { tenderId: tender.id, vendorId } },
    });
    if (existing) {
      res.status(409).json({ error: 'This vendor has already submitted a bid for the selected tender', existingBidId: existing.id });
      return;
    }

    const bidNumber = `BID-${new Date().getFullYear()}-${String(Math.floor(10000 + Math.random() * 89999))}`;
    const bid = await prisma.bid.create({
      data: {
        bidNumber,
        tenderId: tender.id,
        vendorId,
        quotedAmount: parsed.data.quotedAmount,
        deliveryTimelineDays: parsed.data.deliveryTimelineDays,
        technicalSummary: parsed.data.technicalSummary,
        status: BidStatus.SUBMITTED,
      },
      include: {
        tender: { select: { tenderNumber: true, title: true } },
        vendor: { select: { companyName: true } },
      },
    });

    await logAudit({
      userId: req.user!.id,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      action: 'BID_SUBMITTED',
      module: 'Bids',
      entityType: 'Bid',
      entityId: bid.id,
      details: { bidNumber: bid.bidNumber, tenderNumber: bid.tender.tenderNumber, quotedAmount: bid.quotedAmount },
      ipAddress: req.ip,
    });

    // Notify tender creator / procurement officer
    await createNotification({
      userId: tender.createdById,
      title: `New Bid Received: ${bid.bidNumber}`,
      message: `${bid.vendor.companyName} submitted a bid of INR ${bid.quotedAmount.toLocaleString('en-IN')} for ${bid.tender.tenderNumber}.`,
      type: 'INFO',
      module: 'Bids',
      entityId: bid.id,
    });

    res.status(201).json({ bid });
  } catch (err) {
    console.error('[Bids/create]', err);
    res.status(500).json({ error: 'Failed to submit bid' });
  }
});

router.post('/:id/documents', authenticate, documentUpload.array('files', 10), async (req, res) => {
  try {
    const bidId = String(req.params.id);
    const bid = await prisma.bid.findUnique({ where: { id: bidId } });
    if (!bid) {
      res.status(404).json({ error: 'Bid not found' });
      return;
    }
    if (req.user!.role === 'VENDOR' && req.user!.vendorId !== bid.vendorId) {
      res.status(403).json({ error: 'Vendors can only upload documents to their own bids' });
      return;
    }

    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      res.status(400).json({ error: 'At least one file is required' });
      return;
    }

    const section = typeof req.body.section === 'string' ? req.body.section : 'TECHNICAL';
    const docType = Object.values(DocumentType).includes(req.body.documentType)
      ? (req.body.documentType as DocumentType)
      : DocumentType.OTHER;

    const createdDocs = [];
    for (const file of files) {
      const fileHash = computeFileHash(file.path);
      const doc = await prisma.bidDocument.create({
        data: {
          bidId: bid.id,
          section,
          documentType: docType,
          fileName: file.filename,
          originalName: file.originalname,
          mimeType: file.mimetype,
          fileSize: file.size,
          filePath: file.path,
          fileHash,
          verificationStatus: 'PENDING',
        },
      });
      createdDocs.push(doc);
    }

    await logAudit({
      userId: req.user!.id,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      action: 'BID_DOCUMENTS_UPLOADED',
      module: 'Bids',
      entityType: 'Bid',
      entityId: bid.id,
      details: { fileCount: createdDocs.length, section, documentType: docType },
      ipAddress: req.ip,
    });

    res.status(201).json({ documents: createdDocs });
  } catch (err) {
    console.error('[Bids/uploadDocs]', err);
    res.status(500).json({ error: 'Failed to upload bid documents' });
  }
});

router.get('/:bidId/documents/:docId/preview', authenticate, async (req, res) => {
  try {
    const bidId = String(req.params.bidId);
    const docId = String(req.params.docId);
    const doc = await prisma.bidDocument.findUnique({
      where: { id: docId },
      include: { bid: true },
    });
    if (!doc || doc.bidId !== bidId) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }
    if (req.user!.role === 'VENDOR' && req.user!.vendorId !== doc.bid.vendorId) {
      res.status(403).json({ error: 'Unauthorised document access' });
      return;
    }
    if (!fs.existsSync(doc.filePath)) {
      res.status(404).json({ error: 'Stored document file no longer exists on disk' });
      return;
    }
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.originalName)}"`);
    fs.createReadStream(doc.filePath).pipe(res);
  } catch (err) {
    console.error('[Bids/preview]', err);
    res.status(500).json({ error: 'Failed to stream document' });
  }
});

router.get('/compare/tender/:tenderId', authenticate, requireRoles('SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'EVALUATION_OFFICER'), async (req, res) => {
  try {
    const tenderId = String(req.params.tenderId);
    const tender = await prisma.tender.findUnique({
      where: { id: tenderId },
      include: { requirements: { orderBy: { code: 'asc' } } },
    });
    if (!tender) {
      res.status(404).json({ error: 'Tender not found' });
      return;
    }

    const bids = await prisma.bid.findMany({
      where: { tenderId },
      include: {
        vendor: true,
        documents: { include: { extraction: true } },
        complianceChecks: { orderBy: { checkedAt: 'desc' }, take: 1, include: { results: { include: { tenderRequirement: true } } } },
        riskAssessments: { orderBy: { assessedAt: 'desc' }, take: 1 },
        evaluations: { orderBy: { evaluatedAt: 'desc' }, take: 1, include: { officer: { select: { fullName: true } } } },
      },
      orderBy: { quotedAmount: 'asc' },
    });

    res.json({ tender, bids });
  } catch (err) {
    console.error('[Bids/compare]', err);
    res.status(500).json({ error: 'Failed to compare bids' });
  }
});

export default router;
