import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { logAudit } from '../utils/audit.js';

const router = Router();

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const RegisterVendorSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  phone: z.string().min(8).optional(),
  companyName: z.string().min(2),
  gstNumber: z.string().min(10).max(20),
  panNumber: z.string().min(10).max(12),
  annualTurnoverCr: z.coerce.number().min(0).default(10),
  yearsOfExperience: z.coerce.number().int().min(0).default(3),
  address: z.string().min(4),
  city: z.string().min(2),
  state: z.string().min(2),
  pincode: z.string().min(4),
  msmeRegistered: z.boolean().optional(),
});

router.post('/login', async (req, res) => {
  try {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid email or password format', details: parsed.error.flatten() });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email.toLowerCase() },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
        vendor: true,
      },
    });

    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Invalid credentials or inactive account' });
      return;
    }

    const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = signToken({ userId: user.id, email: user.email, role: user.role.name });

    await logAudit({
      userId: user.id,
      userEmail: user.email,
      userRole: user.role.name,
      action: 'USER_LOGIN',
      module: 'Auth',
      entityType: 'User',
      entityId: user.id,
      ipAddress: req.ip,
    });

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        department: user.department,
        designation: user.designation,
        role: user.role.name,
        roleDisplayName: user.role.displayName,
        permissions: user.role.permissions.map((rp) => rp.permission.code),
        vendor: user.vendor,
      },
    });
  } catch (err) {
    console.error('[Auth/login]', err);
    res.status(500).json({ error: 'Failed to authenticate user' });
  }
});

router.post('/register', async (req, res) => {
  try {
    const parsed = RegisterVendorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const data = parsed.data;
    const email = data.email.toLowerCase();

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const existingGst = await prisma.vendor.findUnique({ where: { gstNumber: data.gstNumber.toUpperCase() } });
    if (existingGst) {
      res.status(409).json({ error: 'A vendor with this GSTIN is already registered' });
      return;
    }

    const vendorRole = await prisma.role.findUnique({
      where: { name: 'VENDOR' },
      include: { permissions: { include: { permission: true } } },
    });
    if (!vendorRole) {
      res.status(500).json({ error: 'Vendor role not initialized' });
      return;
    }

    const passwordHash = await bcrypt.hash(data.password, 10);
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          fullName: data.fullName,
          phone: data.phone,
          department: 'Vendor Portal',
          designation: 'Authorized Representative',
          roleId: vendorRole.id,
        },
      });
      const vendor = await tx.vendor.create({
        data: {
          userId: user.id,
          companyName: data.companyName,
          gemSellerId: `GEM-VND-${data.state.slice(0, 2).toUpperCase()}-${Math.floor(10000 + Math.random() * 89999)}`,
          gstNumber: data.gstNumber.toUpperCase(),
          panNumber: data.panNumber.toUpperCase(),
          msmeRegistered: Boolean(data.msmeRegistered),
          annualTurnoverCr: data.annualTurnoverCr,
          yearsOfExperience: data.yearsOfExperience,
          address: data.address,
          city: data.city,
          state: data.state,
          pincode: data.pincode,
          contactPerson: data.fullName,
          contactEmail: email,
          contactPhone: data.phone || '+91-9800000000',
          verificationStatus: 'PENDING',
        },
      });
      return { user, vendor };
    });

    const token = signToken({ userId: created.user.id, email: created.user.email, role: 'VENDOR' });

    await logAudit({
      userId: created.user.id,
      userEmail: created.user.email,
      userRole: 'VENDOR',
      action: 'VENDOR_REGISTERED',
      module: 'Vendors',
      entityType: 'Vendor',
      entityId: created.vendor.id,
      details: { companyName: created.vendor.companyName, gstNumber: created.vendor.gstNumber },
      ipAddress: req.ip,
    });

    res.status(201).json({
      token,
      user: {
        id: created.user.id,
        email: created.user.email,
        fullName: created.user.fullName,
        role: 'VENDOR',
        roleDisplayName: vendorRole.displayName,
        permissions: vendorRole.permissions.map((rp) => rp.permission.code),
        vendor: created.vendor,
      },
    });
  } catch (err) {
    console.error('[Auth/register]', err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

router.get('/me', authenticate, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: {
      role: { include: { permissions: { include: { permission: true } } } },
      vendor: true,
    },
  });
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    department: user.department,
    designation: user.designation,
    role: user.role.name,
    roleDisplayName: user.role.displayName,
    permissions: user.role.permissions.map((rp) => rp.permission.code),
    vendor: user.vendor,
  });
});

export default router;
