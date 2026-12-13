import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { UploadCloud, FileText, Eye, Sparkles, X } from 'lucide-react';
import { apiFetch, fetchBlobUrlWithAuth } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { StatusBadge } from '../components/ui';

interface BidDoc {
  id: string;
  section: string;
  documentType: string;
  classifiedType: string | null;
  originalName: string;
  mimeType: string;
  fileSize: number;
  verificationStatus: string;
  uploadedAt: string;
}

interface BidSummary {
  id: string;
  bidNumber: string;
  vendor: { companyName: string };
  tender: { tenderNumber: string; title: string };
  documents: BidDoc[];
}

export function DocumentUploadPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [bids, setBids] = useState<BidSummary[]>([]);
  const [selectedBidId, setSelectedBidId] = useState(searchParams.get('bidId') || '');
  const [section, setSection] = useState('TECHNICAL');
  const [documentType, setDocumentType] = useState('TECHNICAL_PROPOSAL');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState('');

  const loadBids = async () => {
    try {
      const resp = await apiFetch<{ bids: BidSummary[] }>('/api/bids');
      setBids(resp.bids);
      if (!selectedBidId && resp.bids[0]) setSelectedBidId(resp.bids[0].id);
    } catch (err) {
      showToast('error', 'Error', err instanceof Error ? err.message : '');
    }
  };

  useEffect(() => {
    loadBids();
  }, []);

  const uploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!selectedBidId || files.length === 0) return;

    for (const f of files) {
      if (f.size > 20 * 1024 * 1024) {
        showToast('error', 'File too large', `${f.name} exceeds 20MB limit.`);
        return;
      }
    }

    setUploading(true);
    try {
      const form = new FormData();
      files.forEach((f) => form.append('files', f));
      form.append('section', section);
      form.append('documentType', documentType);
      await apiFetch(`/api/bids/${selectedBidId}/documents`, { method: 'POST', body: form });
      showToast('success', 'Uploaded', `${files.length} document(s) validated and vaulted.`);
      loadBids();
    } catch (err) {
      showToast('error', 'Upload rejected', err instanceof Error ? err.message : '');
    } finally {
      setUploading(false);
    }
  };

  const openPreview = async (doc: BidDoc) => {
    try {
      const url = await fetchBlobUrlWithAuth(`/api/bids/${selectedBidId}/documents/${doc.id}/preview`);
      setPreviewUrl(url);
      setPreviewName(doc.originalName);
    } catch (err) {
      showToast('error', 'Preview failed', err instanceof Error ? err.message : '');
    }
  };

  const currentBid = bids.find((b) => b.id === selectedBidId);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-gray-500">
          Organise Technical, Financial & Eligibility packets with format validation and live PDF preview
        </p>
        {selectedBidId && (
          <button
            onClick={() => navigate(`/ai-verification?bidId=${selectedBidId}`)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#477BFF] text-white text-xs font-semibold ai-glow"
          >
            <Sparkles className="w-4 h-4" /> Verify Uploaded Docs with AI
          </button>
        )}
      </div>

      <div className="quantix-glass-card rounded-3xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-semibold mb-1">Target Bid</label>
          <select value={selectedBidId} onChange={(e) => setSelectedBidId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs font-semibold">
            {bids.map((b) => (
              <option key={b.id} value={b.id}>{b.bidNumber} — {b.vendor.companyName}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Document Packet Section</label>
          <select value={section} onChange={(e) => setSection(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs font-semibold">
            <option value="ELIGIBILITY">Eligibility & Statutory</option>
            <option value="TECHNICAL">Technical Proposal</option>
            <option value="FINANCIAL">Financial / BoQ</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Document Classification</label>
          <select value={documentType} onChange={(e) => setDocumentType(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs font-semibold">
            <option value="GST_CERTIFICATE">GST Certificate</option>
            <option value="PAN_CARD">PAN Card</option>
            <option value="ISO_CERTIFICATE">ISO Certificate</option>
            <option value="TURNOVER_CERTIFICATE">Turnover Certificate</option>
            <option value="EXPERIENCE_CERTIFICATE">Experience Certificate</option>
            <option value="TECHNICAL_PROPOSAL">Technical Proposal</option>
            <option value="FINANCIAL_BOQ">Financial BoQ</option>
            <option value="EMD_RECEIPT">EMD / Bid Security Receipt</option>
          </select>
        </div>
      </div>

      {/* Drag & Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files) uploadFiles(e.dataTransfer.files);
        }}
        className={`rounded-3xl border-2 border-dashed p-10 text-center transition ${
          dragging ? 'border-[#477BFF] bg-[#477BFF]/10' : 'border-gray-300 quantix-glass-card'
        }`}
      >
        <UploadCloud className="w-10 h-10 text-[#477BFF] mx-auto mb-3" />
        <p className="font-display font-bold text-base">
          {uploading ? 'Uploading & Computing SHA-256 Checksum...' : 'Drag & drop PDF, DOCX, PNG, or JPG bid files here'}
        </p>
        <p className="text-xs text-gray-500 mt-1">Allowed formats: PDF, DOCX, PNG, JPG, TXT (up to 20MB per file)</p>
        <label className="inline-block mt-4 px-5 py-2.5 rounded-full bg-[#D5EAE5] text-[#202124] text-xs font-bold cursor-pointer hover:bg-[#c5e2db] transition">
          Browse Local Files
          <input
            type="file"
            multiple
            accept=".pdf,.docx,.doc,.png,.jpg,.jpeg,.txt,.csv"
            onChange={(e) => e.target.files && uploadFiles(e.target.files)}
            className="hidden"
          />
        </label>
      </div>

      {/* Upload History */}
      <div className="quantix-glass-card rounded-3xl p-5">
        <h2 className="font-display font-bold text-base mb-4">
          Upload History ({currentBid?.documents.length ?? 0} files)
        </h2>
        <div className="space-y-2.5">
          {currentBid?.documents.map((doc) => (
            <div key={doc.id} className="p-3.5 rounded-2xl bg-gray-50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-[#477BFF]/15 text-[#477BFF]">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{doc.originalName}</p>
                  <p className="text-[11px] text-gray-500">
                    {doc.section} · {doc.classifiedType || doc.documentType} · {(doc.fileSize / 1024).toFixed(1)} KB
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <StatusBadge status={doc.verificationStatus} />
                <button
                  onClick={() => openPreview(doc)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-semibold hover:border-[#477BFF]"
                >
                  <Eye className="w-3.5 h-3.5" /> Preview
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {previewUrl && (
        <div className="fixed inset-0 z-50 bg-[#202124]/25 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 shadow-2xl rounded-3xl max-w-4xl w-full h-[85vh] p-4 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-slate-900 truncate">{previewName}</span>
              <button
                onClick={() => {
                  URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                }}
                className="p-1.5 rounded-lg bg-slate-100 text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <iframe src={previewUrl} title={previewName} className="flex-1 w-full rounded-xl bg-white border border-slate-200" />
          </div>
        </div>
      )}
    </div>
  );
}
