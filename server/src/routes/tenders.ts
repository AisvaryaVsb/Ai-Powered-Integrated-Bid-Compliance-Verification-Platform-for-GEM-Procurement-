import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { logAudit } from '../utils/audit.js';
import { RequirementCategory, TenderStatus, DocumentType } from '@prisma/client';

const router = Router();

const RequirementInputSchema = z.object({
  code: z.string().min(2),
  title: z.string().min(2),
  description: z.string().min(2),
  category: z.nativeEnum(RequirementCategory),
  isMandatory: z.boolean().default(true),
  requiredDocType: z.nativeEnum(DocumentType).nullable().optional(),
  weight: z.coerce.number().min(1).max(100).default(15),
});

const TenderInputSchema = z.object({
  tenderNumber: z.string().min(4),
  gemReferenceNumber: z.string().optional(),
  title: z.string().min(5),
  department: z.string().min(2),
  ministry: z.string().optional(),
  category: z.string().min(2),
  state: z.string().min(2),
  location: z.string().optional(),
  description: z.string().min(10),
  estimatedValue: z.coerce.number().positive(),
  emdAmount: z.coerce.number().min(0).default(0),
  minTurnoverCr: z.coerce.number().min(0).default(0),
  minExperienceYears: z.coerce.number().int().min(0).default(0),
  technicalWeight: z.coerce.number().int().min(0).max(100).default(70),
  financialWeight: z.coerce.number().int().min(0).max(100).default(30),
  submissionDeadline: z.string(),
  status: z.nativeEnum(TenderStatus).default(TenderStatus.PUBLISHED),
  sourceMode: z.string().default('MANUAL_IMPORT'),
  requirements: z.array(RequirementInputSchema).optional(),
});

