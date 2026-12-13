import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, HelpCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ComplianceRing, ModuleHeader, PastelStatCard, SkeletonCard, StatusBadge } from '../components/ui';

interface ComplianceCheckItem {
  id: string;
  bidId: string;
  overallPercentage: number;
  technicalScore: number;
  passedCount: number;
  failedCount: number;
  missingCount: number;
  warningCount: number;
  aiProvider: string;
  summaryExplanation: string;
  bid: {
    id: string;
    bidNumber: string;
    status: string;
    technicalSummary: string | null;
    vendor: { companyName: string; yearsOfExperience: number; state: string };
    tender: { tenderNumber: string; title: string; minExperienceYears: number };
    evaluations: Array<{ decision: string; technicalRemarks: string | null; decisionReason: string; officer: { fullName: string } }>;
  };
  results: Array<{
    id: string;
    status: string;
    scoreAwarded: number;
    maxScore: number;
    evidenceText: string;
    aiExplanation: string;
    tenderRequirement: { code: string; title: string; category: string };
  }>;
}

export function TechnicalEvaluationPage() {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const [checks, setChecks] = useState<ComplianceCheckItem[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [decision, setDecision] = useState<'APPROVED' | 'CLARIFICATION_REQUESTED' | 'REJECTED'>('APPROVED');
  const [technicalRemarks, setTechnicalRemarks] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const canEvaluate = hasRole('SUPER_ADMIN', 'EVALUATION_OFFICER');

  const loadData = async () => {
    setLoading(true);
    try {
      const resp = await apiFetch<{ checks: ComplianceCheckItem[] }>('/api/verification/compliance');
      setChecks(resp.checks);
      if (!selectedId && resp.checks[0]) setSelectedId(resp.checks[0].id);
    } catch (err) {
      showToast('error', 'Failed to load technical evaluations', err instanceof Error ? err.message : '');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const current = checks.find((c) => c.id === selectedId) || checks[0];

  const handleDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current || reason.trim().length < 5) {
      showToast('warning', 'Justification required', 'Enter at least 5 characters for the technical decision reason.');
      return;
    }
    setSaving(true);
    try {
      await apiFetch(`/api/verification/bids/${current.bidId}/evaluate`, {
        method: 'POST',
        body: JSON.stringify({ decision, technicalRemarks, decisionReason: reason }),
      });
      showToast('success', 'Technical Evaluation Saved', `${decision} recorded in audit log.`);
      setReason('');
      setTechnicalRemarks('');
      loadData();
    } catch (err) {
      showToast('error', 'Save failed', err instanceof Error ? err.message : '');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <SkeletonCard className="h-96" />;

  const avgTech =
    checks.length > 0 ? Number((checks.reduce((s, c) => s + c.technicalScore, 0) / checks.length).toFixed(1)) : 0;
  const totalPassed = checks.reduce((s, c) => s + c.passedCount, 0);
  const pendingCount = checks.filter((c) => !c.bid.evaluations[0]).length;

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Technical Evaluation"
        description="Evaluate technical specifications, experience criteria, SLA adherence, and record officer technical decisions."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <PastelStatCard label="Bids Evaluated" value={checks.length} tone="mint" />
        <PastelStatCard label="Avg Technical Score" value={avgTech} suffix="%" decimals={1} tone="lavender" />
        <PastelStatCard label="Criteria Passed" value={totalPassed} tone="yellow" />
        <PastelStatCard label="Pending Officer Sign-Off" value={pendingCount} tone="pink" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-2.5">
          {checks.map((c, idx) => (
            <button
              key={c.id}
              onClick={() => setSelectedId(c.id)}
              className={`w-full text-left p-4 rounded-[22px] transition border ${
                current?.id === c.id
                  ? idx % 2 === 0
                    ? 'pastel-mint border-[#202124]'
                    : 'pastel-lavender border-[#202124]'
                  : 'saas-card hover:bg-[#F4F6F5]/60'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">{c.bid.bidNumber}</span>
                <span className="text-sm font-bold tabular-nums">{c.technicalScore}% Tech</span>
              </div>
              <p className="text-xs font-semibold mt-1 truncate">{c.bid.vendor.companyName}</p>
              <p className="text-[11px] text-[#777777] truncate">{c.bid.tender.tenderNumber}</p>
            </button>
          ))}
        </div>

        {current && (
          <div className="lg:col-span-8 space-y-5">
            <div className="saas-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-3 py-1 rounded-full bg-[#F4F6F5] text-xs font-bold">{current.bid.bidNumber}</span>
                  <StatusBadge status={current.bid.status} />
                </div>
                <h2 className="font-display text-xl font-bold">{current.bid.vendor.companyName}</h2>
                <p className="text-xs text-[#777777]">
                  Experience: {current.bid.vendor.yearsOfExperience} yrs (Required: {current.bid.tender.minExperienceYears} yrs) ·{' '}
                  {current.bid.technicalSummary || 'Standard GeM Technical Proposal'}
                </p>
              </div>
              <ComplianceRing percentage={current.technicalScore} size={88} strokeWidth={8} label="Technical" />
            </div>

            <div className="saas-card p-6 space-y-3">
              <h3 className="font-display font-bold text-base">Technical & Eligibility Clause Matrix</h3>
              {current.results
                .filter((r) => r.tenderRequirement.category !== 'FINANCIAL')
                .map((r) => (
                  <div key={r.id} className="p-4 rounded-2xl bg-[#F4F6F5] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {r.status === 'PASSED' ? (
                          <CheckCircle2 className="w-4 h-4 text-[#202124]" />
                        ) : r.status === 'WARNING' ? (
                          <AlertTriangle className="w-4 h-4 text-[#202124]" />
                        ) : r.status === 'MISSING' ? (
                          <HelpCircle className="w-4 h-4 text-[#202124]" />
                        ) : (
                          <XCircle className="w-4 h-4 text-[#202124]" />
                        )}
                        <span className="text-xs font-bold">
                          {r.tenderRequirement.code}: {r.tenderRequirement.title}
                        </span>
                      </div>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="text-xs text-[#202124]/80">
                      <strong>Evidence:</strong> {r.evidenceText}
                    </p>
                    <p className="text-[11px] text-[#777777]">{r.aiExplanation}</p>
                  </div>
                ))}
            </div>

            <div className="saas-card p-6 space-y-4">
              <h3 className="font-display font-bold text-base">Evaluation Officer Technical Sign-Off</h3>
              {current.bid.evaluations[0] && (
                <div className="p-3.5 rounded-2xl bg-[#B9E5CC] text-[#202124] text-xs font-medium">
                  <strong>Latest Decision:</strong> {current.bid.evaluations[0].decision} by {current.bid.evaluations[0].officer.fullName} — "
                  {current.bid.evaluations[0].decisionReason}"
                </div>
              )}

              {canEvaluate ? (
                <form onSubmit={handleDecision} className="space-y-3">
                  <div className="grid grid-cols-3 gap-2.5">
                    {(['APPROVED', 'CLARIFICATION_REQUESTED', 'REJECTED'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setDecision(opt)}
                        className={`py-2.5 px-3 rounded-full text-xs font-semibold transition ${
                          decision === opt ? 'bg-[#202124] text-white' : 'bg-[#F4F6F5] text-[#202124]'
                        }`}
                      >
                        {opt.replace(/_/g, ' ')}
                      </button>
                    ))}
                  </div>
                  <input
                    value={technicalRemarks}
                    onChange={(e) => setTechnicalRemarks(e.target.value)}
                    placeholder="Technical specification remarks (SLA, OEM authorization, ISO validity)..."
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#F4F6F5] border border-[#E8ECEA] text-xs outline-none"
                  />
                  <textarea
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Official evaluation decision reason (saved to audit log)..."
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#F4F6F5] border border-[#E8ECEA] text-xs outline-none"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 rounded-full bg-[#202124] text-white text-xs font-semibold"
                  >
                    {saving ? 'Recording...' : 'Submit Technical Evaluation'}
                  </button>
                </form>
              ) : (
                <p className="text-xs text-[#777777]">Only Evaluation Officers or Super Admins can record technical evaluation decisions.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
