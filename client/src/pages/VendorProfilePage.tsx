import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, FileUp, Save } from 'lucide-react';
import { apiFetch, formatINR } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { SkeletonCard, StatusBadge } from '../components/ui';

interface VendorProfile {
  id: string;
  companyName: string;
  gemSellerId: string | null;
  gstNumber: string;
  panNumber: string;
  annualTurnoverCr: number;
  yearsOfExperience: number;
  address: string;
  city: string;
  state: string;
  pincode: string;
  contactPerson: string;
  contactEmail: string;
  contactPhone: string;
  verificationStatus: string;
  performanceScore: number;
  onTimeDeliveryRate: number;
  documents: Array<{
    id: string;
    documentType: string;
    title: string;
    originalName: string;
    verificationStatus: string;
    uploadedAt: string;
  }>;
  bids: Array<{
    id: string;
    bidNumber: string;
    quotedAmount: number;
    overallCompliance: number;
    status: string;
    tender: { tenderNumber: string; title: string };
  }>;
}

export function VendorProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [vendor, setVendor] = useState<VendorProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [turnover, setTurnover] = useState(0);
  const [experience, setExperience] = useState(0);
  const [docType, setDocType] = useState('GST_CERTIFICATE');

  const loadProfile = async () => {
    setLoading(true);
    try {
      const resp = await apiFetch<{ vendor: VendorProfile }>(`/api/vendors/${id}`);
      setVendor(resp.vendor);
      setTurnover(resp.vendor.annualTurnoverCr);
      setExperience(resp.vendor.yearsOfExperience);
    } catch (err) {
      showToast('error', 'Failed to load profile', err instanceof Error ? err.message : '');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, [id]);

  const handleSave = async () => {
    if (!vendor) return;
    try {
      await apiFetch(`/api/vendors/${vendor.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ annualTurnoverCr: Number(turnover), yearsOfExperience: Number(experience) }),
      });
      showToast('success', 'Profile Saved', 'Vendor financials and experience updated.');
      loadProfile();
    } catch (err) {
      showToast('error', 'Save failed', err instanceof Error ? err.message : '');
    }
  };

  const handleCertUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !vendor) return;
    const form = new FormData();
    form.append('file', file);
    form.append('documentType', docType);
    form.append('title', file.name);
    try {
      await apiFetch(`/api/vendors/${vendor.id}/documents`, { method: 'POST', body: form });
      showToast('success', 'Certificate Uploaded', `${file.name} stored in vendor vault.`);
      loadProfile();
    } catch (err) {
      showToast('error', 'Upload failed', err instanceof Error ? err.message : '');
    }
  };

  if (loading || !vendor) return <SkeletonCard className="h-96" />;

  return (
    <div className="space-y-6">
      <button onClick={() => navigate('/vendors')} className="inline-flex items-center gap-2 text-xs font-semibold text-gray-500 hover:text-[#F0445E]">
        <ArrowLeft className="w-4 h-4" /> Back to Vendor Registry
      </button>

      <div className="quantix-dark-card rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-[#F0445E] flex items-center justify-center shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-2xl font-extrabold text-slate-900">{vendor.companyName}</h1>
              <StatusBadge status={vendor.verificationStatus} />
            </div>
            <p className="text-xs text-slate-500 mt-1">
              GSTIN: <span className="font-mono text-slate-900 font-semibold">{vendor.gstNumber}</span> · PAN: <span className="font-mono text-slate-900 font-semibold">{vendor.panNumber}</span> · {vendor.city}, {vendor.state}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-5">
          <div className="text-right">
            <p className="text-[11px] text-slate-500">Performance Score</p>
            <p className="text-2xl font-display font-extrabold text-emerald-600 tabular-nums">{vendor.performanceScore}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-500">On-Time SLA</p>
            <p className="text-2xl font-display font-extrabold text-slate-900 tabular-nums">{vendor.onTimeDeliveryRate}%</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 quantix-glass-card rounded-3xl p-5 space-y-4">
          <h2 className="font-display font-bold text-base">Business & Financial Credentials</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Annual Turnover (Cr)</label>
              <input type="number" step="0.1" value={turnover} onChange={(e) => setTurnover(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Experience (Years)</label>
              <input type="number" value={experience} onChange={(e) => setExperience(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50" />
            </div>
          </div>
          <button onClick={handleSave} className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#D5EAE5] text-[#202124] text-xs font-bold hover:bg-[#c5e2db] transition">
            <Save className="w-3.5 h-3.5" /> Update Business Metrics
          </button>

          <div className="pt-4 border-t border-black/5">
            <h3 className="font-bold text-sm mb-2">Upload Statutory Certificate</h3>
            <div className="flex items-center gap-2">
              <select value={docType} onChange={(e) => setDocType(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs">
                <option value="GST_CERTIFICATE">GST Certificate</option>
                <option value="PAN_CARD">PAN Card</option>
                <option value="ISO_CERTIFICATE">ISO Certificate</option>
                <option value="TURNOVER_CERTIFICATE">CA Turnover Cert</option>
                <option value="MSME_CERTIFICATE">MSME Udyam</option>
              </select>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F0445E] text-white text-xs font-semibold cursor-pointer">
                <FileUp className="w-3.5 h-3.5" /> Choose File
                <input type="file" onChange={handleCertUpload} className="hidden" accept=".pdf,.docx,.png,.jpg,.jpeg" />
              </label>
            </div>
            <div className="mt-3 space-y-2">
              {vendor.documents.map((d) => (
                <div key={d.id} className="p-2.5 rounded-xl bg-gray-50 flex items-center justify-between text-xs">
                  <span className="truncate font-medium">{d.originalName}</span>
                  <StatusBadge status={d.verificationStatus} />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 quantix-glass-card rounded-3xl p-5">
          <h2 className="font-display font-bold text-base mb-4">Previous & Active Bids ({vendor.bids.length})</h2>
          <div className="space-y-3">
            {vendor.bids.length === 0 ? (
              <p className="text-xs text-gray-500 py-8 text-center">No bid history yet.</p>
            ) : (
              vendor.bids.map((b) => (
                <div key={b.id} className="p-3.5 rounded-2xl bg-gray-50 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold">{b.bidNumber} · {b.tender.tenderNumber}</p>
                    <p className="text-xs text-gray-500 truncate max-w-md">{b.tender.title}</p>
                    <p className="text-xs font-semibold mt-1">{formatINR(b.quotedAmount)} · {b.overallCompliance}% Compliance</p>
                  </div>
                  <StatusBadge status={b.status} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