router.get('/', authenticate, async (req, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' && req.query.status !== 'ALL' ? req.query.status : undefined;
    const state = typeof req.query.state === 'string' && req.query.state !== 'ALL' ? req.query.state : undefined;

    const tenders = await prisma.tender.findMany({
      where: {
        ...(status ? { status: status as TenderStatus } : {}),
        ...(state ? { state } : {}),
        ...(search
          ? {
              OR: [
                { tenderNumber: { contains: search, mode: 'insensitive' } },
                { title: { contains: search, mode: 'insensitive' } },
                { department: { contains: search, mode: 'insensitive' } },
                { category: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
        requirements: true,
        _count: { select: { bids: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ tenders });
  } catch (err) {
    console.error('[Tenders/list]', err);
    res.status(500).json({ error: 'Failed to fetch tenders' });
  }
});

router.get('/:id', authenticate, async (req, res) => {
  try {
    const tenderId = String(req.params.id);
    const tender = await prisma.tender.findUnique({
      where: { id: tenderId },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true, department: true } },
        requirements: { orderBy: { code: 'asc' } },
        bids: {
          where: req.user!.role === 'VENDOR' && req.user!.vendorId ? { vendorId: req.user!.vendorId } : undefined,
          include: {
            vendor: { select: { id: true, companyName: true, gstNumber: true, state: true, performanceScore: true } },
            documents: true,
            evaluations: { orderBy: { evaluatedAt: 'desc' }, take: 1, include: { officer: { select: { fullName: true } } } },
          },
          orderBy: { submittedAt: 'desc' },
        },
      },
    });
    if (!tender) {
      res.status(404).json({ error: 'Tender not found' });
      return;
    }
    res.json({ tender });
  } catch (err) {
    console.error('[Tenders/get]', err);
    res.status(500).json({ error: 'Failed to load tender details' });
  }
});

router.post('/', authenticate, requireRoles('SUPER_ADMIN', 'PROCUREMENT_OFFICER'), async (req, res) => {
  try {
    const parsed = TenderInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid tender payload', details: parsed.error.flatten() });
      return;
    }

    const data = parsed.data;
    const exists = await prisma.tender.findUnique({ where: { tenderNumber: data.tenderNumber } });
    if (exists) {
      res.status(409).json({ error: `Tender number ${data.tenderNumber} already exists` });
      return;
    }

    const defaultReqs =
      data.requirements && data.requirements.length > 0
        ? data.requirements
        : [
            {
              code: 'REQ-GST',
              title: 'Valid GST Registration Certificate',
              description: 'Active GSTIN matching bidding company',
              category: RequirementCategory.MANDATORY_DOCUMENT,
              isMandatory: true,
              requiredDocType: DocumentType.GST_CERTIFICATE,
              weight: 20,
            },
            {
              code: 'REQ-FIN',
              title: `Minimum Annual Turnover >= INR ${data.minTurnoverCr} Cr`,
              description: 'CA-certified audited turnover statement',
              category: RequirementCategory.FINANCIAL,
              isMandatory: true,
              requiredDocType: DocumentType.TURNOVER_CERTIFICATE,
              weight: 25,
            },
            {
              code: 'REQ-EXP',
              title: `Minimum ${data.minExperienceYears} Years Experience`,
              description: 'Past work orders or completion certificates',
              category: RequirementCategory.EXPERIENCE,
              isMandatory: true,
              requiredDocType: DocumentType.EXPERIENCE_CERTIFICATE,
              weight: 25,
            },
            {
              code: 'REQ-TECH',
              title: 'Technical Compliance & Specifications Proposal',
              description: 'Signed technical proposal adhering to tender specs',
              category: RequirementCategory.TECHNICAL,
              isMandatory: true,
              requiredDocType: DocumentType.TECHNICAL_PROPOSAL,
              weight: 30,
            },
          ];

    const tender = await prisma.tender.create({
      data: {
        tenderNumber: data.tenderNumber,
        gemReferenceNumber: data.gemReferenceNumber,
        title: data.title,
        department: data.department,
        ministry: data.ministry,
        category: data.category,
        state: data.state,
        location: data.location,
        description: data.description,
        estimatedValue: data.estimatedValue,
        emdAmount: data.emdAmount,
        minTurnoverCr: data.minTurnoverCr,
        minExperienceYears: data.minExperienceYears,
        technicalWeight: data.technicalWeight,
        financialWeight: data.financialWeight,
        submissionDeadline: new Date(data.submissionDeadline),
        status: data.status,
        sourceMode: data.sourceMode,
        createdById: req.user!.id,
        requirements: {
          create: defaultReqs.map((r) => ({
            code: r.code,
            title: r.title,
            description: r.description,
            category: r.category,
            isMandatory: r.isMandatory,
            requiredDocType: r.requiredDocType ?? null,
            weight: r.weight,
          })),
        },
      },
      include: { requirements: true },
    });

    await logAudit({
      userId: req.user!.id,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      action: 'TENDER_CREATED',
      module: 'Tenders',
      entityType: 'Tender',
      entityId: tender.id,
      details: { tenderNumber: tender.tenderNumber, status: tender.status },
      ipAddress: req.ip,
    });

    res.status(201).json({ tender });
  } catch (err) {
    console.error('[Tenders/create]', err);
    res.status(500).json({ error: 'Failed to create tender' });
  }
});

router.patch('/:id', authenticate, requireRoles('SUPER_ADMIN', 'PROCUREMENT_OFFICER'), async (req, res) => {
  try {
    const tenderId = String(req.params.id);
    const existing = await prisma.tender.findUnique({ where: { id: tenderId } });
    if (!existing) {
      res.status(404).json({ error: 'Tender not found' });
      return;
    }

    const UpdateSchema = TenderInputSchema.partial();
    const parsed = UpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload', details: parsed.error.flatten() });
      return;
    }

    const { requirements, submissionDeadline, ...rest } = parsed.data;
    const updated = await prisma.tender.update({
      where: { id: tenderId },
      data: {
        ...rest,
        ...(submissionDeadline ? { submissionDeadline: new Date(submissionDeadline) } : {}),
      },
      include: { requirements: true },
    });

    if (requirements && requirements.length > 0) {
      await prisma.tenderRequirement.deleteMany({ where: { tenderId } });
      await prisma.tenderRequirement.createMany({
        data: requirements.map((r) => ({
          tenderId,
          code: r.code,
          title: r.title,
          description: r.description,
          category: r.category,
          isMandatory: r.isMandatory,
          requiredDocType: r.requiredDocType ?? null,
          weight: r.weight,
        })),
      });
    }

    await logAudit({
      userId: req.user!.id,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      action: 'TENDER_UPDATED',
      module: 'Tenders',
      entityType: 'Tender',
      entityId: updated.id,
      details: { status: updated.status },
      ipAddress: req.ip,
    });

    const refreshed = await prisma.tender.findUnique({ where: { id: tenderId }, include: { requirements: true } });
    res.json({ tender: refreshed });
  } catch (err) {
    console.error('[Tenders/update]', err);
    res.status(500).json({ error: 'Failed to update tender' });
  }
});

router.delete('/:id', authenticate, requireRoles('SUPER_ADMIN', 'PROCUREMENT_OFFICER'), async (req, res) => {
  try {
    const tenderId = String(req.params.id);
    const existing = await prisma.tender.findUnique({ where: { id: tenderId } });
    if (!existing) {
      res.status(404).json({ error: 'Tender not found' });
      return;
    }

    await prisma.tender.delete({ where: { id: tenderId } });
    await logAudit({
      userId: req.user!.id,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      action: 'TENDER_DELETED',
      module: 'Tenders',
      entityType: 'Tender',
      entityId: tenderId,
      details: { tenderNumber: existing.tenderNumber },
      ipAddress: req.ip,
    });

    res.json({ deleted: true });
  } catch (err) {
    console.error('[Tenders/delete]', err);
    res.status(500).json({ error: 'Failed to delete tender' });
  }
});

export default router;
