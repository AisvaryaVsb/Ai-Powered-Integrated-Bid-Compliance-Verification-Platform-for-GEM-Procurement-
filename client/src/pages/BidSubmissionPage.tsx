import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { UploadCloud, Send, FileCheck, Sparkles } from 'lucide-react';
import { apiFetch, formatCrores } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface TenderOpt {
  id: string;
  tenderNumber: string;
  title: string;
  estimatedValue: number;
  status: string;
}

interface VendorOpt {
  id: string;
  companyName: string;
}

export function BidSubmissionPage() {
  const { user, hasRole } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [tenders, setTenders] = useState<TenderOpt[]>([]);
  const [vendors, setVendors] = useState<VendorOpt[]>([]);
  const [tenderId, setTenderId] = useState(searchParams.get('tenderId') || '');
  const [vendorId, setVendorId] = useState(user?.vendor?.id || '');
  const [quotedAmount, setQuotedAmount] = useState(41500000);
  const [deliveryDays, setDeliveryDays] = useState(40);
  const [technicalSummary, setTechnicalSummary] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [docType, setDocType] = useState('GST_CERTIFICATE');
  const [section, setSection] = useState('TECHNICAL');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<{ tenders: TenderOpt[] }>('/api/tenders').then((res) => {
      setTenders(res.tenders);
      if (!tenderId && res.tenders[0]) setTenderId(res.tenders[0].id);
    });
    if (!hasRole('VENDOR')) {
      apiFetch<{ vendors: VendorOpt[] }>('/api/vendors').then((res) => {
        setVendors(res.vendors);
        if (!vendorId && res.vendors[0]) setVendorId(res.vendors[0].id);
      });
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent, runAiImmediately = false) => {
    e.preventDefault();
    if (!tenderId || !vendorId) {
      showToast('warning', 'Missing Selection', 'Please choose a tender and vendor.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await apiFetch<{ bid: { id: string; bidNumber: string } }>('/api/bids', {
        method: 'POST',
        body: JSON.stringify({
          tenderId,
          vendorId,
          quotedAmount: Number(quotedAmount),
          deliveryTimelineDays: Number(deliveryDays),
          technicalSummary: technicalSummary || 'Complete GeM technical & financial compliance submission',
        }),
      });

      if (selectedFiles.length > 0) {
        const form = new FormData();
        selectedFiles.forEach((f) => form.append('files', f));
        form.append('section', section);
        form.append('documentType', docType);
        await apiFetch(`/api/bids/${created.bid.id}/documents`, {
          method: 'POST',
          body: form,
        });
      }

      if (runAiImmediately) {
        await apiFetch(`/api/verification/bids/${created.bid.id}/run`, { method: 'POST' });
        showToast('success', 'Bid Submitted & Verified', `${created.bid.bidNumber} processed by AI Compliance Engine.`);
        navigate(`/ai-verification?bidId=${created.bid.id}`);
      } else {
        showToast('success', 'Bid Submitted', `Bid ${created.bid.bidNumber} created successfully.`);
        navigate(`/documents/upload?bidId=${created.bid.id}`);
      }
    } catch (err) {
      showToast('error', 'Submission failed', err instanceof Error ? err.message : '');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <form onSubmit={(e) => handleSubmit(e, false)} className="quantix-glass-card rounded-3xl p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Select Active Tender *</label>
            <select
              value={tenderId}
              onChange={(e) => setTenderId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-medium"
            >
              {tenders.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tenderNumber} — {t.title.slice(0, 48)} ({formatCrores(t.estimatedValue)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Bidding Vendor Entity *</label>
            {user?.role === 'VENDOR' ? (
              <input
                disabled
                value={user.vendor?.companyName || ''}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-100 text-xs font-semibold"
              />
            ) : (
              <select
                value={vendorId}
                onChange={(e) => setVendorId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-medium"
              >
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>{v.companyName}</option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Quoted Bid Amount (INR) *</label>
            <input
              type="number"
              value={quotedAmount}
              onChange={(e) => setQuotedAmount(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Delivery Timeline (Days) *</label>
            <input
              type="number"
              value={deliveryDays}
              onChange={(e) => setDeliveryDays(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm"
              required
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">Technical Proposal Executive Summary *</label>
          <textarea
            rows={3}
            value={technicalSummary}
            onChange={(e) => setTechnicalSummary(e.target.value)}
            placeholder="Summarize hardware/service compliance, OEM authorizations, SLA commitments, and Make-in-India local content..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-xs"
            required
          />
        </div>

        {/* Drag & Drop Quick Attach */}
        <div className="p-4 rounded-2xl border-2 border-dashed border-gray-300 bg-gray-50/70">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <UploadCloud className="w-4 h-4 text-[#477BFF]" /> Attach Initial Bid Documents (PDF, DOCX, PNG, JPG)
            </span>
            <div className="flex items-center gap-2">
              <select value={section} onChange={(e) => setSection(e.target.value)} className="px-2.5 py-1 rounded-lg border border-gray-200 text-[11px] bg-white">
                <option value="ELIGIBILITY">Eligibility Packet</option>
                <option value="TECHNICAL">Technical Packet</option>
                <option value="FINANCIAL">Financial BoQ</option>
              </select>
              <select value={docType} onChange={(e) => setDocType(e.target.value)} className="px-2.5 py-1 rounded-lg border border-gray-200 text-[11px] bg-white">
                <option value="GST_CERTIFICATE">GST Certificate</option>
                <option value="ISO_CERTIFICATE">ISO Certificate</option>
                <option value="TURNOVER_CERTIFICATE">Turnover Cert</option>
                <option value="TECHNICAL_PROPOSAL">Technical Proposal</option>
                <option value="FINANCIAL_BOQ">Financial BoQ</option>
              </select>
            </div>
          </div>

          <label className="block text-center py-4 cursor-pointer">
            <p className="text-xs text-gray-500">Click to select files (max 20MB per file)</p>
            <input
              type="file"
              multiple
              accept=".pdf,.docx,.doc,.png,.jpg,.jpeg,.txt"
              onChange={(e) => setSelectedFiles(Array.from(e.target.files || []))}
              className="hidden"
            />
          </label>
          {selectedFiles.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {selectedFiles.map((f) => (
                <span key={f.name} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#477BFF]/15 text-[#477BFF] text-[11px] font-semibold">
                  <FileCheck className="w-3.5 h-3.5" /> {f.name}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F3F5F3] border border-[#E5E7EB] text-[#202124] text-xs font-semibold hover:bg-[#D5EAE5] transition"
          >
            <Send className="w-3.5 h-3.5" /> Submit Bid & Open Vault
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={(e) => handleSubmit(e, true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#D5EAE5] text-[#202124] text-xs font-bold hover:bg-[#c5e2db] transition"
          >
            <Sparkles className="w-3.5 h-3.5" /> Submit & Run AI Verification Now
          </button>
        </div>
      </form>
    </div>
  );
}
