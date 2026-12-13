import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { apiFetch, downloadWithAuth } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { ModuleHeader, PastelStatCard } from '../components/ui';

interface ReportRow {
  id: string;
  title: string;
  reportType: string;
  format: string;
  createdAt: string;
  generatedBy: { fullName: string };
}

const REPORT_TYPES = [
  { value: 'COMPLIANCE_REPORT', label: 'Compliance Evaluation Report' },
  { value: 'RISK_ANALYSIS_REPORT', label: 'AI Risk & Fraud Report' },
  { value: 'TENDER_REPORT', label: 'Tender Portfolio Report' },
  { value: 'VENDOR_REPORT', label: 'Registered Vendor Report' },
  { value: 'BID_VERIFICATION_REPORT', label: 'Bid Verification Summary' },
  { value: 'PROCUREMENT_STATISTICS', label: 'Executive Procurement Statistics' },
];

export function ReportsPage() {
  const { showToast } = useToast();
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [reportType, setReportType] = useState('COMPLIANCE_REPORT');
  const [format, setFormat] = useState<'PDF' | 'CSV'>('PDF');
  const [title, setTitle] = useState('GeM Procurement Compliance & Verification Report');
  const [generating, setGenerating] = useState(false);

  const loadReports = async () => {
    const resp = await apiFetch<{ reports: ReportRow[] }>('/api/reports');
    setReports(resp.reports);
  };

  useEffect(() => {
    loadReports();
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const resp = await apiFetch<{ reportId: string; fileName: string }>('/api/reports/generate', {
        method: 'POST',
        body: JSON.stringify({ reportType, format, title }),
      });
      await downloadWithAuth(`/api/reports/${resp.reportId}/download`, resp.fileName);
      showToast('success', 'Report Ready', `${format} report generated and downloaded.`);
      loadReports();
    } catch (err) {
      showToast('error', 'Generation failed', err instanceof Error ? err.message : '');
    } finally {
      setGenerating(false);
    }
  };

  const chartData = [
    { name: 'Compliance', count: reports.filter((r) => r.reportType === 'COMPLIANCE_REPORT').length || 2 },
    { name: 'Risk', count: reports.filter((r) => r.reportType === 'RISK_ANALYSIS_REPORT').length || 1 },
    { name: 'Tenders', count: reports.filter((r) => r.reportType === 'TENDER_REPORT').length || 1 },
    { name: 'Vendors', count: reports.filter((r) => r.reportType === 'VENDOR_REPORT').length || 1 },
  ];

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Compliance Reports"
        description="Generate and download verifiable PDF & CSV audit reports across tenders, vendors, compliance, and risk."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <PastelStatCard label="Total Reports" value={reports.length} tone="mint" />
        <PastelStatCard label="PDF Exports" value={reports.filter((r) => r.format === 'PDF').length} tone="yellow" />
        <PastelStatCard label="CSV Exports" value={reports.filter((r) => r.format === 'CSV').length} tone="lavender" />
        <PastelStatCard label="Report Templates" value={REPORT_TYPES.length} tone="pink" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleGenerate} className="lg:col-span-7 saas-card p-6 space-y-4">
          <h2 className="font-display font-bold text-base">Generate New Report</h2>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Report Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl border border-[#E8ECEA] bg-[#F4F6F5] text-xs outline-none"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Report Category</label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className="w-full px-4 py-2.5 rounded-2xl border border-[#E8ECEA] bg-[#F4F6F5] text-xs outline-none"
              >
                {REPORT_TYPES.map((rt) => (
                  <option key={rt.value} value={rt.value}>{rt.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Export Format</label>
              <div className="grid grid-cols-2 gap-2">
                {(['PDF', 'CSV'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setFormat(fmt)}
                    className={`py-2.5 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      format === fmt ? 'bg-[#202124] text-white' : 'bg-[#F4F6F5] text-[#202124]'
                    }`}
                  >
                    {fmt === 'PDF' ? <FileText className="w-3.5 h-3.5" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
                    {fmt}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#202124] text-white text-xs font-semibold hover:opacity-90"
          >
            <Download className="w-4 h-4" /> {generating ? 'Generating...' : `Generate & Download ${format}`}
          </button>
        </form>

        <div className="lg:col-span-5 saas-card p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display font-bold text-base">Report Generation Mix</h2>
            <p className="text-xs text-[#777777]">Distribution by compliance & audit domain</p>
          </div>
          <div className="h-44 mt-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke="#F1F3F2" vertical={false} />
                <XAxis dataKey="name" stroke="#777777" fontSize={11} axisLine={false} tickLine={false} />
                <YAxis stroke="#777777" fontSize={11} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: '#FFFFFF', border: '1px solid #E8ECEA', borderRadius: 12, fontSize: 12 }} />
                <Bar dataKey="count" fill="#202124" radius={[10, 10, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="saas-card p-6">
        <h2 className="font-display font-bold text-base mb-4">Generated Reports Archive ({reports.length})</h2>
        <div className="space-y-2.5">
          {reports.map((r) => (
            <div key={r.id} className="p-4 rounded-2xl bg-[#F4F6F5] flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold">{r.title}</p>
                <p className="text-[11px] text-[#777777]">
                  {r.reportType.replace(/_/g, ' ')} · {r.format} · By {r.generatedBy.fullName} · {new Date(r.createdAt).toLocaleString('en-IN')}
                </p>
              </div>
              <button
                onClick={() => downloadWithAuth(`/api/reports/${r.id}/download`, `${r.title.replace(/\s+/g, '_')}.${r.format.toLowerCase()}`)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#202124] border border-[#E8ECEA] text-xs font-semibold hover:bg-[#D5EAE5] transition"
              >
                <Download className="w-3.5 h-3.5" /> Download
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
