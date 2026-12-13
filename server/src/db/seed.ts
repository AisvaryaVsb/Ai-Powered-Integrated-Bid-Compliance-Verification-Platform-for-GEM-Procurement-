import 'dotenv/config';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import PDFDocument from 'pdfkit';
import { prisma } from './prisma.js';
import { ensurePostgresRunning, stopEmbeddedPostgres } from './postgres.js';
import { RoleName, TenderStatus, BidStatus, DocumentType, ComplianceStatus, RiskLevel, VerificationStatus, EvaluationDecision, ReportType } from '@prisma/client';

async function createSamplePdf(fileName: string, lines: string[]): Promise<{ filePath: string; fileSize: number; fileHash: string }> {
  const dir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads', 'documents');
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, fileName);

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, compress: false });
    const stream = fs.createWriteStream(filePath);
    stream.on('finish', resolve);
    stream.on('error', reject);
    doc.pipe(stream);
    doc.fontSize(15).text('GOVERNMENT E-MARKETPLACE (GeM) VERIFICATION DOCUMENT', { underline: true });
    doc.moveDown(0.7);
    doc.fontSize(11);
    for (const line of lines) {
      doc.text(line);
      doc.moveDown(0.35);
    }
    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });

  const buf = fs.readFileSync(filePath);
  return {
    filePath,
    fileSize: buf.length,
    fileHash: crypto.createHash('sha256').update(buf).digest('hex'),
  };
}

