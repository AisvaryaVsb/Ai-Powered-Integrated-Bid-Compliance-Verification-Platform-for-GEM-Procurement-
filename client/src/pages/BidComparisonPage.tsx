import React, { useEffect, useState } from 'react';
import { GitCompare, CheckCircle2, XCircle } from 'lucide-react';
import { apiFetch, formatCrores, formatINR } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { ComplianceRing, SkeletonCard, StatusBadge } from '../components/ui';

interface CompareData {
  tender: {
    id: string;
    tenderNumber: string;
    title: string;
    estimatedValue: number;
    minTurnoverCr: number;
    minExperienceYears: number;
  };
  bids: Array<{
    id: string;
    bidNumber: string;
    quotedAmount: number;
    deliveryTimelineDays: number;
    overallCompliance: number;
    technicalScore: number;
    financialScore: number;
    riskLevel: string;
    riskScore: number;
    status: string;
    vendor: {
      companyName: string;
      gstNumber: string;
      state: string;
      annualTurnoverCr: number;
      yearsOfExperience: number;
      msmeRegistered: boolean;
      performanceScore: number;
    };
    documents: Array<{ id: string; documentType: string; isExpired: boolean }>;
    evaluations: Array<{ decision: string; officer: { fullName: string }; decisionReason: string }>;
  }>;
}

export function BidComparisonPage() {
  const { showToast } = useToast();
  const [tenders, setTenders] = useState<Array<{ id: string; tenderNumber: string; title: string }>>([]);
  const [tenderId, setTenderId] = useState('');
  const [compare, setCompare] = useState<CompareData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ tenders: Array<{ id: string; tenderNumber: string; title: string }> }>('/api/tenders')
      .then((res) => {
        setTenders(res.tenders);
        if (res.tenders[0]) setTenderId(res.tenders[0].id);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!tenderId) return;
    setLoading(true);
    apiFetch<CompareData>(`/api/bids/compare/tender/${tenderId}`)
      .then(setCompare)
      .catch((err) => showToast('error', 'Comparison error', err.message))
      .finally(() => setLoading(false));
  }, [tenderId]);

  const lowestQuote = compare?.bids.length ? Math.min(...compare.bids.map((b) => b.quotedAmount)) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold flex items-center gap-2">
            <GitCompare className="w-6 h-6 text-[#477BFF]" /> Side-by-Side Bid Comparison & Evaluation
          </h1>
          <p className="text-xs text-gray-500">
            Compare quoted prices, technical & financial compliance, eligibility, certificates, and risk side-by-side
          </p>
        </div>
        <select
          value={tenderId}
          onChange={(e) => setTenderId(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold max-w-md"
        >
          {tenders.map((t) => (
            <option key={t.id} value={t.id}>
              {t.tenderNumber} — {t.title.slice(0, 52)}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <SkeletonCard className="h-96" />
      ) : !compare || compare.bids.length === 0 ? (
        <div className="quantix-glass-card rounded-3xl p-10 text-center text-sm text-gray-500">
          No bids submitted yet for {compare?.tender.tenderNumber || 'this tender'}.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 shadow-xs rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span>
              <strong>Tender Benchmark:</strong> Est. {formatCrores(compare.tender.estimatedValue)} · Min Turnover ₹{compare.tender.minTurnoverCr} Cr · Min Exp {compare.tender.minExperienceYears} yrs
            </span>
            <span className="text-amber-600 font-semibold">
              Human Governance: AI scores are advisory; contracts are awarded only after officer evaluation.
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {compare.bids.map((b) => {
              const isL1 = b.quotedAmount === lowestQuote;
              return (
                <div key={b.id} className="quantix-glass-card rounded-3xl p-5 flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-bold text-slate-500">{b.bidNumber}</span>
                      <div className="flex items-center gap-1.5">
                        {isL1 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 text-[10px] font-extrabold">
                            L1 QUOTE
                          </span>
                        )}
                        <StatusBadge status={b.status} />
                      </div>
                    </div>

                    <h2 className="font-display text-base font-extrabold">{b.vendor.companyName}</h2>
                    <p className="text-[11px] text-slate-500">{b.vendor.state} · GST: {b.vendor.gstNumber}</p>

                    <div className="my-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
                      <div>
                        <p className="text-[11px] text-slate-500">Quoted Price</p>
                        <p className="font-display text-lg font-extrabold text-slate-900 tabular-nums">{formatINR(b.quotedAmount)}</p>
                        <p className="text-[11px] text-slate-500">Delivery: {b.deliveryTimelineDays} days</p>
                      </div>
                      <ComplianceRing percentage={b.overallCompliance} size={68} strokeWidth={6} />
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Technical / Financial Score</span>
                        <span className="font-bold">{b.technicalScore}% / {b.financialScore}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Turnover (Req ₹{compare.tender.minTurnoverCr} Cr)</span>
                        <span className="font-semibold inline-flex items-center gap-1">
                          ₹{b.vendor.annualTurnoverCr} Cr
                          {b.vendor.annualTurnoverCr >= compare.tender.minTurnoverCr ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-[#F0445E]" />
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Experience (Req {compare.tender.minExperienceYears} yrs)</span>
                        <span className="font-semibold">{b.vendor.yearsOfExperience} yrs</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-gray-500">AI Risk Indicator</span>
                        <StatusBadge status={b.riskLevel} />
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Certificates Attached</span>
                        <span className="font-semibold">{b.documents.length} file(s)</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-black/5 text-xs">
                    {b.evaluations[0] ? (
                      <p className="text-emerald-500 font-semibold">
                        Officer Decision: {b.evaluations[0].decision} ({b.evaluations[0].officer.fullName})
                      </p>
                    ) : (
                      <p className="text-amber-500 font-semibold">Awaiting Evaluation Officer decision</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
