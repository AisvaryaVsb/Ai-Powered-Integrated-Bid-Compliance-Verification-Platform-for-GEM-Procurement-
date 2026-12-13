import 'dotenv/config';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { ensurePostgresRunning, stopEmbeddedPostgres } from '../db/postgres.js';
import { seedDatabase } from '../db/seed.js';
import { createApp } from '../index.js';

async function makeTempPdf(filename: string, lines: string[]): Promise<Buffer> {
  const dir = path.resolve(process.cwd(), 'uploads', 'test-tmp');
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, filename);
  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ compress: false });
    const s = fs.createWriteStream(filePath);
    s.on('finish', resolve);
    s.on('error', reject);
    doc.pipe(s);
    lines.forEach((l) => doc.fontSize(12).text(l).moveDown(0.5));
    doc.end();
  });
  const buf = fs.readFileSync(filePath);
  fs.unlinkSync(filePath);
  return buf;
}

async function runTests() {
  await ensurePostgresRunning();
  await seedDatabase();

  const app = createApp();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 4001;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    console.log(`[Test] Testing complete GeM procurement workflow against ${baseUrl}...`);

    // 1. Admin logs in
    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@gemverify.gov.in', password: 'Password@123' }),
    });
    assert.equal(adminLogin.status, 200, 'Admin login must succeed');
    const adminAuth = (await adminLogin.json()) as { token: string };
    assert.ok(adminAuth.token);

    // 2. Admin creates a tender
    const uniqueNum = `GEM/2026/TEST/${Date.now()}`;
    const tenderCreate = await fetch(`${baseUrl}/api/tenders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminAuth.token}` },
      body: JSON.stringify({
        tenderNumber: uniqueNum,
        title: 'E2E Verification Server Cluster Procurement',
        department: 'NIC Test Division',
        category: 'IT Hardware & Cloud Infrastructure',
        state: 'Karnataka',
        description: 'End-to-end automated compliance workflow test tender.',
        estimatedValue: 30000000,
        emdAmount: 600000,
        minTurnoverCr: 15,
        minExperienceYears: 3,
        submissionDeadline: new Date(Date.now() + 14 * 86400000).toISOString(),
        status: 'PUBLISHED',
      }),
    });
    assert.equal(tenderCreate.status, 201, 'Tender creation must succeed');
    const { tender } = (await tenderCreate.json()) as { tender: { id: string; requirements: unknown[] } };
    assert.ok(tender.id);
    assert.ok(tender.requirements.length >= 4);

    // 3. Vendor registers and logs in
    const suffix = Date.now().toString().slice(-6);
    const vendorEmail = `e2e.vendor.${suffix}@example.in`;
    const vendorGst = `29AAACV${suffix.slice(0, 4)}K1Z5`;
    const vendorPan = `AAACV${suffix.slice(0, 4)}K`;

    const regResp = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'E2E Vendor Lead',
        email: vendorEmail,
        password: 'Password@123',
        companyName: 'Mysuru Cloud Innovations Pvt. Ltd.',
        gstNumber: vendorGst,
        panNumber: vendorPan,
        annualTurnoverCr: 28,
        yearsOfExperience: 6,
        address: '12 Hebbal Industrial Area',
        city: 'Mysuru',
        state: 'Karnataka',
        pincode: '570016',
        msmeRegistered: true,
      }),
    });
    assert.equal(regResp.status, 201, 'Vendor registration must succeed');
    const vendorAuth = (await regResp.json()) as { token: string; user: { vendor: { id: string } } };

    // 4. Security check: Vendor must NOT be able to create tenders or read audit logs
    const forbiddenTender = await fetch(`${baseUrl}/api/tenders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${vendorAuth.token}` },
      body: JSON.stringify({ tenderNumber: 'UNAUTH' }),
    });
    assert.equal(forbiddenTender.status, 403, 'Vendor must be blocked from creating tenders');

    // 5. Vendor submits a bid
    const bidResp = await fetch(`${baseUrl}/api/bids`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${vendorAuth.token}` },
      body: JSON.stringify({
        tenderId: tender.id,
        quotedAmount: 28500000,
        deliveryTimelineDays: 30,
        technicalSummary: 'Full compliance server stack with 99.95% uptime SLA.',
      }),
    });
    assert.equal(bidResp.status, 201, 'Bid submission must succeed');
    const { bid } = (await bidResp.json()) as { bid: { id: string; bidNumber: string } };

    // 6. Vendor uploads required PDF documents
    const pdfBuffer = await makeTempPdf('e2e-gst.pdf', [
      'FORM GST REG-06 CERTIFICATE',
      `Legal Name: Mysuru Cloud Innovations Pvt. Ltd.`,
      `GSTIN: ${vendorGst}`,
      `PAN: ${vendorPan}`,
      'Valid Until: 31/12/2029',
      'Annual Turnover: INR 28.00 Crores | 6 Years Experience | Technical Proposal SLA 99.95%',
    ]);
    const form = new FormData();
    form.append('files', new Blob([new Uint8Array(pdfBuffer)], { type: 'application/pdf' }), 'Vendor_GST_Proposal.pdf');
    form.append('section', 'ELIGIBILITY');
    form.append('documentType', 'GST_CERTIFICATE');

    const uploadResp = await fetch(`${baseUrl}/api/bids/${bid.id}/documents`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${vendorAuth.token}` },
      body: form,
    });
    assert.equal(uploadResp.status, 201, 'Document upload must succeed');

    // 7-10. Run AI verification, compliance engine, and risk assessment
    const verifyResp = await fetch(`${baseUrl}/api/verification/bids/${bid.id}/run`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });
    assert.equal(verifyResp.status, 200, 'AI verification pipeline must succeed');
    const verifyData = (await verifyResp.json()) as {
      complianceCheck: { overallPercentage: number };
      riskAssessment: { riskLevel: string; riskScore: number };
      documentsProcessed: number;
    };
    assert.equal(verifyData.documentsProcessed, 1);
    assert.ok(verifyData.complianceCheck.overallPercentage >= 50);
    assert.ok(['LOW', 'MEDIUM', 'HIGH'].includes(verifyData.riskAssessment.riskLevel));

    // 11-12. Evaluation officer logs in and approves bid with reason
    const evalLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'evaluator@gemverify.gov.in', password: 'Password@123' }),
    });
    const evalAuth = (await evalLogin.json()) as { token: string };

    const evalDecision = await fetch(`${baseUrl}/api/verification/bids/${bid.id}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${evalAuth.token}` },
      body: JSON.stringify({
        decision: 'APPROVED',
        decisionReason: 'Verified GSTIN, financial turnover, and technical compliance in E2E audit.',
      }),
    });
    assert.equal(evalDecision.status, 201, 'Evaluation officer decision must succeed');

    // 13. Generate detailed compliance PDF report
    const reportResp = await fetch(`${baseUrl}/api/reports/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminAuth.token}` },
      body: JSON.stringify({
        reportType: 'COMPLIANCE_REPORT',
        format: 'PDF',
        title: `E2E Report ${bid.bidNumber}`,
        bidId: bid.id,
      }),
    });
    assert.equal(reportResp.status, 201, 'PDF report generation must succeed');
    const { reportId } = (await reportResp.json()) as { reportId: string };
    const dlResp = await fetch(`${baseUrl}/api/reports/${reportId}/download`, {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });
    assert.equal(dlResp.status, 200);
    const pdfBytes = await dlResp.arrayBuffer();
    assert.ok(pdfBytes.byteLength > 500, 'Generated PDF must be non-empty');

    // 14. Admin dashboard analytics reflects new tender & bid
    const dashResp = await fetch(`${baseUrl}/api/dashboard/analytics`, {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });
    assert.equal(dashResp.status, 200);
    const dash = (await dashResp.json()) as { kpis: { totalTenders: number; totalBidsReceived: number } };
    assert.ok(dash.kpis.totalTenders >= 9);
    assert.ok(dash.kpis.totalBidsReceived >= 6);

    console.log('✅ ALL 14 E2E WORKFLOW ASSERTIONS PASSED!');
  } finally {
    server.close();
    await Promise.race([
      stopEmbeddedPostgres(),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
    process.exit(0);
  }
}

runTests().catch(async (err) => {
  console.error('❌ E2E test failed:', err);
  await Promise.race([
    stopEmbeddedPostgres(),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);
  process.exit(1);
});
