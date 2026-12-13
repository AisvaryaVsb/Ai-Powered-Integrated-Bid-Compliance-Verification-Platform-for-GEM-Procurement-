import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { computeFileHash, documentUpload } from '../middleware/upload.js';
import { logAudit } from '../utils/audit.js';
import { DocumentType, VerificationStatus } from '@prisma/client';

const router = Router();

router.get('/', authenticate, async (req, res) => {
  try {
    if (req.user!.role === 'VENDOR' && req.user!.vendorId) {
      const own = await prisma.vendor.findUnique({
        where: { id: req.user!.vendorId },
        include: {
          documents: { orderBy: { uploadedAt: 'desc' } },
          bids: { include: { tender: { select: { tenderNumber: true, title: true } } } },
        },
      });
      res.json({ vendors: own ? [own] : [] });
      return;
    }

    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' && req.query.status !== 'ALL' ? req.query.status : undefined;

    const vendors = await prisma.vendor.findMany({
      where: {
        ...(status ? { verificationStatus: status as VerificationStatus } : {}),
        ...(search
          ? {
              OR: [
                { companyName: { contains: search, mode: 'insensitive' } },
                { gstNumber: { contains: search, mode: 'insensitive' } },
                { state: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        documents: { orderBy: { uploadedAt: 'desc' } },
        _count: { select: { bids: true, documents: true } },
      },
      orderBy: { performanceScore: 'desc' },
    });

    res.json({ vendors });
  } catch (err) {
    console.error('[Vendors/list]', err);
    res.status(500).json({ error: 'Failed to load vendors' });
  }
});

router.get('/:id', authenticate, async (req, res) => {
  try {
    const vendorId = String(req.params.id);
    if (req.user!.role === 'VENDOR' && req.user!.vendorId !== vendorId) {
      res.status(403).json({ error: 'Vendors can only access their own company profile' });
      return;
    }

    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
      include: {
        user: { select: { id: true, email: true, fullName: true, lastLoginAt: true } },
        documents: { orderBy: { uploadedAt: 'desc' } },
        bids: {
          include: {
            tender: { select: { id: true, tenderNumber: true, title: true, estimatedValue: true, status: true } },
            evaluations: { orderBy: { evaluatedAt: 'desc' }, take: 1 },
          },
          orderBy: { submittedAt: 'desc' },
        },
      },
    });
    if (!vendor) {
      res.status(404).json({ error: 'Vendor not found' });
      return;
    }
    res.json({ vendor });
  } catch (err) {
    console.error('[Vendors/get]', err);
    res.status(500).json({ error: 'Failed to load vendor profile' });
  }
});

router.patch('/:id', authenticate, async (req, res) => {
  try {
    const vendorId = String(req.params.id);
    const isAdminOrOfficer = ['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(req.user!.role);
    const isOwnVendor = req.user!.role === 'VENDOR' && req.user!.vendorId === vendorId;

    if (!isAdminOrOfficer && !isOwnVendor) {
      res.status(403).json({ error: 'Not authorized to update this vendor profile' });
      return;
    }

    const UpdateSchema = z.object({
      companyName: z.string().min(2).optional(),
      annualTurnoverCr: z.coerce.number().min(0).optional(),
      yearsOfExperience: z.coerce.number().int().min(0).optional(),
      address: z.string().optional(),
      city: z.string().optional(),
      state: z.string().optional(),
      pincode: z.string().optional(),
      contactPerson: z.string().optional(),
      contactPhone: z.string().optional(),
      website: z.string().optional(),
      msmeRegistered: z.boolean().optional(),
      msmeCategory: z.string().optional(),
      verificationStatus: z.nativeEnum(VerificationStatus).optional(),
      performanceScore: z.coerce.number().min(0).max(100).optional(),
    });

    const parsed = UpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid vendor update payload', details: parsed.error.flatten() });
      return;
    }

    const updateData = { ...parsed.data };
    if (!isAdminOrOfficer) {
      delete updateData.verificationStatus;
      delete updateData.performanceScore;
    }

    const vendor = await prisma.vendor.update({
      where: { id: vendorId },
      data: updateData,
    });

    await logAudit({
      userId: req.user!.id,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      action: 'VENDOR_UPDATED',
      module: 'Vendors',
      entityType: 'Vendor',
      entityId: vendor.id,
      details: updateData,
      ipAddress: req.ip,
    });

    res.json({ vendor });
  } catch (err) {
    console.error('[Vendors/update]', err);
    res.status(500).json({ error: 'Failed to update vendor' });
  }
});

router.post('/:id/documents', authenticate, documentUpload.single('file'), async (req, res) => {
  try {
    const vendorId = String(req.params.id);
    const isAdminOrOfficer = ['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(req.user!.role);
    const isOwnVendor = req.user!.role === 'VENDOR' && req.user!.vendorId === vendorId;

    if (!isAdminOrOfficer && !isOwnVendor) {
      res.status(403).json({ error: 'Not authorized to upload certificates for this vendor' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Certificate file is required' });
      return;
    }

    const docType = (req.body.documentType as DocumentType) || DocumentType.OTHER;
    const title = req.body.title || req.file.originalname;
    const expiryDate = req.body.expiryDate ? new Date(req.body.expiryDate) : null;
    const fileHash = computeFileHash(req.file.path);

    const doc = await prisma.vendorDocument.create({
      data: {
        vendorId,
        documentType: docType,
        title,
        fileName: req.file.filename,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        fileSize: req.file.size,
        filePath: req.file.path,
        fileHash,
        expiryDate,
        verificationStatus: VerificationStatus.PENDING,
      },
    });

    await logAudit({
      userId: req.user!.id,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      action: 'VENDOR_CERT_UPLOADED',
      module: 'Vendors',
      entityType: 'VendorDocument',
      entityId: doc.id,
      details: { documentType: docType, fileName: req.file.originalname },
      ipAddress: req.ip,
    });

    res.status(201).json({ document: doc });
  } catch (err) {
    console.error('[Vendors/uploadDoc]', err);
    res.status(500).json({ error: 'Failed to upload vendor certificate' });
  }
});

router.patch('/:id/verify', authenticate, requireRoles('SUPER_ADMIN', 'PROCUREMENT_OFFICER'), async (req, res) => {
  try {
    const vendorId = String(req.params.id);
    const status = (req.body.verificationStatus as VerificationStatus) || VerificationStatus.VERIFIED;
    const vendor = await prisma.vendor.update({
      where: { id: vendorId },
      data: { verificationStatus: status },
    });

    await logAudit({
      userId: req.user!.id,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      action: 'VENDOR_VERIFICATION_UPDATED',
      module: 'Vendors',
      entityType: 'Vendor',
      entityId: vendor.id,
      details: { verificationStatus: status },
      ipAddress: req.ip,
    });

    res.json({ vendor });
  } catch (err) {
    console.error('[Vendors/verify]', err);
    res.status(500).json({ error: 'Failed to update vendor verification status' });
  }
});

export default router;
