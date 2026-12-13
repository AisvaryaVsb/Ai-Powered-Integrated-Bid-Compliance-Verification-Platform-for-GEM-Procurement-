import React, { useEffect, useState } from 'react';
import { ShieldCheck, Download, CheckCircle2, XCircle, AlertTriangle, HelpCircle } from 'lucide-react';
import { apiFetch, downloadWithAuth } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ComplianceRing, SkeletonCard, StatusBadge } from '../components/ui';

interface ComplianceCheckItem {
  id: string;
  bidId: string;
  overallPercentage: number;
  technicalScore: number;
  financialScore: number;
  passedCount: number;
  failedCount: number;
  missingCount: number;
  warningCount: number;
  aiProvider: string;
  isFallbackMode: boolean;
  summaryExplanation: string;
  checkedAt: string;
  bid: {
    id: string;
    bidNumber: string;
    status: string;
    vendor: { companyName: string; gstNumber: string };
    tender: { tenderNumber: string; title: string };
    evaluations: Array<{ decision: string; decisionReason: string; officer: { fullName: string } }>;
  };
  results: Array<{
    id: string;
    status: string;
    scoreAwarded: number;
    maxScore: number;
    evidenceText: string;
    aiExplanation: string;
    sourceDocumentName: string | null;
    tenderRequirement: { code: string; title: string; category: string };
  }>;
}