export async function seedDatabase() {
  console.log('[Seed] Starting database seed...');

  // 1. Permissions
  const permissionDefs = [
    { code: 'dashboard:view', module: 'Dashboard', description: 'View analytics dashboard' },
    { code: 'tender:create', module: 'Tenders', description: 'Create and publish tenders' },
    { code: 'tender:edit', module: 'Tenders', description: 'Edit tenders' },
    { code: 'tender:delete', module: 'Tenders', description: 'Delete tenders' },
    { code: 'vendor:manage', module: 'Vendors', description: 'Verify and manage vendors' },
    { code: 'bid:submit', module: 'Bids', description: 'Submit bids and upload documents' },
    { code: 'ai:verify', module: 'AI Verification', description: 'Run OCR & AI document verification' },
    { code: 'compliance:run', module: 'Compliance', description: 'Run automated compliance engine' },
    { code: 'risk:review', module: 'Risk', description: 'Review AI risk & fraud alerts' },
    { code: 'evaluation:decide', module: 'Evaluation', description: 'Approve or reject bids' },
    { code: 'report:export', module: 'Reports', description: 'Generate and download reports' },
    { code: 'admin:users', module: 'Admin', description: 'Manage users, roles, and audit logs' },
  ];

  const permMap: Record<string, string> = {};
  for (const p of permissionDefs) {
    const rec = await prisma.permission.upsert({
      where: { code: p.code },
      update: { module: p.module, description: p.description },
      create: p,
    });
    permMap[p.code] = rec.id;
  }

  // 2. Roles
  const roleDefs: Array<{ name: RoleName; displayName: string; description: string; perms: string[] }> = [
    {
      name: 'SUPER_ADMIN',
      displayName: 'Super Admin',
      description: 'Full platform governance, RBAC, audit logs, and procurement oversight',
      perms: permissionDefs.map((p) => p.code),
    },
    {
      name: 'PROCUREMENT_OFFICER',
      displayName: 'Procurement Officer',
      description: 'Creates tenders, manages vendor onboarding, oversees bid intake & compliance',
      perms: ['dashboard:view', 'tender:create', 'tender:edit', 'vendor:manage', 'ai:verify', 'compliance:run', 'risk:review', 'report:export'],
    },
    {
      name: 'EVALUATION_OFFICER',
      displayName: 'Evaluation Officer',
      description: 'Reviews AI verification, compliance reports, risk flags, and approves/rejects bids',
      perms: ['dashboard:view', 'ai:verify', 'compliance:run', 'risk:review', 'evaluation:decide', 'report:export'],
    },
    {
      name: 'VENDOR',
      displayName: 'Registered Vendor',
      description: 'Manages company profile, certificates, submits bids and documents',
      perms: ['dashboard:view', 'bid:submit', 'report:export'],
    },
  ];

  const roleMap: Record<RoleName, string> = {} as Record<RoleName, string>;
  for (const r of roleDefs) {
    const role = await prisma.role.upsert({
      where: { name: r.name },
      update: { displayName: r.displayName, description: r.description },
      create: { name: r.name, displayName: r.displayName, description: r.description },
    });
    roleMap[r.name] = role.id;

    for (const code of r.perms) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permMap[code] } },
        update: {},
        create: { roleId: role.id, permissionId: permMap[code] },
      });
    }
  }

  // Check if already seeded
  const existingUsers = await prisma.user.count();
  if (existingUsers > 0) {
    console.log('[Seed] Database already contains users; skipping sample data creation.');
    return;
  }

  const pwdHash = await bcrypt.hash('Password@123', 10);

  // 3. Users
  const superAdmin = await prisma.user.create({
    data: {
      email: 'admin@gemverify.gov.in',
      passwordHash: pwdHash,
      fullName: 'Rajeshwari Kulkarni',
      phone: '+91-9811044100',
      department: 'Central Procurement Directorate',
      designation: 'Chief Procurement Administrator',
      roleId: roleMap.SUPER_ADMIN,
    },
  });

  const procurementOfficer = await prisma.user.create({
    data: {
      email: 'procurement@gemverify.gov.in',
      passwordHash: pwdHash,
      fullName: 'Vikramaditya Deshmukh',
      phone: '+91-9822055101',
      department: 'Ministry of Electronics & IT (MeitY)',
      designation: 'Senior Procurement Officer',
      roleId: roleMap.PROCUREMENT_OFFICER,
    },
  });

  const evaluationOfficer = await prisma.user.create({
    data: {
      email: 'evaluator@gemverify.gov.in',
      passwordHash: pwdHash,
      fullName: 'Dr. Ananya Chatterjee',
      phone: '+91-9830066102',
      department: 'Technical Evaluation Committee',
      designation: 'Lead Evaluation Officer',
      roleId: roleMap.EVALUATION_OFFICER,
    },
  });

  // 4. Vendor Users + Vendor Profiles across Indian States
  const vendorSeeds = [
    {
      email: 'vendor@bharattech.in',
      fullName: 'Siddharth Nair',
      companyName: 'BharatTech Cloud Systems Pvt. Ltd.',
      gemSellerId: 'GEM-VND-MH-88412',
      gstNumber: '27AAACB4821K1Z5',
      panNumber: 'AAACB4821K',
      cinNumber: 'U72900MH2016PTC284190',
      msmeRegistered: true,
      msmeCategory: 'MEDIUM',
      annualTurnoverCr: 48.5,
      yearsOfExperience: 9,
      address: 'Plot 14, MIDC Hinjewadi Phase II',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411057',
      verificationStatus: VerificationStatus.VERIFIED,
      performanceScore: 93.4,
      onTimeDeliveryRate: 96.2,
      totalAwardedValueCr: 18.4,
    },
    {
      email: 'bids@kaveridigital.co.in',
      fullName: 'Meenakshi Sundaram',
      companyName: 'Kaveri Digital Infrastructure Ltd.',
      gemSellerId: 'GEM-VND-KA-55190',
      gstNumber: '29AABCK7741M1Z2',
      panNumber: 'AABCK7741M',
      cinNumber: 'L64202KA2014PLC074211',
      msmeRegistered: false,
      annualTurnoverCr: 112.0,
      yearsOfExperience: 12,
      address: '42 Outer Ring Road, Bellandur',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560103',
      verificationStatus: VerificationStatus.VERIFIED,
      performanceScore: 95.8,
      onTimeDeliveryRate: 98.0,
      totalAwardedValueCr: 42.7,
    },
    {
      email: 'tenders@indusmed.in',
      fullName: 'Arjun Malhotra',
      companyName: 'Indus MedTech Equipments Pvt. Ltd.',
      gemSellerId: 'GEM-VND-DL-39104',
      gstNumber: '07AAACI9912R1Z8',
      panNumber: 'AAACI9912R',
      cinNumber: 'U33110DL2018PTC331209',
      msmeRegistered: true,
      msmeCategory: 'SMALL',
      annualTurnoverCr: 19.8,
      yearsOfExperience: 6,
      address: 'B-28 Okhla Industrial Area Phase I',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110020',
      verificationStatus: VerificationStatus.NEEDS_REVIEW,
      performanceScore: 78.2,
      onTimeDeliveryRate: 84.5,
      totalAwardedValueCr: 6.1,
    },
    {
      email: 'ops@gujaratsolar.in',
      fullName: 'Pranav Patel',
      companyName: 'SuryaGrid Energy Solutions LLP',
      gemSellerId: 'GEM-VND-GJ-62018',
      gstNumber: '24AAJFS3319N1Z4',
      panNumber: 'AAJFS3319N',
      cinNumber: 'AAJ-4812',
      msmeRegistered: true,
      msmeCategory: 'SMALL',
      annualTurnoverCr: 34.2,
      yearsOfExperience: 8,
      address: '108 Sanand GIDC Estate',
      city: 'Ahmedabad',
      state: 'Gujarat',
      pincode: '382110',
      verificationStatus: VerificationStatus.VERIFIED,
      performanceScore: 89.6,
      onTimeDeliveryRate: 92.4,
      totalAwardedValueCr: 14.2,
    },
    {
      email: 'gov@chennainetworks.com',
      fullName: 'Karthik Subramanian',
      companyName: 'Coromandel Secure Networks Pvt. Ltd.',
      gemSellerId: 'GEM-VND-TN-74102',
      gstNumber: '33AACCC8123P1Z9',
      panNumber: 'AACCC8123P',
      cinNumber: 'U72200TN2017PTC118402',
      msmeRegistered: false,
      annualTurnoverCr: 65.0,
      yearsOfExperience: 7,
      address: 'Tidel Park, Taramani',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600113',
      verificationStatus: VerificationStatus.VERIFIED,
      performanceScore: 86.1,
      onTimeDeliveryRate: 89.0,
      totalAwardedValueCr: 11.5,
    },
  ];

  const vendors = [];
  for (const v of vendorSeeds) {
    const u = await prisma.user.create({
      data: {
        email: v.email,
        passwordHash: pwdHash,
        fullName: v.fullName,
        phone: '+91-9800012345',
        department: 'Vendor Portal',
        designation: 'Authorized Signatory',
        roleId: roleMap.VENDOR,
      },
    });
    const vendor = await prisma.vendor.create({
      data: {
        userId: u.id,
        companyName: v.companyName,
        gemSellerId: v.gemSellerId,
        gstNumber: v.gstNumber,
        panNumber: v.panNumber,
        cinNumber: v.cinNumber,
        msmeRegistered: v.msmeRegistered,
        msmeCategory: v.msmeCategory,
        annualTurnoverCr: v.annualTurnoverCr,
        yearsOfExperience: v.yearsOfExperience,
        address: v.address,
        city: v.city,
        state: v.state,
        pincode: v.pincode,
        contactPerson: v.fullName,
        contactEmail: v.email,
        contactPhone: '+91-9845098450',
        verificationStatus: v.verificationStatus,
        performanceScore: v.performanceScore,
        onTimeDeliveryRate: v.onTimeDeliveryRate,
        totalAwardedValueCr: v.totalAwardedValueCr,
      },
    });
    vendors.push(vendor);
  }

  // 5. Tenders + Requirements across states
  const now = new Date();
  const daysFromNow = (d: number) => new Date(now.getTime() + d * 86400000);

  const tender1 = await prisma.tender.create({
    data: {
      tenderNumber: 'GEM/2026/B/5148201',
      gemReferenceNumber: 'GeM-NIC-2026-DC-09',
      title: 'Supply & Commissioning of AI-Ready Sovereign Cloud Servers & SAN Storage',
      department: 'National Informatics Centre (NIC)',
      ministry: 'Ministry of Electronics & IT',
      category: 'IT Hardware & Cloud Infrastructure',
      state: 'Maharashtra',
      location: 'Pune & Mumbai Data Centres',
      description: 'Procurement of 48 enterprise rack servers, dual-controller NVMe SAN storage, 5-year comprehensive onsite OEM warranty, and Tier-III DC deployment.',
      estimatedValue: 45000000,
      emdAmount: 900000,
      minTurnoverCr: 25,
      minExperienceYears: 5,
      technicalWeight: 70,
      financialWeight: 30,
      submissionDeadline: daysFromNow(18),
      openingDate: daysFromNow(20),
      status: TenderStatus.UNDER_EVALUATION,
      createdById: procurementOfficer.id,
      requirements: {
        create: [
          {
            code: 'REQ-01',
            title: 'Valid GST Registration Certificate',
            description: 'Active GSTIN certificate matching bidding legal entity.',
            category: 'MANDATORY_DOCUMENT',
            isMandatory: true,
            requiredDocType: DocumentType.GST_CERTIFICATE,
            weight: 15,
          },
          {
            code: 'REQ-02',
            title: 'ISO 9001 & ISO 27001 Certification',
            description: 'Valid unexpired ISO 9001 quality & ISO 27001 information security certifications.',
            category: 'CERTIFICATION',
            isMandatory: true,
            requiredDocType: DocumentType.ISO_CERTIFICATE,
            weight: 20,
          },
          {
            code: 'REQ-03',
            title: 'Minimum Annual Turnover >= INR 25 Cr',
            description: 'CA-certified annual turnover of at least INR 25 Crores over last 3 FYs.',
            category: 'FINANCIAL',
            isMandatory: true,
            requiredDocType: DocumentType.TURNOVER_CERTIFICATE,
            weight: 20,
          },
          {
            code: 'REQ-04',
            title: 'Minimum 5 Years Government IT Experience',
            description: 'At least 5 years experience delivering enterprise server infrastructure.',
            category: 'EXPERIENCE',
            isMandatory: true,
            requiredDocType: DocumentType.EXPERIENCE_CERTIFICATE,
            weight: 20,
          },
          {
            code: 'REQ-05',
            title: 'Technical Proposal & SLA Compliance',
            description: 'Detailed bill of materials, architecture diagram, and 99.95% uptime SLA.',
            category: 'TECHNICAL',
            isMandatory: true,
            requiredDocType: DocumentType.TECHNICAL_PROPOSAL,
            weight: 25,
          },
        ],
      },
    },
    include: { requirements: true },
  });

  const tender2 = await prisma.tender.create({
    data: {
      tenderNumber: 'GEM/2026/B/5190344',
      gemReferenceNumber: 'GeM-MOHFW-2026-44',
      title: 'Procurement of ICU Multi-Para Patient Monitors for District Hospitals',
      department: 'Directorate General of Health Services',
      ministry: 'Ministry of Health & Family Welfare',
      category: 'Medical & Healthcare Equipment',
      state: 'Delhi',
      location: 'NCR & Northern Region',
      description: 'Supply, installation, and 3-year CMC of 220 modular 7-parameter ICU patient monitors with central nursing station telemetry.',
      estimatedValue: 28000000,
      emdAmount: 560000,
      minTurnoverCr: 15,
      minExperienceYears: 4,
      technicalWeight: 65,
      financialWeight: 35,
      submissionDeadline: daysFromNow(12),
      openingDate: daysFromNow(14),
      status: TenderStatus.PUBLISHED,
      createdById: superAdmin.id,
      requirements: {
        create: [
          {
            code: 'MED-01',
            title: 'GST & PAN Statutory Compliance',
            description: 'Valid GSTIN and PAN certificates.',
            category: 'MANDATORY_DOCUMENT',
            isMandatory: true,
            requiredDocType: DocumentType.GST_CERTIFICATE,
            weight: 20,
          },
          {
            code: 'MED-02',
            title: 'ISO 13485 / ISO 9001 Medical Quality Cert',
            description: 'Unexpired quality management certificate for medical devices.',
            category: 'CERTIFICATION',
            isMandatory: true,
            requiredDocType: DocumentType.ISO_CERTIFICATE,
            weight: 25,
          },
          {
            code: 'MED-03',
            title: 'Minimum Annual Turnover >= INR 15 Cr',
            description: 'Audited CA turnover certificate >= 15 Cr.',
            category: 'FINANCIAL',
            isMandatory: true,
            requiredDocType: DocumentType.TURNOVER_CERTIFICATE,
            weight: 25,
          },
          {
            code: 'MED-04',
            title: 'Hospital Supply Past Experience',
            description: 'Work order / completion certificates from government hospitals.',
            category: 'EXPERIENCE',
            isMandatory: true,
            requiredDocType: DocumentType.EXPERIENCE_CERTIFICATE,
            weight: 30,
          },
        ],
      },
    },
    include: { requirements: true },
  });

  const tender3 = await prisma.tender.create({
    data: {
      tenderNumber: 'GEM/2026/B/5211980',
      title: 'Grid-Interactive Rooftop Solar Microgrid (2.5 MW) for Smart Campus',
      department: 'Karnataka Renewable Energy Development Ltd',
      ministry: 'Ministry of New & Renewable Energy',
      category: 'Renewable Energy & Power',
      state: 'Karnataka',
      location: 'Bengaluru & Mysuru',
      description: 'EPC design, supply, installation and 5-year O&M of 2.5 MW rooftop solar PV arrays with smart net-metering.',
      estimatedValue: 62000000,
      emdAmount: 1200000,
      minTurnoverCr: 30,
      minExperienceYears: 6,
      technicalWeight: 70,
      financialWeight: 30,
      submissionDeadline: daysFromNow(25),
      openingDate: daysFromNow(27),
      status: TenderStatus.PUBLISHED,
      createdById: procurementOfficer.id,
      requirements: {
        create: [
          {
            code: 'SOL-01',
            title: 'Valid GST Registration',
            description: 'GST registration matching bidder profile.',
            category: 'MANDATORY_DOCUMENT',
            isMandatory: true,
            requiredDocType: DocumentType.GST_CERTIFICATE,
            weight: 25,
          },
          {
            code: 'SOL-02',
            title: 'Minimum Annual Turnover >= INR 30 Cr',
            description: 'Audited financial turnover >= INR 30 Cr.',
            category: 'FINANCIAL',
            isMandatory: true,
            requiredDocType: DocumentType.TURNOVER_CERTIFICATE,
            weight: 25,
          },
          {
            code: 'SOL-03',
            title: 'Minimum 6 Years Solar EPC Experience',
            description: 'Proven 6+ years track record in grid-connected solar.',
            category: 'EXPERIENCE',
            isMandatory: true,
            requiredDocType: DocumentType.EXPERIENCE_CERTIFICATE,
            weight: 25,
          },
          {
            code: 'SOL-04',
            title: 'Technical Design & BoQ Proposal',
            description: 'Single line diagram, inverter specs, and financial BoQ.',
            category: 'TECHNICAL',
            isMandatory: true,
            requiredDocType: DocumentType.TECHNICAL_PROPOSAL,
            weight: 25,
          },
        ],
      },
    },
    include: { requirements: true },
  });

  // Additional tenders across states so India map & distribution look realistic
  await prisma.tender.createMany({
    data: [
      {
        tenderNumber: 'GEM/2026/B/5098112',
        title: 'Next-Gen Perimeter Firewall & SOC Monitoring Appliance Suite',
        department: 'Tamil Nadu e-Governance Agency',
        ministry: 'Electronics & IT Dept',
        category: 'Cybersecurity & Networking',
        state: 'Tamil Nadu',
        location: 'Chennai',
        description: 'Procurement of HA NGFW cluster and 24x7 managed SOC integration.',
        estimatedValue: 31500000,
        emdAmount: 630000,
        minTurnoverCr: 20,
        minExperienceYears: 5,
        submissionDeadline: daysFromNow(15),
        status: TenderStatus.PUBLISHED,
        createdById: procurementOfficer.id,
      },
      {
        tenderNumber: 'GEM/2026/B/5077410',
        title: 'Smart Metering & IoT Substation Telemetry Gateways',
        department: 'Gujarat Urja Vikas Nigam',
        ministry: 'Energy & Petrochemicals',
        category: 'Smart Infrastructure & IoT',
        state: 'Gujarat',
        location: 'Gandhinagar',
        description: 'Supply of 4,500 DLMS-compliant cellular IoT gateways.',
        estimatedValue: 39000000,
        emdAmount: 780000,
        minTurnoverCr: 22,
        minExperienceYears: 4,
        submissionDeadline: daysFromNow(-4),
        status: TenderStatus.AWARDED,
        createdById: superAdmin.id,
      },
      {
        tenderNumber: 'GEM/2026/B/5044901',
        title: 'State Data Centre Precision Cooling & UPS Modernization',
        department: 'UP Electronics Corporation',
        ministry: 'IT & Electronics Dept',
        category: 'IT Hardware & Cloud Infrastructure',
        state: 'Uttar Pradesh',
        location: 'Lucknow',
        description: 'Turnkey replacement of modular 400 kVA UPS and CRAC cooling units.',
        estimatedValue: 51000000,
        emdAmount: 1020000,
        minTurnoverCr: 30,
        minExperienceYears: 5,
        submissionDeadline: daysFromNow(9),
        status: TenderStatus.UNDER_EVALUATION,
        createdById: procurementOfficer.id,
      },
      {
        tenderNumber: 'GEM/2026/B/5031820',
        title: 'Automated Document Digitization & Archival Scanning Services',
        department: 'Telangana Revenue Board',
        ministry: 'Revenue Department',
        category: 'Managed Services & Digitization',
        state: 'Telangana',
        location: 'Hyderabad',
        description: 'High-speed OCR digitization of 12 million land registry records.',
        estimatedValue: 18500000,
        emdAmount: 370000,
        minTurnoverCr: 10,
        minExperienceYears: 3,
        submissionDeadline: daysFromNow(21),
        status: TenderStatus.PUBLISHED,
        createdById: superAdmin.id,
      },
      {
        tenderNumber: 'GEM/2026/B/5019205',
        title: 'Electric Patrol Utility Vehicles for Municipal Fleet',
        department: 'Rajasthan Urban Infrastructure Board',
        ministry: 'Urban Development',
        category: 'Electric Mobility & Fleet',
        state: 'Rajasthan',
        location: 'Jaipur',
        description: 'Supply of 35 EV utility vans with fast-charging depot equipment.',
        estimatedValue: 42000000,
        emdAmount: 840000,
        minTurnoverCr: 25,
        minExperienceYears: 4,
        submissionDeadline: daysFromNow(16),
        status: TenderStatus.PUBLISHED,
        createdById: procurementOfficer.id,
      },
    ],
  });

  // 6. Generate real PDFs on disk & seed Bids + Extractions + Compliance + Risk + Evaluations
  const pdf1 = await createSamplePdf('seed-bharattech-gst-iso.pdf', [
    'FORM GST REG-06 - CERTIFICATE OF REGISTRATION',
    'Legal Name: BharatTech Cloud Systems Pvt. Ltd.',
    'GSTIN: 27AAACB4821K1Z5',
    'PAN: AAACB4821K',
    'Date of Registration: 14/06/2016',
    'Valid Until: 31/03/2029',
    'ISO 9001:2015 and ISO/IEC 27001:2022 Certified Enterprise Cloud & Server Integrator.',
    'Annual Turnover FY 2024-25: INR 48.50 Crores (CA Certified UDIN: 25048192AAAA11).',
  ]);

  const pdf2 = await createSamplePdf('seed-bharattech-proposal.pdf', [
    'TECHNICAL PROPOSAL & WORK EXPERIENCE ANNEXURE',
    'Bidder: BharatTech Cloud Systems Pvt. Ltd.',
    'Tender Ref: GEM/2026/B/5148201',
    'Experience: 9 Years delivering NIC and MeitY Tier-III Data Center Server Deployments.',
    'SLA Guarantee: 99.95% uptime with 4-hour onsite OEM replacement across Maharashtra.',
    'Quoted Total Bid Value: INR 43,200,000 inclusive of GST and 5-year warranty.',
  ]);

  const bid1 = await prisma.bid.create({
    data: {
      bidNumber: 'BID-2026-00101',
      tenderId: tender1.id,
      vendorId: vendors[0].id,
      quotedAmount: 43200000,
      deliveryTimelineDays: 35,
      technicalSummary: '48x Dual-Socket Xeon Gold Nodes + Dual NVMe SAN + 99.95% SLA',
      status: BidStatus.COMPLIANT,
      overallCompliance: 96.0,
      technicalScore: 95.5,
      financialScore: 97.0,
      riskLevel: RiskLevel.LOW,
      riskScore: 10,
      aiModeUsed: 'FALLBACK_MODE',
    },
  });

  const bd1 = await prisma.bidDocument.create({
    data: {
      bidId: bid1.id,
      section: 'ELIGIBILITY',
      documentType: DocumentType.GST_CERTIFICATE,
      classifiedType: DocumentType.GST_CERTIFICATE,
      fileName: path.basename(pdf1.filePath),
      originalName: 'BharatTech_GST_ISO_Turnover_Packet.pdf',
      mimeType: 'application/pdf',
      fileSize: pdf1.fileSize,
      filePath: pdf1.filePath,
      fileHash: pdf1.fileHash,
      verificationStatus: VerificationStatus.VERIFIED,
      isExpired: false,
      expiryDate: new Date('2029-03-31'),
    },
  });

  await prisma.documentExtraction.create({
    data: {
      bidDocumentId: bd1.id,
      extractionMethod: 'PDF_TEXT',
      aiProvider: 'FALLBACK_MODE',
      isFallbackMode: true,
      rawText: 'FORM GST REG-06 Legal Name: BharatTech Cloud Systems Pvt. Ltd. GSTIN: 27AAACB4821K1Z5 PAN: AAACB4821K ISO 9001:2015 ISO/IEC 27001:2022 Valid Until: 31/03/2029 Turnover: INR 48.50 Crores',
      structuredDataJson: {
        classifiedType: 'GST_CERTIFICATE',
        gstNumber: '27AAACB4821K1Z5',
        panNumber: 'AAACB4821K',
        companyName: 'BharatTech Cloud Systems Pvt. Ltd.',
        isoStandards: ['ISO 9001:2015', 'ISO/IEC 27001:2022'],
      },
      extractedGst: '27AAACB4821K1Z5',
      extractedPan: 'AAACB4821K',
      extractedCompanyName: 'BharatTech Cloud Systems Pvt. Ltd.',
      extractedExpiryDate: new Date('2029-03-31'),
      confidenceScore: 0.94,
    },
  });

  const bd2 = await prisma.bidDocument.create({
    data: {
      bidId: bid1.id,
      section: 'TECHNICAL',
      documentType: DocumentType.TECHNICAL_PROPOSAL,
      classifiedType: DocumentType.TECHNICAL_PROPOSAL,
      fileName: path.basename(pdf2.filePath),
      originalName: 'BharatTech_Technical_Proposal_SLA.pdf',
      mimeType: 'application/pdf',
      fileSize: pdf2.fileSize,
      filePath: pdf2.filePath,
      fileHash: pdf2.fileHash,
      verificationStatus: VerificationStatus.VERIFIED,
    },
  });

  await prisma.documentExtraction.create({
    data: {
      bidDocumentId: bd2.id,
      extractionMethod: 'PDF_TEXT',
      aiProvider: 'FALLBACK_MODE',
      isFallbackMode: true,
      rawText: 'TECHNICAL PROPOSAL Bidder: BharatTech Cloud Systems Pvt. Ltd. 9 Years experience NIC Tier-III Data Center 99.95% uptime SLA Quoted INR 43,200,000',
      structuredDataJson: {
        classifiedType: 'TECHNICAL_PROPOSAL',
        experienceYears: 9,
        slaUptime: '99.95%',
      },
      extractedCompanyName: 'BharatTech Cloud Systems Pvt. Ltd.',
      confidenceScore: 0.91,
    },
  });

  const cc1 = await prisma.complianceCheck.create({
    data: {
      bidId: bid1.id,
      overallPercentage: 96.0,
      technicalScore: 95.5,
      financialScore: 97.0,
      passedCount: 5,
      failedCount: 0,
      missingCount: 0,
      warningCount: 0,
      aiProvider: 'FALLBACK_MODE',
      isFallbackMode: true,
      summaryExplanation: 'All 5 mandatory statutory, financial, certification, and technical requirements satisfied with verified GSTIN 27AAACB4821K1Z5 and INR 48.5 Cr turnover.',
    },
  });

  for (const req of tender1.requirements) {
    await prisma.complianceResult.create({
      data: {
        complianceCheckId: cc1.id,
        tenderRequirementId: req.id,
        status: ComplianceStatus.PASSED,
        scoreAwarded: req.weight,
        maxScore: req.weight,
        evidenceText: `Verified in BharatTech submission packet for ${req.title}.`,
        aiExplanation: 'Extracted certificate identifiers, validity dates, and turnover metrics meet tender criteria.',
        sourceDocumentName: req.code === 'REQ-05' ? 'BharatTech_Technical_Proposal_SLA.pdf' : 'BharatTech_GST_ISO_Turnover_Packet.pdf',
      },
    });
  }

  await prisma.riskAssessment.create({
    data: {
      bidId: bid1.id,
      riskLevel: RiskLevel.LOW,
      riskScore: 10,
      duplicateDetected: false,
      expiredCertsCount: 0,
      aiProvider: 'FALLBACK_MODE',
      isFallbackMode: true,
      summary: 'Low Risk: Document hashes are unique, GST/PAN match registered vendor profile, and quoted price is 4% below estimate.',
      alertsJson: [],
      officerReviewed: true,
      officerReviewNote: 'Verified by Dr. Ananya Chatterjee; ready for final award consideration.',
    },
  });

  await prisma.bidEvaluation.create({
    data: {
      bidId: bid1.id,
      officerId: evaluationOfficer.id,
      decision: EvaluationDecision.APPROVED,
      technicalRemarks: 'Meets all NIC server specifications and SLA clauses.',
      financialRemarks: 'Competitive L1 pricing within 4% below estimate.',
      decisionReason: 'Full statutory and technical compliance verified.',
      finalScore: 96.0,
    },
  });

  // Bid 2 (Kaveri Digital - Compliant)
  const pdf3 = await createSamplePdf('seed-kaveri-compliance.pdf', [
    'CERTIFICATE OF GST & TURNOVER',
    'Company Name: Kaveri Digital Infrastructure Ltd.',
    'GSTIN: 29AABCK7741M1Z2 | PAN: AABCK7741M',
    'ISO 9001:2015 & ISO 27001:2022 Valid Until: 15/11/2028',
    'Annual Turnover: INR 112.00 Crores | 12 Years Government Infrastructure Experience',
  ]);

  const bid2 = await prisma.bid.create({
    data: {
      bidNumber: 'BID-2026-00102',
      tenderId: tender1.id,
      vendorId: vendors[1].id,
      quotedAmount: 44650000,
      deliveryTimelineDays: 40,
      technicalSummary: 'Enterprise Hyperconverged Server Stack + 5-Yr OEM Onsite Care',
      status: BidStatus.VERIFIED,
      overallCompliance: 92.0,
      technicalScore: 94.0,
      financialScore: 88.0,
      riskLevel: RiskLevel.LOW,
      riskScore: 14,
      aiModeUsed: 'FALLBACK_MODE',
    },
  });

  const bd3 = await prisma.bidDocument.create({
    data: {
      bidId: bid2.id,
      section: 'ELIGIBILITY',
      documentType: DocumentType.GST_CERTIFICATE,
      classifiedType: DocumentType.GST_CERTIFICATE,
      fileName: path.basename(pdf3.filePath),
      originalName: 'Kaveri_Digital_Statutory_Pack.pdf',
      mimeType: 'application/pdf',
      fileSize: pdf3.fileSize,
      filePath: pdf3.filePath,
      fileHash: pdf3.fileHash,
      verificationStatus: VerificationStatus.VERIFIED,
      expiryDate: new Date('2028-11-15'),
    },
  });

  await prisma.documentExtraction.create({
    data: {
      bidDocumentId: bd3.id,
      extractionMethod: 'PDF_TEXT',
      aiProvider: 'FALLBACK_MODE',
      isFallbackMode: true,
      rawText: 'Kaveri Digital Infrastructure Ltd. GSTIN 29AABCK7741M1Z2 PAN AABCK7741M ISO 9001:2015 Valid Until 15/11/2028 Turnover INR 112.00 Crores',
      structuredDataJson: { gstNumber: '29AABCK7741M1Z2', panNumber: 'AABCK7741M', annualTurnoverCr: 112 },
      extractedGst: '29AABCK7741M1Z2',
      extractedPan: 'AABCK7741M',
      extractedCompanyName: 'Kaveri Digital Infrastructure Ltd.',
      extractedExpiryDate: new Date('2028-11-15'),
      confidenceScore: 0.93,
    },
  });

  const cc2 = await prisma.complianceCheck.create({
    data: {
      bidId: bid2.id,
      overallPercentage: 92.0,
      technicalScore: 94.0,
      financialScore: 88.0,
      passedCount: 4,
      failedCount: 0,
      missingCount: 0,
      warningCount: 1,
      aiProvider: 'FALLBACK_MODE',
      isFallbackMode: true,
      summaryExplanation: '4 of 5 criteria passed cleanly; minor warning on technical SLA annexure formatting awaiting final officer sign-off.',
    },
  });

  for (const [idx, req] of tender1.requirements.entries()) {
    await prisma.complianceResult.create({
      data: {
        complianceCheckId: cc2.id,
        tenderRequirementId: req.id,
        status: idx === 4 ? ComplianceStatus.WARNING : ComplianceStatus.PASSED,
        scoreAwarded: idx === 4 ? req.weight * 0.6 : req.weight,
        maxScore: req.weight,
        evidenceText: idx === 4 ? 'Technical SLA response table submitted without OEM escalation matrix.' : `Verified in Kaveri_Digital_Statutory_Pack.pdf`,
        aiExplanation: idx === 4 ? 'Needs officer confirmation of OEM escalation SLA.' : 'Meets requirement.',
        sourceDocumentName: 'Kaveri_Digital_Statutory_Pack.pdf',
      },
    });
  }

  await prisma.riskAssessment.create({
    data: {
      bidId: bid2.id,
      riskLevel: RiskLevel.LOW,
      riskScore: 14,
      duplicateDetected: false,
      expiredCertsCount: 0,
      aiProvider: 'FALLBACK_MODE',
      isFallbackMode: true,
      summary: 'Low Risk: Verified vendor identity and valid certificates.',
      alertsJson: [],
    },
  });

  // Bid 3 (Indus MedTech - Flagged / Non-Compliant with expired cert + turnover gap + GST mismatch)
  const pdf4 = await createSamplePdf('seed-indus-expired-cert.pdf', [
    'ISO 9001:2015 QUALITY CERTIFICATE',
    'Issued to: Indus MedTech Equipments Pvt. Ltd.',
    'GSTIN: 07AAACI9912R1Z9 (Mismatch Note: digit 9 vs Z8)',
    'Valid Until: 10/01/2025 (EXPIRED)',
    'Annual Turnover: INR 19.80 Crores',
  ]);

  const bid3 = await prisma.bid.create({
    data: {
      bidNumber: 'BID-2026-00103',
      tenderId: tender1.id,
      vendorId: vendors[2].id,
      quotedAmount: 25900000,
      deliveryTimelineDays: 60,
      technicalSummary: 'Alternative modular hardware offer (below turnover threshold)',
      status: BidStatus.FLAGGED,
      overallCompliance: 42.0,
      technicalScore: 45.0,
      financialScore: 35.0,
      riskLevel: RiskLevel.HIGH,
      riskScore: 76,
      aiModeUsed: 'FALLBACK_MODE',
    },
  });

  const bd4 = await prisma.bidDocument.create({
    data: {
      bidId: bid3.id,
      section: 'ELIGIBILITY',
      documentType: DocumentType.ISO_CERTIFICATE,
      classifiedType: DocumentType.ISO_CERTIFICATE,
      fileName: path.basename(pdf4.filePath),
      originalName: 'Indus_ISO_Certificate_Scan.pdf',
      mimeType: 'application/pdf',
      fileSize: pdf4.fileSize,
      filePath: pdf4.filePath,
      fileHash: pdf4.fileHash,
      verificationStatus: VerificationStatus.EXPIRED,
      isExpired: true,
      expiryDate: new Date('2025-01-10'),
    },
  });

  await prisma.documentExtraction.create({
    data: {
      bidDocumentId: bd4.id,
      extractionMethod: 'PDF_TEXT',
      aiProvider: 'FALLBACK_MODE',
      isFallbackMode: true,
      rawText: 'ISO 9001:2015 Issued to Indus MedTech Equipments Pvt. Ltd. GSTIN 07AAACI9912R1Z9 Valid Until 10/01/2025 Annual Turnover INR 19.80 Crores',
      structuredDataJson: {
        classifiedType: 'ISO_CERTIFICATE',
        gstNumber: '07AAACI9912R1Z9',
        expired: true,
      },
      extractedGst: '07AAACI9912R1Z9',
      extractedCompanyName: 'Indus MedTech Equipments Pvt. Ltd.',
      extractedExpiryDate: new Date('2025-01-10'),
      confidenceScore: 0.89,
      warningsJson: ['Certificate expired on 2025-01-10', 'GSTIN checksum differs from registered profile 07AAACI9912R1Z8'],
    },
  });

  const cc3 = await prisma.complianceCheck.create({
    data: {
      bidId: bid3.id,
      overallPercentage: 42.0,
      technicalScore: 45.0,
      financialScore: 35.0,
      passedCount: 1,
      failedCount: 2,
      missingCount: 1,
      warningCount: 1,
      aiProvider: 'FALLBACK_MODE',
      isFallbackMode: true,
      summaryExplanation: 'Non-compliant: Turnover INR 19.8 Cr < required INR 25 Cr, expired ISO certificate (2025-01-10), and missing technical proposal.',
    },
  });

  for (const [idx, req] of tender1.requirements.entries()) {
    const statuses: ComplianceStatus[] = ['WARNING', 'FAILED', 'FAILED', 'PASSED', 'MISSING'];
    const st = statuses[idx] || ComplianceStatus.FAILED;
    await prisma.complianceResult.create({
      data: {
        complianceCheckId: cc3.id,
        tenderRequirementId: req.id,
        status: st,
        scoreAwarded: st === 'PASSED' ? req.weight : st === 'WARNING' ? req.weight * 0.4 : 0,
        maxScore: req.weight,
        evidenceText:
          st === 'FAILED'
            ? 'Turnover INR 19.8 Cr below 25 Cr or certificate expired 2025-01-10.'
            : st === 'MISSING'
              ? 'No technical proposal PDF attached.'
              : 'GSTIN mismatch observed between document (07AAACI9912R1Z9) and profile (07AAACI9912R1Z8).',
        aiExplanation: 'Flagged for mandatory Evaluation Officer inspection.',
        sourceDocumentName: st === 'MISSING' ? null : 'Indus_ISO_Certificate_Scan.pdf',
      },
    });
  }

  await prisma.riskAssessment.create({
    data: {
      bidId: bid3.id,
      riskLevel: RiskLevel.HIGH,
      riskScore: 76,
      duplicateDetected: false,
      expiredCertsCount: 1,
      aiProvider: 'FALLBACK_MODE',
      isFallbackMode: true,
      summary: 'High Risk: Expired ISO certificate, GSTIN mismatch, and unusually low quote (42% below estimate).',
      alertsJson: [
        {
          category: 'VENDOR_INCONSISTENCY',
          severity: 'HIGH',
          title: 'GSTIN Mismatch Between Document and Vendor Profile',
          explanation: 'Document shows 07AAACI9912R1Z9 whereas registered vendor profile uses 07AAACI9912R1Z8.',
          evidence: 'Indus_ISO_Certificate_Scan.pdf vs Registered GSTIN',
        },
        {
          category: 'EXPIRED_CERTIFICATE',
          severity: 'MEDIUM',
          title: 'Expired ISO 9001:2015 Certificate',
          explanation: 'Certificate validity ended on 2025-01-10.',
          evidence: 'Extracted Expiry Date: 2025-01-10',
        },
        {
          category: 'UNUSUAL_BIDDING_PATTERN',
          severity: 'MEDIUM',
          title: 'Abnormally Low Bid Price (-42.4%)',
          explanation: 'Quoted amount INR 2.59 Cr is >40% below INR 4.50 Cr estimate.',
          evidence: 'Quoted: INR 25,900,000 vs Estimate: INR 45,000,000',
        },
      ],
    },
  });

  // Bid 4 on Tender 3 (SuryaGrid Energy - Under Verification)
  await prisma.bid.create({
    data: {
      bidNumber: 'BID-2026-00104',
      tenderId: tender3.id,
      vendorId: vendors[3].id,
      quotedAmount: 59400000,
      deliveryTimelineDays: 75,
      technicalSummary: '2.5 MW Bifacial Mono-PERC Solar EPC with String Inverters',
      status: BidStatus.UNDER_VERIFICATION,
      overallCompliance: 84.0,
      technicalScore: 86.0,
      financialScore: 80.0,
      riskLevel: RiskLevel.MEDIUM,
      riskScore: 34,
      aiModeUsed: 'FALLBACK_MODE',
    },
  });

  // Bid 5 on Tender 2 (Coromandel Secure Networks - Submitted)
  await prisma.bid.create({
    data: {
      bidNumber: 'BID-2026-00105',
      tenderId: tender2.id,
      vendorId: vendors[4].id,
      quotedAmount: 27100000,
      deliveryTimelineDays: 30,
      technicalSummary: '220 Modular ICU Monitors with Central Telemetry Server',
      status: BidStatus.SUBMITTED,
      overallCompliance: 78.0,
      technicalScore: 80.0,
      financialScore: 74.0,
      riskLevel: RiskLevel.LOW,
      riskScore: 18,
      aiModeUsed: 'FALLBACK_MODE',
    },
  });

  // 7. Notifications
  await prisma.notification.createMany({
    data: [
      {
        userId: superAdmin.id,
        title: 'High Risk Bid Flagged',
        message: 'Bid BID-2026-00103 (Indus MedTech) triggered High Risk score 76/100 due to GSTIN mismatch & expired ISO certificate.',
        type: 'ALERT',
        module: 'Risk',
        entityId: bid3.id,
      },
      {
        userId: evaluationOfficer.id,
        title: 'Pending Officer Review',
        message: 'Bid BID-2026-00102 (Kaveri Digital) completed automated compliance check (92.0%) and awaits officer sign-off.',
        type: 'INFO',
        module: 'Compliance',
        entityId: bid2.id,
      },
      {
        userId: procurementOfficer.id,
        title: 'New Bid Received on Tender GEM/2026/B/5211980',
        message: 'SuryaGrid Energy Solutions LLP submitted bid BID-2026-00104 (INR 5.94 Cr).',
        type: 'SUCCESS',
        module: 'Bids',
      },
    ],
  });

  // 8. Audit Logs
  await prisma.auditLog.createMany({
    data: [
      {
        userId: procurementOfficer.id,
        userEmail: procurementOfficer.email,
        userRole: 'PROCUREMENT_OFFICER',
        action: 'TENDER_PUBLISHED',
        module: 'Tenders',
        entityType: 'Tender',
        entityId: tender1.id,
        detailsJson: { tenderNumber: tender1.tenderNumber, estimatedValue: tender1.estimatedValue },
      },
      {
        userId: evaluationOfficer.id,
        userEmail: evaluationOfficer.email,
        userRole: 'EVALUATION_OFFICER',
        action: 'BID_EVALUATION_APPROVED',
        module: 'Evaluation',
        entityType: 'Bid',
        entityId: bid1.id,
        detailsJson: { bidNumber: bid1.bidNumber, decision: 'APPROVED', score: 96.0 },
      },
      {
        userId: superAdmin.id,
        userEmail: superAdmin.email,
        userRole: 'SUPER_ADMIN',
        action: 'RISK_ALERT_TRIGGERED',
        module: 'Risk',
        entityType: 'Bid',
        entityId: bid3.id,
        detailsJson: { riskScore: 76, riskLevel: 'HIGH' },
      },
    ],
  });

  // 9. Sample Report Record
  await prisma.report.create({
    data: {
      title: 'Q1 GeM Bid Compliance & Risk Summary',
      reportType: ReportType.COMPLIANCE_REPORT,
      format: 'PDF',
      generatedById: superAdmin.id,
      summaryJson: {
        totalTenders: 8,
        totalBids: 5,
        avgCompliance: 78.4,
      },
    },
  });

  console.log('[Seed] Database seeded successfully with roles, users, vendors, tenders, bids, documents, compliance & risk records.');
}

// Allow standalone CLI execution: tsx src/db/seed.ts
const isMain = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');
if (isMain) {
  ensurePostgresRunning()
    .then(() => seedDatabase())
    .then(async () => {
      await stopEmbeddedPostgres();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[Seed] Error:', err);
      await stopEmbeddedPostgres();
      process.exit(1);
    });
}
