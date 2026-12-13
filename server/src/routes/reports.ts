import { Router } from 'express';
import { z } from 'zod';
import fs from 'node:fs';
import { prisma } from '../db/prisma.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { generateReportFile } from '../services/reportService.js';
import { logAudit } from '../utils/audit.js';
import { ReportType } from '@prisma/client';

const router = Router();

router.get('/', authenticate, async (_req, res) => {
  try {
    const reports = await prisma.report.findMany({
      include: { generatedBy: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ reports });
  } catch (err) {
    console.error('[Reports/list]', err);
    res.status(500).json({ error: 'Failed to load reports' });
  }
});

router.post('/generate', authenticate, requireRoles('SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'EVALUATION_OFFICER', 'VENDOR'), async (req, res) => {
  try {
    const Schema = z.object({
      reportType: z.nativeEnum(ReportType),
      format: z.enum(['PDF', 'CSV']).default('PDF'),
      title: z.string().min(3),
      tenderId: z.string().optional(),
      bidId: z.string().optional(),
    });
    const parsed = Schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid report parameters', details: parsed.error.flatten() });
      return;
    }

    const result = await generateReportFile({
      ...parsed.data,
      generatedById: req.user!.id,
    });

    await logAudit({
      userId: req.user!.id,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      action: 'REPORT_GENERATED',
      module: 'Reports',
      entityType: 'Report',
      entityId: result.reportId,
      details: { reportType: parsed.data.reportType, format: parsed.data.format },
      ipAddress: req.ip,
    });

    res.status(201).json(result);
  } catch (err) {
    console.error('[Reports/generate]', err);
    res.status(500).json({ error: 'Failed to generate report' });
  }
});

router.get('/:id/download', authenticate, async (req, res) => {
  try {
    const reportId = String(req.params.id);
    const report = await prisma.report.findUnique({ where: { id: reportId } });
    if (!report || !report.filePath || !fs.existsSync(report.filePath)) {
      res.status(404).json({ error: 'Report file not found on disk' });
      return;
    }

    const ext = report.format === 'CSV' ? 'csv' : 'pdf';
    res.setHeader('Content-Type', ext === 'csv' ? 'text/csv' : 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(report.title.replace(/\s+/g, '_'))}.${ext}"`);
    fs.createReadStream(report.filePath).pipe(res);
  } catch (err) {
    console.error('[Reports/download]', err);
    res.status(500).json({ error: 'Failed to download report' });
  }
});

export default router;
