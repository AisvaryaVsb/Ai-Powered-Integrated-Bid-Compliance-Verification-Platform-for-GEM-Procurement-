import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { logAudit } from '../utils/audit.js';
import { RoleName } from '@prisma/client';

const router = Router();

// Notifications (available to any signed-in user)
router.get('/notifications', authenticate, async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });
  res.json({ notifications });
});

router.patch('/notifications/:id/read', authenticate, async (req, res) => {
  const id = String(req.params.id);
  await prisma.notification.updateMany({
    where: { id, userId: req.user!.id },
    data: { isRead: true },
  });
  res.json({ ok: true });
});

router.post('/notifications/read-all', authenticate, async (req, res) => {
  await prisma.notification.updateMany({
    where: { userId: req.user!.id, isRead: false },
    data: { isRead: true },
  });
  res.json({ ok: true });
});

// Admin: Users & Roles management
router.get('/users', authenticate, requireRoles('SUPER_ADMIN'), async (_req, res) => {
  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      department: true,
      designation: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
      role: { select: { id: true, name: true, displayName: true } },
      vendor: { select: { id: true, companyName: true, gstNumber: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  const roles = await prisma.role.findMany({
    include: { permissions: { include: { permission: true } } },
  });
  res.json({ users, roles });
});

router.post('/users', authenticate, requireRoles('SUPER_ADMIN'), async (req, res) => {
  try {
    const Schema = z.object({
      email: z.string().email(),
      password: z.string().min(6),
      fullName: z.string().min(2),
      department: z.string().optional(),
      designation: z.string().optional(),
      roleName: z.nativeEnum(RoleName),
    });
    const parsed = Schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid user payload', details: parsed.error.flatten() });
      return;
    }

    const role = await prisma.role.findUnique({ where: { name: parsed.data.roleName } });
    if (!role) {
      res.status(400).json({ error: 'Role not found' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) {
      res.status(409).json({ error: 'Email already exists' });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName: parsed.data.fullName,
        department: parsed.data.department,
        designation: parsed.data.designation,
        roleId: role.id,
      },
      include: { role: true },
    });

    await logAudit({
      userId: req.user!.id,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      action: 'USER_CREATED',
      module: 'Admin',
      entityType: 'User',
      entityId: user.id,
      details: { email: user.email, role: role.name },
      ipAddress: req.ip,
    });

    res.status(201).json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        isActive: user.isActive,
      },
    });
  } catch (err) {
    console.error('[Admin/createUser]', err);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

router.patch('/users/:id', authenticate, requireRoles('SUPER_ADMIN'), async (req, res) => {
  try {
    const id = String(req.params.id);
    const { isActive, roleName } = req.body as { isActive?: boolean; roleName?: RoleName };
    let roleId: string | undefined;
    if (roleName) {
      const r = await prisma.role.findUnique({ where: { name: roleName } });
      if (r) roleId = r.id;
    }
    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(typeof isActive === 'boolean' ? { isActive } : {}),
        ...(roleId ? { roleId } : {}),
      },
      include: { role: true },
    });

    await logAudit({
      userId: req.user!.id,
      userEmail: req.user!.email,
      userRole: req.user!.role,
      action: 'USER_UPDATED',
      module: 'Admin',
      entityType: 'User',
      entityId: updated.id,
      details: { isActive: updated.isActive, role: updated.role.name },
      ipAddress: req.ip,
    });

    res.json({ user: updated });
  } catch (err) {
    console.error('[Admin/updateUser]', err);
    res.status(500).json({ error: 'Failed to update user' });
  }
});

// Audit logs
router.get('/audit-logs', authenticate, requireRoles('SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'EVALUATION_OFFICER'), async (req, res) => {
  const moduleFilter = typeof req.query.module === 'string' && req.query.module !== 'ALL' ? req.query.module : undefined;
  const logs = await prisma.auditLog.findMany({
    where: moduleFilter ? { module: moduleFilter } : undefined,
    orderBy: { createdAt: 'desc' },
    take: 150,
  });
  res.json({ logs });
});

export default router;
