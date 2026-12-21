import 'dotenv/config';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ensurePostgresRunning, stopEmbeddedPostgres } from '../db/postgres.js';
import { seedDatabase } from '../db/seed.js';
import { createApp } from '../index.js';
import { parseDocumentFile } from '../services/documentParser.js';

async function makeTempTextCert(filename: string, lines: string[]): Promise<{ filePath: string; buffer: Buffer }> {
  const dir = path.resolve(process.cwd(), 'uploads', 'test-tmp');
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, filename);
  const content = lines.join('\n');
  fs.writeFileSync(filePath, content, 'utf8');
  return { filePath, buffer: Buffer.from(content, 'utf8') };
}

async function runSecurityAndRiskTests() {
  await ensurePostgresRunning();
  await seedDatabase();

  const app = createApp();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 4002;
  const baseUrl = `http://127.0.0.1:${port}`;

  const cleanupPaths: string[] = [];

  try {
    console.log('[Test] Running document parser, RBAC, duplicate-hash risk, and CSV report tests...');

    // 1. Unit test: Document parser extracts GST, PAN, expiry, and flags expired docs
    const expiredCert = await makeTempTextCert(`expired-${Date.now()}.txt`, [
      'ISO 9001:2015 QUALITY CERTIFICATE',
      'Legal Name: Test Infra Solutions Pvt. Ltd.',
      'GSTIN: 27AAACT9999K1Z5',
      'PAN: AAACT9999K',
      'Valid Until: 15/01/2023',
    ]);
    cleanupPaths.push(expiredCert.filePath);

    const parsed = await parseDocumentFile(expiredCert.filePath, 'text/plain', 'ISO_Cert.txt');
    assert.equal(parsed.extractedGst, '27AAACT9999K1Z5');
    assert.equal(parsed.extractedPan, 'AAACT9999K');
    assert.equal(parsed.isExpired, true, '2023 expiry date must be flagged as expired');
    assert.equal(parsed.classifiedType, 'ISO_CERTIFICATE');

    // 2. Auth & RBAC enforcement checks
    const unauth = await fetch(`${baseUrl}/api/tenders`);
    assert.equal(unauth.status, 401, 'Unauthenticated request must return 401');

    const procLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'procurement@gemverify.gov.in', password: 'Password@123' }),
    });
    assert.equal(procLogin.status, 200);
    const procAuth = (await procLogin.json()) as { token: string };

    // Procurement Officer cannot access Super Admin user management
    const adminUsersAttempt = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${procAuth.token}` },
    });
    assert.equal(adminUsersAttempt.status, 403, 'Non-admin must receive 403 on /api/admin/users');

    // Procurement Officer cannot submit final Evaluation Officer decision
    const evalAttempt = await fetch(`${baseUrl}/api/verification/bids/nonexistent/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${procAuth.token}` },
      body: JSON.stringify({ decision: 'APPROVED', decisionReason: 'Unauthorized attempt' }),
    });
    assert.equal(evalAttempt.status, 403, 'Procurement Officer must receive 403 on /evaluate');

    // 3. Duplicate document hash & GST mismatch risk detection across two vendors
    const tenderResp = await fetch(`${baseUrl}/api/tenders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${procAuth.token}` },
      body: JSON.stringify({
        tenderNumber: `GEM/2026/RISK/${Date.now()}`,
        title: 'Risk Engine Duplicate Hash Test Tender',
        department: 'Audit Directorate',
        category: 'Cybersecurity & Networking',
        state: 'Delhi',
        description: 'Automated test tender verifying duplicate SHA-256 detection.',
        estimatedValue: 20000000,
        emdAmount: 400000,
        minTurnoverCr: 10,
        minExperienceYears: 2,
        submissionDeadline: new Date(Date.now() + 10 * 86400000).toISOString(),
        status: 'PUBLISHED',
      }),
    });
    assert.equal(tenderResp.status, 201);
    const { tender } = (await tenderResp.json()) as { tender: { id: string } };

    const ts = Date.now().toString().slice(-5);
    const registerAndBid = async (idx: number) => {
      const gst = `07AAAR${ts.slice(0, 1)}${idx}111K1Z5`;
      const pan = `AAAR${ts.slice(0, 1)}${idx}111K`;
      const reg = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: `Risk Vendor ${idx}`,
          email: `risk.v${idx}.${ts}@example.in`,
          password: 'Password@123',
          companyName: `Risk Test Vendor ${idx} Pvt. Ltd.`,
          gstNumber: gst,
          panNumber: pan,
          annualTurnoverCr: 20,
          yearsOfExperience: 5,
          address: 'Okhla Phase II',
          city: 'New Delhi',
          state: 'Delhi',
          pincode: '110020',
        }),
      });
      assert.equal(reg.status, 201);
      const auth = (await reg.json()) as { token: string };
      const bResp = await fetch(`${baseUrl}/api/bids`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` },
        body: JSON.stringify({
          tenderId: tender.id,
          quotedAmount: 19000000,
          deliveryTimelineDays: 30,
          technicalSummary: 'Standard compliant technical bid',
        }),
      });
      assert.equal(bResp.status, 201);
      const { bid } = (await bResp.json()) as { bid: { id: string } };
      return { token: auth.token, bidId: bid.id };
    };

    const v1 = await registerAndBid(1);
    const v2 = await registerAndBid(2);

    // Upload identical document buffer to BOTH bids
    const sharedForm1 = new FormData();
    sharedForm1.append('files', new Blob([new Uint8Array(expiredCert.buffer)], { type: 'text/plain' }), 'Shared_Cert.txt');
    sharedForm1.append('section', 'ELIGIBILITY');
    sharedForm1.append('documentType', 'ISO_CERTIFICATE');
    assert.equal(
      (await fetch(`${baseUrl}/api/bids/${v1.bidId}/documents`, { method: 'POST', headers: { Authorization: `Bearer ${v1.token}` }, body: sharedForm1 })).status,
      201
    );

    const sharedForm2 = new FormData();
    sharedForm2.append('files', new Blob([new Uint8Array(expiredCert.buffer)], { type: 'text/plain' }), 'Shared_Cert.txt');
    sharedForm2.append('section', 'ELIGIBILITY');
    sharedForm2.append('documentType', 'ISO_CERTIFICATE');
    assert.equal(
      (await fetch(`${baseUrl}/api/bids/${v2.bidId}/documents`, { method: 'POST', headers: { Authorization: `Bearer ${v2.token}` }, body: sharedForm2 })).status,
      201
    );

    // Run verification on bid 2 -> must detect duplicate hash, expired cert, AND GST mismatch -> HIGH risk
    const verifyBid2 = await fetch(`${baseUrl}/api/verification/bids/${v2.bidId}/run`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${procAuth.token}` },
    });
    assert.equal(verifyBid2.status, 200);
    const verifyData = (await verifyBid2.json()) as {
      riskAssessment: { riskLevel: string; duplicateDetected: boolean; expiredCertsCount: number };
    };
    assert.equal(verifyData.riskAssessment.duplicateDetected, true, 'Duplicate file hash across bids must be flagged');
    assert.equal(verifyData.riskAssessment.expiredCertsCount, 1, 'Expired certificate count must be 1');
    assert.equal(verifyData.riskAssessment.riskLevel, 'HIGH', 'Combined anomalies must trigger HIGH risk');

    // 4. CSV Report generation & download
    const csvResp = await fetch(`${baseUrl}/api/reports/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${procAuth.token}` },
      body: JSON.stringify({
        reportType: 'TENDER_REPORT',
        format: 'CSV',
        title: 'Security Test CSV Export',
        tenderId: tender.id,
      }),
    });
    assert.equal(csvResp.status, 201);
    const { reportId } = (await csvResp.json()) as { reportId: string };
    const csvDl = await fetch(`${baseUrl}/api/reports/${reportId}/download`, {
      headers: { Authorization: `Bearer ${procAuth.token}` },
    });
    assert.equal(csvDl.status, 200);
    const csvText = await csvDl.text();
    assert.ok(csvText.includes('TenderNumber,Title,Department'), 'CSV header must be present');

    // 5. Cleanup test tender
    const delResp = await fetch(`${baseUrl}/api/tenders/${tender.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${procAuth.token}` },
    });
    assert.equal(delResp.status, 200);

    console.log('✅ ALL SECURITY, RBAC, PARSER, DUPLICATE-HASH RISK & CSV REPORT TESTS PASSED!');
  } finally {
    for (const p of cleanupPaths) {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    server.close();
    await Promise.race([
      stopEmbeddedPostgres(),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  }
}

runSecurityAndRiskTests()
  .then(() => process.exit(0))
  .catch(async (err) => {
  console.error('❌ Security & Risk test failed:', err);
  await Promise.race([
    stopEmbeddedPostgres(),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);
  process.exit(1);
});
