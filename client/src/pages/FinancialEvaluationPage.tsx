import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { apiFetch, formatCrores, formatINR } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { ComplianceRing, ModuleHeader, PastelStatCard, SkeletonCard, StatusBadge } from '../components/ui';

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
    status: string;
    vendor: {
      companyName: string;
      gstNumber: string;
      state: string;
      annualTurnoverCr: number;
      msmeRegistered: boolean;
    };
    evaluations: Array<{ decision: string; officer: { fullName: string } }>;
  }>;
}

export function FinancialEvaluationPage() {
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
      .catch((err) => showToast('error', 'Financial comparison unavailable', err.message))
      .finally(() => setLoading(false));
  }, [tenderId]);

  const bids = compare?.bids || [];
  const lowestQuote = bids.length ? Math.min(...bids.map((b) => b.quotedAmount)) : 0;
  const avgFinScore = bids.length ? Number((bids.reduce((s, b) => s + b.financialScore, 0) / bids.length).toFixed(1)) : 0;
  const turnoverCompliant = compare
    ? bids.filter((b) => b.vendor.annualTurnoverCr >= compare.tender.minTurnoverCr).length
    : 0;

  const chartData = bids.map((b) => ({
    vendor: b.vendor.companyName.split(' ')[0],
    quotedCr: Number((b.quotedAmount / 10000000).toFixed(2)),
    estimateCr: compare ? Number((compare.tender.estimatedValue / 10000000).toFixed(2)) : 0,
  }));

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Financial Evaluation"
        description="Compare quoted BoQ pricing against tender estimates, verify CA turnover criteria, and identify L1 bidders."
        actions={
          <select
            value={tenderId}
            onChange={(e) => setTenderId(e.target.value)}
            className="px-4 py-2 rounded-full bg-[#F4F6F5] border border-[#E8ECEA] text-xs font-semibold max-w-sm outline-none"
          >
            {tenders.map((t) => (
              <option key={t.id} value={t.id}>
                {t.tenderNumber} — {t.title.slice(0, 44)}
              </option>
            ))}
          </select>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <PastelStatCard label="Financial Bids" value={bids.length} tone="mint" />
        <PastelStatCard label="Avg Financial Score" value={avgFinScore} suffix="%" decimals={1} tone="yellow" />
        <PastelStatCard
          label="L1 Lowest Quote"
          value={lowestQuote ? Number((lowestQuote / 10000000).toFixed(2)) : 0}
          prefix="₹"
          suffix=" Cr"
          decimals={2}
          tone="lavender"
        />
        <PastelStatCard label="Turnover Compliant" value={turnoverCompliant} tone="pink" />
      </div>

      {loading ? (
        <SkeletonCard className="h-80" />
      ) : !compare || bids.length === 0 ? (
        <div className="saas-card p-10 text-center text-sm text-[#777777]">
          No financial bids submitted yet for {compare?.tender.tenderNumber || 'this tender'}.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Price vs Estimate Bar Chart */}
          <div className="saas-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-base font-bold">Quoted Price Comparison (INR Crores)</h2>
                <p className="text-xs text-[#777777]">
                  Tender Estimate: {formatCrores(compare.tender.estimatedValue)} · Min Turnover: ₹{compare.tender.minTurnoverCr} Cr
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#FFE8A8] text-[#202124] text-xs font-semibold">
                AI scores advisory only — Officer review required
              </span>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid stroke="#F1F3F2" vertical={false} />
                  <XAxis dataKey="vendor" stroke="#777777" fontSize={11} axisLine={false} tickLine={false} />
                  <YAxis stroke="#777777" fontSize={11} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: '#FFFFFF', border: '1px solid #E8ECEA', borderRadius: 14, fontSize: 12 }} />
                  <Bar dataKey="quotedCr" name="Quoted (Cr)" fill="#202124" radius={[10, 10, 0, 0]} />
                  <Bar dataKey="estimateCr" name="Tender Est (Cr)" fill="#D5EAE5" radius={[10, 10, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Side-by-Side Financial Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {bids.map((b) => {
              const isL1 = b.quotedAmount === lowestQuote;
              const variancePct = Number(
                (((b.quotedAmount - compare.tender.estimatedValue) / compare.tender.estimatedValue) * 100).toFixed(1)
              );
              const meetsTurnover = b.vendor.annualTurnoverCr >= compare.tender.minTurnoverCr;
              return (
                <div key={b.id} className="saas-card p-5 flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-bold text-[#777777]">{b.bidNumber}</span>
                      <div className="flex items-center gap-1.5">
                        {isL1 && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#B9E5CC] text-[#202124] text-[10px] font-bold">
                            L1 BIDDER
                          </span>
                        )}
                        <StatusBadge status={b.status} />
                      </div>
                    </div>

                    <h3 className="font-display text-base font-bold">{b.vendor.companyName}</h3>
                    <p className="text-[11px] text-[#777777]">{b.vendor.state} · GSTIN: {b.vendor.gstNumber}</p>

                    <div className="my-4 p-4 rounded-2xl bg-[#F4F6F5] flex items-center justify-between">
                      <div>
                        <p className="text-[11px] text-[#777777]">Quoted Amount</p>
                        <p className="font-display text-lg font-bold tabular-nums">{formatINR(b.quotedAmount)}</p>
                        <p className="text-[11px] font-semibold text-[#777777]">
                          {variancePct > 0 ? `+${variancePct}%` : `${variancePct}%`} vs Estimate
                        </p>
                      </div>
                      <ComplianceRing percentage={b.financialScore} size={68} strokeWidth={6} label="Fin" />
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[#777777]">Annual Turnover</span>
                        <span className="font-semibold inline-flex items-center gap-1">
                          ₹{b.vendor.annualTurnoverCr} Cr
                          {meetsTurnover ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#202124]" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-[#D95367]" />
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#777777]">MSME Preference</span>
                        <span className="font-semibold">{b.vendor.msmeRegistered ? 'Eligible (Udyam)' : 'Standard'}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-[#777777]">Risk Rating</span>
                        <StatusBadge status={b.riskLevel} />
                      </div>
                    </div>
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
