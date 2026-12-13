import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../db/prisma.js';
import { ReportType } from '@prisma/client';

const REPORT_DIR = path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads', 'reports');
fs.mkdirSync(REPORT_DIR, { recursive: true });

export async function generateReportFile(params: {
  reportType: ReportType;
  format: 'PDF' | 'CSV';
  title: string;
  generatedById: string;
  tenderId?: string;
  bidId?: string;
}): Promise<{ reportId: string; filePath: string; fileName: string; summary: Record<string, unknown> }> {
  const timestamp = Date.now();
  const ext = params.format === 'CSV' ? 'csv' : 'pdf';
  const fileName = `${params.reportType.toLowerCase()}-${timestamp}.${ext}`;
  const filePath = path.join(REPORT_DIR, fileName);

  // Gather live DB snapshot depending on reportType
  const tenders = await prisma.tender.findMany({
    where: params.tenderId ? { id: params.tenderId } : undefined,
    include: { bids: { include: { vendor: true } }, requirements: true },
    orderBy: { createdAt: 'desc' },
  });

  const bids = await prisma.bid.findMany({
    where: params.bidId ? { id: params.bidId } : params.tenderId ? { tenderId: params.tenderId } : undefined,
    include: {
      vendor: true,
      tender: true,
      complianceChecks: { orderBy: { checkedAt: 'desc' }, take: 1, include: { results: { include: { tenderRequirement: true } } } },
      riskAssessments: { orderBy: { assessedAt: 'desc' }, take: 1 },
      evaluations: { orderBy: { evaluatedAt: 'desc' }, take: 1, include: { officer: true } },
    },
    orderBy: { submittedAt: 'desc' },
  });

  const vendors = await prisma.vendor.findMany({
    include: { _count: { select: { bids: true, documents: true } } },
    orderBy: { performanceScore: 'desc' },
  });

  const summary = {
    generatedAt: new Date().toISOString(),
    tendersCount: tenders.length,
    bidsCount: bids.length,
    vendorsCount: vendors.length,
    averageCompliance:
      bids.length > 0 ? Number((bids.reduce((acc, b) => acc + b.overallCompliance, 0) / bids.length).toFixed(1)) : 0,
    highRiskCount: bids.filter((b) => b.riskLevel === 'HIGH').length,
  };

  if (params.format === 'CSV') {
    const rows: string[] = [];
    if (params.reportType === 'TENDER_REPORT') {
      rows.push('TenderNumber,Title,Department,State,Category,EstimatedValueINR,Status,BidCount,Deadline');
      for (const t of tenders) {
        rows.push(
          `"${t.tenderNumber}","${t.title.replace(/"/g, '""')}","${t.department}","${t.state}","${t.category}",${t.estimatedValue},"${t.status}",${t.bids.length},"${t.submissionDeadline.toISOString()}"`
        );
      }
    } else if (params.reportType === 'VENDOR_REPORT') {
      rows.push('CompanyName,GeMSellerId,GSTIN,PAN,State,TurnoverCr,ExperienceYrs,VerificationStatus,PerformanceScore,BidCount');
      for (const v of vendors) {
        rows.push(
          `"${v.companyName.replace(/"/g, '""')}","${v.gemSellerId || ''}","${v.gstNumber}","${v.panNumber}","${v.state}",${v.annualTurnoverCr},${v.yearsOfExperience},"${v.verificationStatus}",${v.performanceScore},${v._count.bids}`
        );
      }
    } else {
      rows.push('BidNumber,TenderNumber,VendorName,QuotedAmountINR,CompliancePct,TechnicalScore,FinancialScore,RiskLevel,RiskScore,Status,OfficerDecision');
      for (const b of bids) {
        const decision = b.evaluations[0]?.decision || 'PENDING';
        rows.push(
          `"${b.bidNumber}","${b.tender.tenderNumber}","${b.vendor.companyName.replace(/"/g, '""')}",${b.quotedAmount},${b.overallCompliance},${b.technicalScore},${b.financialScore},"${b.riskLevel}",${b.riskScore},"${b.status}","${decision}"`
        );
      }
    }
    fs.writeFileSync(filePath, rows.join('\n'), 'utf8');
  } else {
    await new Promise<void>((resolve, reject) => {
      const doc = new PDFDocument({ margin: 48, size: 'A4' });
      const stream = fs.createWriteStream(filePath);
      doc.pipe(stream);

      doc.fillColor('#111318').fontSize(18).text('GeMVerify AI — Procurement Verification Report', { align: 'left' });
      doc.moveDown(0.3);
      doc.fillColor('#F0445E').fontSize(12).text(params.title);
      doc.fillColor('#555').fontSize(9.5).text(`Report Type: ${params.reportType}  |  Generated: ${new Date().toLocaleString('en-IN')}`);
      doc.moveDown(0.8);

      doc.fillColor('#111318').fontSize(11).text('Executive Summary', { underline: true });
      doc.moveDown(0.3);
      doc.fontSize(10).text(
        `Total Tenders: ${summary.tendersCount}   |   Total Bids: ${summary.bidsCount}   |   Registered Vendors: ${summary.vendorsCount}\n` +
          `Average Compliance: ${summary.averageCompliance}%   |   High-Risk Flagged Bids: ${summary.highRiskCount}`
      );
      doc.moveDown(0.8);

      if (params.reportType === 'TENDER_REPORT') {
        doc.fontSize(11).text('Tender Portfolio Summary', { underline: true });
        doc.moveDown(0.4);
        for (const t of tenders.slice(0, 20)) {
          doc.fontSize(10).fillColor('#111318').text(`${t.tenderNumber} — ${t.title}`);
          doc
            .fontSize(9)
            .fillColor('#444')
            .text(
              `State: ${t.state} | Dept: ${t.department} | Estimate: INR ${(t.estimatedValue / 10000000).toFixed(2)} Cr | Status: ${t.status} | Bids: ${t.bids.length}`
            );
          doc.moveDown(0.4);
        }
      } else if (params.reportType === 'VENDOR_REPORT') {
        doc.fontSize(11).text('Registered Vendor Registry & Compliance Standing', { underline: true });
        doc.moveDown(0.4);
        for (const v of vendors.slice(0, 25)) {
          doc.fontSize(10).fillColor('#111318').text(`${v.companyName} (${v.state})`);
          doc
            .fontSize(9)
            .fillColor('#444')
            .text(
              `GSTIN: ${v.gstNumber} | Turnover: INR ${v.annualTurnoverCr} Cr | Exp: ${v.yearsOfExperience} yrs | Status: ${v.verificationStatus} | Perf Score: ${v.performanceScore}`
            );
          doc.moveDown(0.4);
        }
      } else {
        doc.fontSize(11).text('Bid Compliance, Risk & Officer Evaluation Details', { underline: true });
        doc.moveDown(0.4);
        for (const b of bids.slice(0, 20)) {
          const check = b.complianceChecks[0];
          const risk = b.riskAssessments[0];
          const evalRec = b.evaluations[0];
          doc.fontSize(10.5).fillColor('#111318').text(`${b.bidNumber} — ${b.vendor.companyName}`);
          doc
            .fontSize(9)
            .fillColor('#333')
            .text(
              `Tender: ${b.tender.tenderNumber} | Quote: INR ${b.quotedAmount.toLocaleString('en-IN')} | Compliance: ${b.overallCompliance}% | Risk: ${b.riskLevel} (${b.riskScore}/100) | Status: ${b.status}`
            );
          if (check) {
            doc.fontSize(8.5).fillColor('#444').text(`Compliance AI (${check.aiProvider}): ${check.summaryExplanation}`);
          }
          if (risk) {
            doc.fontSize(8.5).fillColor('#444').text(`Risk Analysis: ${risk.summary}`);
          }
          if (evalRec) {
            doc
              .fontSize(8.5)
              .fillColor('#111318')
              .text(`Officer Decision (${evalRec.officer.fullName}): ${evalRec.decision} — ${evalRec.decisionReason}`);
          }
          doc.moveDown(0.5);
        }
      }

      doc.moveDown(1);
      doc
        .fontSize(8)
        .fillColor('#777')
        .text('Disclaimer: AI-assisted findings provide evidence and recommendations only. Final procurement award decisions rest exclusively with authorised GeM officers.');

      doc.end();
      stream.on('finish', resolve);
      stream.on('error', reject);
    });
  }

  const record = await prisma.report.create({
    data: {
      title: params.title,
      reportType: params.reportType,
      format: params.format,
      filePath,
      summaryJson: summary,
      parameters: { tenderId: params.tenderId || null, bidId: params.bidId || null },
      generatedById: params.generatedById,
    },
  });

  return { reportId: record.id, filePath, fileName, summary };
}
