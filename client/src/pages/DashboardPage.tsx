import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  FileText,
  Sparkles,
  Calendar as CalendarIcon,
  RefreshCw,
} from 'lucide-react';
import { apiFetch, formatCrores } from '../lib/api';
import { PastelStatCard, SkeletonCard, StatusBadge } from '../components/ui';
import { IndiaMap, StateDatum } from '../components/IndiaMap';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface DashboardData {
  kpis: {
    totalTenders: number;
    totalBidsReceived: number;
    verifiedBids: number;
    pendingVerification: number;
    nonCompliantBids: number;
    registeredVendors: number;
    avgCompliance: number;
    avgTechnicalScore: number;
    avgFinancialScore: number;
    totalEstimatedValueCr: number;
  };
  stateDistribution: StateDatum[];
  categoryBreakdown: Array<{ category: string; tenders: number; totalValueCr: number; bids: number; avgCompliance: number }>;
  monthlyTrend: Array<{ month: string; tendersValueCr: number; complianceRate: number; verifiedCount: number }>;
  recentVerifications: Array<{
    id: string;
    bidId: string;
    bidNumber: string;
    vendorName: string;
    tenderNumber: string;
    overallPercentage: number;
    aiProvider: string;
    isFallbackMode: boolean;
    checkedAt: string;
  }>;
  latestBids: Array<{
    id: string;
    bidNumber: string;
    quotedAmount: number;
    overallCompliance: number;
    status: string;
    riskLevel: string;
    submittedAt: string;
    vendor: { companyName: string; state: string };
    tender: { tenderNumber: string; title: string };
    documents?: Array<{ id: string }>;
  }>;
  aiStatus: {
    configuredProvider: string;
    isFallbackMode: boolean;
    notice: string;
  };
}

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedState, setSelectedState] = useState<string | null>(null);
  const [tendersList, setTendersList] = useState<Array<{ id: string; tenderNumber: string; title: string; submissionDeadline: string; status: string; _count: { bids: number } }>>([]);

  const loadDashboard = async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    try {
      const [analyticsResp, tendersResp] = await Promise.all([
        apiFetch<DashboardData>('/api/dashboard/analytics'),
        apiFetch<{ tenders: typeof tendersList }>('/api/tenders'),
      ]);
      setData(analyticsResp);
      setTendersList(tendersResp.tenders);
    } catch (err) {
      showToast('error', 'Dashboard error', err instanceof Error ? err.message : 'Unable to load analytics');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading || !data) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonCard key={i} className="h-28" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <SkeletonCard className="lg:col-span-8 h-96" />
          <SkeletonCard className="lg:col-span-4 h-96" />
        </div>
      </div>
    );
  }

  const { kpis } = data;
  const firstName = user?.fullName?.split(' ')[0] || 'Officer';
  const uploadedDocsCount = data.latestBids.reduce((sum, b) => sum + (b.documents?.length || 1), 0);

  const calendarDays = [
    30, 1, 2, 3, 4, 5, 6,
    7, 8, 9, 10, 11, 12, 13,
    14, 15, 16, 17, 18, 19, 20,
    21, 22, 23, 24, 25, 26, 27,
    28, 29, 30, 31, 1, 2, 3,
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#202124] tracking-tight">
            Welcome back, {firstName} 👋
          </h1>
          <p className="text-xs sm:text-sm text-[#777777] mt-0.5">
            AI-powered GeM tender verification, compliance progress, and upcoming procurement deadlines.
          </p>
        </div>

        <button
          onClick={() => loadDashboard(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#F4F6F5] hover:bg-[#D5EAE5] text-xs font-semibold text-[#202124] transition self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh Data
        </button>
      </div>

      {/* Main EdTech SaaS 2-Column Layout matching Reference Image */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 Columns: Activities Today, Compliance Progress KPIs, AI Verification Summary */}
        <div className="lg:col-span-8 space-y-6">
          {/* Your activities today (Mint + Pastel Pink Feature Cards) */}
          <div>
            <h2 className="font-display text-lg font-bold mb-3">
              Your procurement activities today{' '}
              <span className="text-[#777777] font-medium">({data.latestBids.length})</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div
                onClick={() => navigate('/ai-verification')}
                className="pastel-mint rounded-[26px] p-5 cursor-pointer hover:-translate-y-0.5 transition-all flex flex-col justify-between min-h-[146px]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex -space-x-2">
                    {['BT', 'KD', 'IM'].map((init) => (
                      <span
                        key={init}
                        className="w-8 h-8 rounded-full bg-white border-2 border-[#D5EAE5] text-[10px] font-bold flex items-center justify-center text-[#202124]"
                      >
                        {init}
                      </span>
                    ))}
                    <span className="w-8 h-8 rounded-full bg-[#202124] text-white text-[10px] font-bold flex items-center justify-center">
                      +{kpis.registeredVendors}
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#FFE8A8] text-[#202124] text-[11px] font-bold">
                    ★ {kpis.avgTechnicalScore}% Tech
                  </span>
                </div>

                <div className="flex items-end justify-between mt-4">
                  <div>
                    <p className="text-[11px] text-[#202124]/70 font-medium">AI Document & OCR Audit</p>
                    <p className="font-display text-lg font-bold">AI Verification Workspace</p>
                  </div>
                  <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-[#202124]">
                    <ArrowUpRight className="w-4 h-4" />
                  </span>
                </div>
              </div>

              <div
                onClick={() => navigate('/financial-evaluation')}
                className="pastel-pink rounded-[26px] p-5 cursor-pointer hover:-translate-y-0.5 transition-all flex flex-col justify-between min-h-[146px]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex -space-x-2">
                    {['SG', 'CN', 'VD'].map((init) => (
                      <span
                        key={init}
                        className="w-8 h-8 rounded-full bg-white border-2 border-[#F8D8E8] text-[10px] font-bold flex items-center justify-center text-[#202124]"
                      >
                        {init}
                      </span>
                    ))}
                    <span className="w-8 h-8 rounded-full bg-[#202124] text-white text-[10px] font-bold flex items-center justify-center">
                      +{kpis.totalBidsReceived}
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#FFE8A8] text-[#202124] text-[11px] font-bold">
                    ★ {kpis.avgFinancialScore}% Fin
                  </span>
                </div>

                <div className="flex items-end justify-between mt-4">
                  <div>
                    <p className="text-[11px] text-[#202124]/70 font-medium">L1 Comparison & Turnover</p>
                    <p className="font-display text-lg font-bold">Financial Evaluation</p>
                  </div>
                  <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-[#202124]">
                    <ArrowUpRight className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Pastel KPI Cards: Total Tenders, Uploaded Documents, Verified Bids, Pending Reviews */}
          <div>
            <h2 className="font-display text-lg font-bold mb-3">Compliance & Procurement Progress</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <PastelStatCard
                label="Total Tenders"
                value={kpis.totalTenders}
                tone="mint"
                onClick={() => navigate('/tenders')}
              />
              <PastelStatCard
                label="Uploaded Documents"
                value={uploadedDocsCount}
                tone="yellow"
                onClick={() => navigate('/bids')}
              />
              <PastelStatCard
                label="Verified Bids"
                value={kpis.verifiedBids}
                tone="lavender"
                onClick={() => navigate('/technical-evaluation')}
              />
              <PastelStatCard
                label="Pending Reviews"
                value={kpis.pendingVerification}
                tone="pink"
                onClick={() => navigate('/ai-verification')}
              />
            </div>
          </div>

          {/* AI Verification Summary & Recent Tender Activities (Wide Yellow & Pink Progress Cards) */}
          <div className="space-y-3.5">
            <div
              onClick={() => navigate('/ai-verification')}
              className="pastel-yellow rounded-[26px] p-5 cursor-pointer hover:-translate-y-0.5 transition-all"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-full bg-white/80 flex items-center justify-center">
                    <Sparkles className="w-3.5 h-3.5 text-[#202124]" />
                  </span>
                  <span className="text-xs font-semibold">AI Verification Summary · {data.aiStatus.configuredProvider}</span>
                </div>
                <span className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-[#202124]">
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </div>
              <p className="text-xs text-[#202124]/75 mt-2">
                {kpis.verifiedBids} of {kpis.totalBidsReceived} bids verified · Portfolio Compliance Score: {kpis.avgCompliance}%
              </p>
              <h3 className="font-display text-lg font-bold mt-0.5">
                Automated OCR, GST/PAN Matching & Compliance Score Overview
              </h3>
              <div className="w-full h-1.5 rounded-full bg-[#202124]/15 mt-3 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#202124]"
                  style={{ width: `${Math.min(100, kpis.avgCompliance)}%` }}
                />
              </div>
            </div>

            <div
              onClick={() => navigate('/tenders')}
              className="pastel-pink rounded-[26px] p-5 cursor-pointer hover:-translate-y-0.5 transition-all"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-full bg-white/80 flex items-center justify-center">
                    <FileText className="w-3.5 h-3.5 text-[#202124]" />
                  </span>
                  <span className="text-xs font-semibold">Active Tender Portfolio · ₹{kpis.totalEstimatedValueCr} Cr</span>
                </div>
                <span className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-[#202124]">
                  <ArrowUpRight className="w-4 h-4" />
                </span>
              </div>
              <p className="text-xs text-[#202124]/75 mt-2">
                {tendersList.filter((t) => t.status === 'PUBLISHED').length} Published · {tendersList.filter((t) => t.status === 'UNDER_EVALUATION').length} Under Evaluation
              </p>
              <h3 className="font-display text-lg font-bold mt-0.5">
                Recent Tender Activities & Multi-State GeM Coverage
              </h3>
              <div className="w-full h-1.5 rounded-full bg-[#202124]/15 mt-3 overflow-hidden">
                <div className="h-full rounded-full bg-[#202124]" style={{ width: '74%' }} />
              </div>
            </div>
          </div>

          {/* Compliance Score Overview Chart + India Coverage Map */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="saas-card p-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="font-display text-base font-bold">Compliance Score Trend</h3>
                  <p className="text-xs text-[#777777]">Monthly compliance % across GeM tenders</p>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#B9E5CC] text-[#202124] text-xs font-bold">
                  {kpis.avgCompliance}% Avg
                </span>
              </div>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.monthlyTrend}>
                    <defs>
                      <linearGradient id="pastelMintGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#86C5B8" stopOpacity={0.45} />
                        <stop offset="100%" stopColor="#D5EAE5" stopOpacity={0.05} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#F1F3F2" vertical={false} />
                    <XAxis dataKey="month" stroke="#777777" fontSize={11} axisLine={false} tickLine={false} />
                    <YAxis stroke="#777777" fontSize={11} axisLine={false} tickLine={false} domain={[50, 100]} />
                    <Tooltip contentStyle={{ background: '#FFFFFF', border: '1px solid #E8ECEA', borderRadius: 14, fontSize: 12 }} />
                    <Area type="monotone" dataKey="complianceRate" name="Compliance %" stroke="#202124" strokeWidth={2.2} fill="url(#pastelMintGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="saas-card p-5">
              <div className="flex items-center justify-between mb-1">
                <div>
                  <h3 className="font-display text-base font-bold">India Procurement Map</h3>
                  <p className="text-xs text-[#777777]">State distribution of active tenders</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#DCCFEB] text-[#202124] text-[11px] font-semibold">
                  {data.stateDistribution.length} States
                </span>
              </div>
              <IndiaMap
                stateData={data.stateDistribution}
                selectedState={selectedState}
                onSelectState={setSelectedState}
              />
            </div>
          </div>
        </div>

        {/* Right 4 Columns: Upcoming Deadlines Calendar + Recent Tender Activities (EdTech Reference Right Rail) */}
        <div className="lg:col-span-4 space-y-5">
          <div className="saas-card p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold">Upcoming deadlines</h2>
              <CalendarIcon className="w-4 h-4 text-[#777777]" />
            </div>

            <div className="rounded-3xl bg-[#F4F6F5]/70 p-4 mb-4">
              <div className="flex items-center justify-between mb-3">
                <span className="font-display text-sm font-bold">December 2026</span>
                <div className="flex items-center gap-1.5">
                  <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-[#202124] shadow-2xs">
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </span>
                  <span className="w-7 h-7 rounded-full bg-white flex items-center justify-center text-[#202124] shadow-2xs">
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[#777777] mb-2">
                {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold">
                {calendarDays.map((day, idx) => {
                  const isFocus = (day === 16 || day === 17) && idx > 5;
                  const isMarked = [9, 12, 21, 28, 29, 30, 31].includes(day) && idx > 5;
                  return (
                    <span
                      key={idx}
                      className={`w-8 h-8 mx-auto rounded-full flex items-center justify-center transition ${
                        isFocus
                          ? 'bg-[#202124] text-white font-bold'
                          : isMarked
                            ? 'bg-[#D5EAE5] text-[#202124] font-bold'
                            : idx === 0 || idx > 31
                              ? 'text-gray-300'
                              : 'text-[#202124]'
                      }`}
                    >
                      {day}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Mint Deadline Pill Cards matching Lesson Schedule items */}
            <div className="space-y-2.5">
              {tendersList.slice(0, 4).map((t, i) => (
                <button
                  key={t.id}
                  onClick={() => navigate(`/tenders/${t.id}`)}
                  className={`w-full text-left p-3.5 rounded-2xl flex items-center gap-3 transition hover:opacity-90 ${
                    i % 2 === 0 ? 'pastel-mint' : 'pastel-lavender'
                  }`}
                >
                  <span className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 text-[#202124]">
                    <FileText className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold truncate">{t.title}</p>
                    <p className="text-[11px] text-[#202124]/70 mt-0.5">
                      {t.tenderNumber} · Due {new Date(t.submissionDeadline).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Recent Tender & Bid Activities Feed */}
          <div className="saas-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-bold">Recent Tender Activities</h2>
              <button onClick={() => navigate('/bids')} className="text-xs font-semibold text-[#202124] hover:underline">
                View all
              </button>
            </div>
            <div className="space-y-2.5">
              {data.latestBids.slice(0, 4).map((b) => (
                <div
                  key={b.id}
                  onClick={() => navigate(`/ai-verification?bidId=${b.id}`)}
                  className="p-3 rounded-2xl bg-[#F4F6F5] hover:bg-[#D5EAE5]/50 cursor-pointer transition flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{b.vendor.companyName}</p>
                    <p className="text-[11px] text-[#777777] truncate">
                      {b.bidNumber} · {formatCrores(b.quotedAmount)}
                    </p>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
