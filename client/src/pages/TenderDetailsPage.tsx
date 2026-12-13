import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, FileText, MapPin, UploadCloud } from 'lucide-react';
import { apiFetch, formatCrores, formatINR } from '../lib/api';
import { SkeletonCard, StatusBadge } from '../components/ui';
import { useToast } from '../context/ToastContext';

interface TenderDetail {
  id: string;
  tenderNumber: string;
  gemReferenceNumber?: string;
  title: string;
  department: string;
  ministry?: string;
  category: string;
  state: string;
  location?: string;
  description: string;
  estimatedValue: number;
  emdAmount: number;
  minTurnoverCr: number;
  minExperienceYears: number;
  technicalWeight: number;
  financialWeight: number;
  submissionDeadline: string;
  status: string;
  requirements: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
    category: string;
    isMandatory: boolean;
    requiredDocType: string | null;
    weight: number;
  }>;
  bids: Array<{
    id: string;
    bidNumber: string;
    quotedAmount: number;
    overallCompliance: number;
    riskLevel: string;
    status: string;
    vendor: { companyName: string; state: string };
  }>;
}

export function TenderDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [tender, setTender] = useState<TenderDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ tender: TenderDetail }>(`/api/tenders/${id}`)
      .then((res) => setTender(res.tender))
      .catch((err) => showToast('error', 'Error', err.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading || !tender) return <SkeletonCard className="h-96" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button onClick={() => navigate('/tenders')} className="inline-flex items-center gap-2 text-xs font-semibold text-gray-500 hover:text-[#F0445E]">
          <ArrowLeft className="w-4 h-4" /> Back to Tenders
        </button>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate(`/bids/submit?tenderId=${tender.id}`)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F0445E] text-white text-xs font-semibold coral-glow"
          >
            <UploadCloud className="w-4 h-4" /> Submit Bid for this Tender
          </button>
        </div>
      </div>

      {/* Hero Summary Card */}
      <div className="quantix-dark-card rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-800">
            {tender.tenderNumber}
          </span>
          <StatusBadge status={tender.status} />
        </div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">{tender.title}</h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">{tender.description}</p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-5 border-t border-slate-200">
          <div>
            <p className="text-[11px] text-slate-500">Estimated Value</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums">{formatCrores(tender.estimatedValue)}</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Min Turnover / Exp</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums">₹{tender.minTurnoverCr} Cr · {tender.minExperienceYears} yrs</p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Location</p>
            <p className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1 mt-1">
              <MapPin className="w-3.5 h-3.5 text-[#F0445E]" /> {tender.state}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">Submission Deadline</p>
            <p className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1 mt-1">
              <Calendar className="w-3.5 h-3.5 text-[#477BFF]" /> {new Date(tender.submissionDeadline).toLocaleDateString('en-IN')}
            </p>
          </div>
        </div>
      </div>

      {/* Requirements & Bids */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 quantix-glass-card rounded-3xl p-5">
          <h2 className="font-display font-bold text-base mb-4 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#477BFF]" />
            Eligibility, Technical & Financial Criteria ({tender.requirements.length})
          </h2>
          <div className="space-y-3">
            {tender.requirements.map((req) => (
              <div key={req.id} className="p-3.5 rounded-2xl bg-gray-50 border border-black/5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#477BFF]">{req.code} · {req.category.replace(/_/g, ' ')}</span>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F3F5F3] text-[#202124]">
                    Weight: {req.weight}%
                  </span>
                </div>
                <p className="text-sm font-bold mt-1">{req.title}</p>
                <p className="text-xs text-gray-500 mt-0.5">{req.description}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 quantix-glass-card rounded-3xl p-5">
          <h2 className="font-display font-bold text-base mb-4 flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#F0445E]" />
            Submitted Bids ({tender.bids.length})
          </h2>
          <div className="space-y-3">
            {tender.bids.length === 0 ? (
              <p className="text-xs text-gray-500 py-8 text-center">No bids submitted yet for this tender.</p>
            ) : (
              tender.bids.map((b) => (
                <div
                  key={b.id}
                  onClick={() => navigate('/ai-verification')}
                  className="p-3.5 rounded-2xl bg-gray-50 hover:bg-gray-100 cursor-pointer transition"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold">{b.vendor.companyName}</p>
                    <StatusBadge status={b.status} />
                  </div>
                  <div className="flex items-center justify-between mt-2 text-xs text-gray-500">
                    <span>{b.bidNumber} · {formatINR(b.quotedAmount)}</span>
                    <span className="font-bold text-[#477BFF]">{b.overallCompliance}% Compliance</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
