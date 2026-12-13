import React, { useEffect, useState } from 'react';
import { AlertOctagon, CheckCircle2, ShieldAlert } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { SkeletonCard, StatusBadge } from '../components/ui';

interface RiskItem {
  id: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  riskScore: number;
  duplicateDetected: boolean;
  expiredCertsCount: number;
  aiProvider: string;
  summary: string;
  officerReviewed: boolean;
  officerReviewNote: string | null;
  alertsJson: Array<{
    category: string;
    severity: string;
    title: string;
    explanation: string;
    evidence: string;
  }>;
  bid: {
    id: string;
    bidNumber: string;
    vendor: { companyName: string; gstNumber: string };
    tender: { tenderNumber: string; title: string };
  };
}

export function RiskAnalysisPage() {
  const { showToast } = useToast();
  const [risks, setRisks] = useState<RiskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [notes, setNotes] = useState<Record<string, string>>({});

  const loadRisks = async () => {
    setLoading(true);
    try {
      const resp = await apiFetch<{ risks: RiskItem[] }>('/api/verification/risks');
      setRisks(resp.risks);
    } catch (err) {
      showToast('error', 'Failed to load risk cases', err instanceof Error ? err.message : '');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRisks();
  }, []);

  const markReviewed = async (id: string) => {
    try {
      await apiFetch(`/api/verification/risk/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ officerReviewNote: notes[id] || 'Investigated and logged by authorised officer.' }),
      });
      showToast('success', 'Risk Case Reviewed', 'Officer review note recorded.');
      loadRisks();
    } catch (err) {
      showToast('error', 'Review failed', err instanceof Error ? err.message : '');
    }
  };

  const filtered = risks.filter((r) => levelFilter === 'ALL' || r.riskLevel === levelFilter);

  if (loading) return <SkeletonCard className="h-96" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold flex items-center gap-2">
            <AlertOctagon className="w-6 h-6 text-[#F0445E]" /> AI Risk & Fraud Detection
          </h1>
          <p className="text-xs text-gray-500">
            Duplicate SHA-256 document checks, expired certificates, GST/PAN inconsistencies, and pricing anomaly alerts
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-white p-1 rounded-full border border-gray-200">
          {['ALL', 'HIGH', 'MEDIUM', 'LOW'].map((lvl) => (
            <button
              key={lvl}
              onClick={() => setLevelFilter(lvl)}
              className={`px-3.5 py-1 rounded-full text-xs font-semibold transition ${
                levelFilter === lvl ? 'bg-[#F0445E] text-white' : 'text-gray-500'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {filtered.map((risk) => (
          <div key={risk.id} className="quantix-glass-card rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#F3F5F3] text-[#202124]">
                    {risk.bid.bidNumber}
                  </span>
                  <StatusBadge status={risk.riskLevel} />
                  {risk.duplicateDetected && (
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#F0445E]/15 text-[#F0445E]">
                      DUPLICATE HASH
                    </span>
                  )}
                  {risk.officerReviewed && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500">
                      <CheckCircle2 className="w-3 h-3" /> Officer Reviewed
                    </span>
                  )}
                </div>
                <h2 className="font-display text-lg font-bold mt-1.5">{risk.bid.vendor.companyName}</h2>
                <p className="text-xs text-gray-500">
                  {risk.bid.tender.tenderNumber} · {risk.bid.tender.title}
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2.5 text-center">
                <p className="text-[10px] uppercase text-slate-500 font-semibold">Risk Score</p>
                <p className={`font-display text-2xl font-extrabold tabular-nums ${risk.riskLevel === 'HIGH' ? 'text-[#F0445E]' : risk.riskLevel === 'MEDIUM' ? 'text-amber-500' : 'text-emerald-600'}`}>
                  {risk.riskScore}/100
                </p>
              </div>
            </div>

            <p className="text-xs text-gray-600">{risk.summary}</p>

            {risk.alertsJson && risk.alertsJson.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {risk.alertsJson.map((al, i) => (
                  <div key={i} className="p-3.5 rounded-2xl bg-[#F0445E]/5 border border-[#F0445E]/20 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold flex items-center gap-1.5 text-[#F0445E]">
                        <ShieldAlert className="w-4 h-4 shrink-0" /> {al.title}
                      </span>
                      <StatusBadge status={al.severity} />
                    </div>
                    <p className="text-xs text-gray-600">{al.explanation}</p>
                    <p className="text-[11px] font-mono text-gray-500">Evidence: {al.evidence}</p>
                  </div>
                ))}
              </div>
            )}

            {!risk.officerReviewed ? (
              <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-black/5">
                <input
                  value={notes[risk.id] || ''}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [risk.id]: e.target.value }))}
                  placeholder="Enter officer verification / escalation note..."
                  className="flex-1 px-3.5 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs"
                />
                <button
                  onClick={() => markReviewed(risk.id)}
                  className="px-4 py-2 rounded-full bg-[#D5EAE5] text-[#202124] text-xs font-bold shrink-0 hover:bg-[#c5e2db] transition"
                >
                  Acknowledge & Mark Reviewed
                </button>
              </div>
            ) : (
              <p className="text-xs text-emerald-500 font-medium">
                Officer Note: {risk.officerReviewNote}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