export function CompliancePage() {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const [checks, setChecks] = useState<ComplianceCheckItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [decision, setDecision] = useState<'APPROVED' | 'REJECTED' | 'CLARIFICATION_REQUESTED'>('APPROVED');
  const [reason, setReason] = useState('');
  const [submittingEval, setSubmittingEval] = useState(false);

  const canEvaluate = hasRole('SUPER_ADMIN', 'EVALUATION_OFFICER');

  const loadChecks = async () => {
    setLoading(true);
    try {
      const resp = await apiFetch<{ checks: ComplianceCheckItem[] }>('/api/verification/compliance');
      setChecks(resp.checks);
      if (!selectedId && resp.checks[0]) setSelectedId(resp.checks[0].id);
    } catch (err) {
      showToast('error', 'Failed to load compliance checks', err instanceof Error ? err.message : '');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadChecks();
  }, []);

  const current = checks.find((c) => c.id === selectedId) || checks[0];

  const submitEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current || reason.trim().length < 5) {
      showToast('warning', 'Reason required', 'Enter at least 5 characters explaining the officer decision.');
      return;
    }
    setSubmittingEval(true);
    try {
      await apiFetch(`/api/verification/bids/${current.bidId}/evaluate`, {
        method: 'POST',
        body: JSON.stringify({ decision, decisionReason: reason }),
      });
      showToast('success', 'Decision Recorded', `Officer decision (${decision}) saved to audit trail.`);
      setReason('');
      loadChecks();
    } catch (err) {
      showToast('error', 'Evaluation failed', err instanceof Error ? err.message : '');
    } finally {
      setSubmittingEval(false);
    }
  };

  const downloadCompliancePdf = async () => {
    if (!current) return;
    try {
      const resp = await apiFetch<{ reportId: string; fileName: string }>('/api/reports/generate', {
        method: 'POST',
        body: JSON.stringify({
          reportType: 'COMPLIANCE_REPORT',
          format: 'PDF',
          title: `Compliance Report - ${current.bid.bidNumber}`,
          bidId: current.bidId,
        }),
      });
      await downloadWithAuth(`/api/reports/${resp.reportId}/download`, resp.fileName);
      showToast('success', 'PDF Exported', 'Detailed compliance report downloaded.');
    } catch (err) {
      showToast('error', 'Export error', err instanceof Error ? err.message : '');
    }
  };

  if (loading) return <SkeletonCard className="h-96" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-[#477BFF]" /> Automated Bid Compliance Engine
          </h1>
          <p className="text-xs text-gray-500">
            Requirement-by-requirement verification with supporting evidence and mandatory human officer sign-off
          </p>
        </div>
        {current && (
          <button
            onClick={downloadCompliancePdf}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#D5EAE5] text-[#202124] text-xs font-bold hover:bg-[#c5e2db] transition"
          >
            <Download className="w-4 h-4" /> Export Compliance PDF
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left List */}
        <div className="lg:col-span-4 space-y-2.5">
          {checks.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedId(c.id)}
              className={`w-full text-left p-4 rounded-2xl border transition ${
                current?.id === c.id
                  ? 'bg-white border-[#477BFF] ring-2 ring-[#477BFF]/15 shadow-sm'
                  : 'quantix-glass-card hover:border-[#477BFF]/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">{c.bid.bidNumber}</span>
                <span className="text-sm font-extrabold text-[#477BFF]">{c.overallPercentage}%</span>
              </div>
              <p className="text-xs font-semibold mt-1 truncate">{c.bid.vendor.companyName}</p>
              <p className="text-[11px] opacity-70 truncate">{c.bid.tender.tenderNumber}</p>
              <div className="flex items-center gap-2 mt-2 text-[10px]">
                <span className="text-emerald-600 font-semibold">{c.passedCount} Passed</span>
                <span className="text-amber-600 font-semibold">{c.warningCount} Warn</span>
                <span className="text-[#F0445E] font-semibold">{c.failedCount + c.missingCount} Failed/Missing</span>
              </div>
            </button>
          ))}
        </div>

        {/* Right Detailed Breakdown */}
        {current && (
          <div className="lg:col-span-8 space-y-5">
            <div className="quantix-dark-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800">{current.bid.bidNumber}</span>
                  <StatusBadge status={current.bid.status} />
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-blue-50 text-[#477BFF] font-semibold">
                    {current.aiProvider}
                  </span>
                </div>
                <h2 className="font-display text-xl font-extrabold text-slate-900">{current.bid.vendor.companyName}</h2>
                <p className="text-xs text-slate-600 leading-relaxed">{current.summaryExplanation}</p>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <ComplianceRing percentage={current.overallPercentage} size={92} strokeWidth={8} label="Compliance" />
              </div>
            </div>

            {/* Requirement Breakdown */}
            <div className="quantix-glass-card rounded-3xl p-5 space-y-3">
              <h3 className="font-display font-bold text-sm">Requirement Evidence & AI Explanations</h3>
              {current.results.map((r) => (
                <div key={r.id} className="p-4 rounded-2xl bg-gray-50 border border-black/5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {r.status === 'PASSED' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      ) : r.status === 'WARNING' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-500" />
                      ) : r.status === 'MISSING' ? (
                        <HelpCircle className="w-4 h-4 text-[#F0445E]" />
                      ) : (
                        <XCircle className="w-4 h-4 text-[#F0445E]" />
                      )}
                      <span className="text-xs font-bold">
                        {r.tenderRequirement.code}: {r.tenderRequirement.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-gray-500">
                        {r.scoreAwarded}/{r.maxScore}
                      </span>
                      <StatusBadge status={r.status} />
                    </div>
                  </div>
                  <p className="text-xs text-gray-600">
                    <strong>Evidence:</strong> {r.evidenceText}
                  </p>
                  <p className="text-[11px] text-[#477BFF]">
                    <strong>AI Analysis:</strong> {r.aiExplanation}
                  </p>
                </div>
              ))}
            </div>

            {/* Human-in-the-loop Officer Approval Panel */}
            <div className="quantix-glass-card rounded-3xl p-5">
              <h3 className="font-display font-bold text-sm mb-2">Authorised Officer Evaluation & Sign-Off</h3>
              <p className="text-xs text-gray-500 mb-4">
                Policy Safeguard: AI provides compliance scores and evidence only. Final approval or rejection requires an authorised officer decision.
              </p>

              {current.bid.evaluations[0] && (
                <div className="mb-4 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-xs">
                  <strong>Latest Recorded Decision:</strong> {current.bid.evaluations[0].decision} by{' '}
                  {current.bid.evaluations[0].officer.fullName} — "{current.bid.evaluations[0].decisionReason}"
                </div>
              )}

              {canEvaluate ? (
                <form onSubmit={submitEvaluation} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(['APPROVED', 'CLARIFICATION_REQUESTED', 'REJECTED'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setDecision(opt)}
                        className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition ${
                          decision === opt
                            ? opt === 'APPROVED'
                              ? 'bg-emerald-500 text-white border-emerald-500'
                              : opt === 'REJECTED'
                                ? 'bg-[#F0445E] text-white border-[#F0445E]'
                                : 'bg-amber-500 text-white border-amber-500'
                            : 'border-gray-200'
                        }`}
                      >
                        {opt.replace(/_/g, ' ')}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Enter officer justification / compliance notes (stored in immutable Audit Trail)..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={submittingEval}
                    className="px-5 py-2.5 rounded-full bg-[#D5EAE5] text-[#202124] text-xs font-bold hover:bg-[#c5e2db] transition"
                  >
                    {submittingEval ? 'Saving Decision...' : 'Record Officer Decision'}
                  </button>
                </form>
              ) : (
                <p className="text-xs text-amber-500">Sign in as Evaluation Officer or Super Admin to record final bid decisions.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
