import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Sparkles, Play, AlertTriangle, CheckCircle2, FileSearch, ShieldAlert } from 'lucide-react';
import { apiFetch, fetchBlobUrlWithAuth } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { ComplianceRing, ModuleHeader, PastelStatCard, StatusBadge } from '../components/ui';
import { CompliancePage } from './CompliancePage';
import { RiskAnalysisPage } from './RiskAnalysisPage';

interface BidDocDetail {
  id: string;
  originalName: string;
  mimeType: string;
  section: string;
  documentType: string;
  classifiedType: string | null;
  verificationStatus: string;
  isExpired: boolean;
  expiryDate: string | null;
  extraction?: {
    extractionMethod: string;
    aiProvider: string;
    isFallbackMode: boolean;
    rawText: string;
    extractedGst: string | null;
    extractedPan: string | null;
    extractedCompanyName: string | null;
    extractedExpiryDate: string | null;
    confidenceScore: number;
    warningsJson: string[] | null;
  } | null;
}

interface BidDetail {
  id: string;
  bidNumber: string;
  overallCompliance: number;
  riskScore: number;
  riskLevel: string;
  status: string;
  vendor: { companyName: string; gstNumber: string; panNumber: string };
  tender: { tenderNumber: string; title: string };
  documents: BidDocDetail[];
}

export function AIVerificationPage() {
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const [subTab, setSubTab] = useState<'ocr' | 'compliance' | 'risk'>('ocr');
  const [bids, setBids] = useState<Array<{ id: string; bidNumber: string; vendor: { companyName: string }; tender: { tenderNumber: string } }>>([]);
  const [selectedBidId, setSelectedBidId] = useState(searchParams.get('bidId') || '');
  const [bidDetail, setBidDetail] = useState<BidDetail | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [docBlobUrl, setDocBlobUrl] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [aiBanner, setAiBanner] = useState<{ isFallbackMode: boolean; notice: string } | null>(null);

  const loadBids = async () => {
    const resp = await apiFetch<{ bids: typeof bids }>('/api/bids');
    setBids(resp.bids);
    if (!selectedBidId && resp.bids[0]) setSelectedBidId(resp.bids[0].id);
  };

  const loadBidDetail = async (id: string) => {
    if (!id) return;
    const resp = await apiFetch<{ bid: BidDetail }>(`/api/bids/${id}`);
    setBidDetail(resp.bid);
    if (resp.bid.documents[0]) setSelectedDocId(resp.bid.documents[0].id);
    else {
      setSelectedDocId(null);
      setDocBlobUrl(null);
    }
  };

  useEffect(() => {
    loadBids();
    apiFetch<{ isFallbackMode: boolean; notice: string }>('/api/verification/status').then(setAiBanner);
  }, []);

  useEffect(() => {
    if (selectedBidId) loadBidDetail(selectedBidId);
  }, [selectedBidId]);

  useEffect(() => {
    let active = true;
    if (selectedBidId && selectedDocId) {
      fetchBlobUrlWithAuth(`/api/bids/${selectedBidId}/documents/${selectedDocId}/preview`)
        .then((url) => {
          if (active) setDocBlobUrl(url);
        })
        .catch(() => {
          if (active) setDocBlobUrl(null);
        });
    }
    return () => {
      active = false;
    };
  }, [selectedBidId, selectedDocId]);

  const runVerification = async () => {
    if (!selectedBidId) return;
    setRunning(true);
    try {
      const resp = await apiFetch<{ aiMode: string; documentsProcessed: number }>(
        `/api/verification/bids/${selectedBidId}/run`,
        { method: 'POST' }
      );
      showToast('success', 'AI Verification Complete', `Processed ${resp.documentsProcessed} document(s) via ${resp.aiMode}.`);
      await loadBidDetail(selectedBidId);
    } catch (err) {
      showToast('error', 'Verification Failed', err instanceof Error ? err.message : '');
    } finally {
      setRunning(false);
    }
  };

  const selectedDoc = bidDetail?.documents.find((d) => d.id === selectedDocId);

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="AI Compliance Verification"
        description="PDF/OCR extraction, GST/PAN verification, automated requirement matching, and AI risk analysis."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 rounded-full bg-[#F4F6F5] border border-[#E8ECEA]">
              {[
                { id: 'ocr' as const, label: 'OCR & Extraction' },
                { id: 'compliance' as const, label: 'Compliance Matrix' },
                { id: 'risk' as const, label: 'Risk & Fraud' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSubTab(t.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                    subTab === t.id ? 'bg-[#202124] text-white' : 'text-[#777777] hover:text-[#202124]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {subTab === 'ocr' && (
              <>
                <select
                  value={selectedBidId}
                  onChange={(e) => setSelectedBidId(e.target.value)}
                  className="px-3.5 py-2 rounded-full bg-[#F4F6F5] border border-[#E8ECEA] text-xs font-semibold outline-none"
                >
                  {bids.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bidNumber} — {b.vendor.companyName}
                    </option>
                  ))}
                </select>
                <button
                  onClick={runVerification}
                  disabled={running || !selectedBidId}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#202124] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-60 transition"
                >
                  {running ? <Sparkles className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  {running ? 'Verifying...' : 'Run AI Verification'}
                </button>
              </>
            )}
          </div>
        }
      />

      {aiBanner && (
        <div className={`rounded-2xl px-4 py-3 text-xs flex items-center gap-2.5 ${aiBanner.isFallbackMode ? 'bg-[#FFE3A3]/70' : 'bg-[#D5EAE5]'}`}>
          <Sparkles className="w-4 h-4 shrink-0 text-[#202124]" />
          <span>{aiBanner.notice}</span>
        </div>
      )}

      {subTab === 'compliance' ? (
        <CompliancePage />
      ) : subTab === 'risk' ? (
        <RiskAnalysisPage />
      ) : (
        bidDetail && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <PastelStatCard label="Compliance Score" value={bidDetail.overallCompliance} suffix="%" tone="mint" />
              <PastelStatCard label="Uploaded Documents" value={bidDetail.documents.length} tone="yellow" />
              <PastelStatCard label="Expired Certs" value={bidDetail.documents.filter((d) => d.isExpired).length} tone="pink" />
              <PastelStatCard label="Risk Score" value={bidDetail.riskScore} suffix="/100" tone="lavender" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 space-y-4">
                <div className="saas-card p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#777777]">{bidDetail.vendor.companyName}</p>
                    <p className="font-display text-lg font-bold">{bidDetail.bidNumber}</p>
                    <p className="text-[11px] text-[#777777] mt-0.5">
                      Profile GST: {bidDetail.vendor.gstNumber} · PAN: {bidDetail.vendor.panNumber}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <ComplianceRing percentage={bidDetail.overallCompliance} size={68} strokeWidth={6} label="Match" />
                    <StatusBadge status={bidDetail.status} />
                  </div>
                </div>

                <div className="saas-card p-5 space-y-2.5">
                  <h2 className="font-display font-bold text-sm">Bid Documents ({bidDetail.documents.length})</h2>
                  {bidDetail.documents.length === 0 ? (
                    <p className="text-xs text-[#777777] py-4 text-center">No documents attached yet.</p>
                  ) : (
                    bidDetail.documents.map((doc) => (
                      <button
                        key={doc.id}
                        onClick={() => setSelectedDocId(doc.id)}
                        className={`w-full text-left p-3.5 rounded-2xl transition flex items-center justify-between gap-2 ${
                          selectedDocId === doc.id ? 'pastel-mint' : 'bg-[#F4F6F5] hover:bg-[#D5EAE5]/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{doc.originalName}</p>
                          <p className="text-[11px] text-[#777777]">Classified: {doc.classifiedType || doc.documentType}</p>
                        </div>
                        <StatusBadge status={doc.verificationStatus} />
                      </button>
                    ))
                  )}
                </div>

                {selectedDoc?.extraction && (
                  <div className="saas-card p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display font-bold text-sm flex items-center gap-2">
                        <FileSearch className="w-4 h-4" /> Extracted Metadata
                      </h3>
                      <span className="px-3 py-1 rounded-full bg-[#DCCFEB] text-[11px] font-semibold">
                        {selectedDoc.extraction.extractionMethod} · {selectedDoc.extraction.aiProvider}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-2xl bg-[#F4F6F5]">
                        <span className="text-[10px] text-[#777777] uppercase">Extracted GSTIN</span>
                        <p className="font-mono font-bold mt-0.5 flex items-center gap-1">
                          {selectedDoc.extraction.extractedGst || 'Not detected'}
                          {selectedDoc.extraction.extractedGst &&
                            (selectedDoc.extraction.extractedGst === bidDetail.vendor.gstNumber ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#202124]" />
                            ) : (
                              <ShieldAlert className="w-3.5 h-3.5 text-[#D95367]" />
                            ))}
                        </p>
                      </div>
                      <div className="p-3 rounded-2xl bg-[#F4F6F5]">
                        <span className="text-[10px] text-[#777777] uppercase">Extracted PAN</span>
                        <p className="font-mono font-bold mt-0.5">{selectedDoc.extraction.extractedPan || 'Not detected'}</p>
                      </div>
                      <div className="p-3 rounded-2xl bg-[#F4F6F5]">
                        <span className="text-[10px] text-[#777777] uppercase">Entity Name</span>
                        <p className="font-semibold mt-0.5 truncate">{selectedDoc.extraction.extractedCompanyName || 'Not detected'}</p>
                      </div>
                      <div className="p-3 rounded-2xl bg-[#F4F6F5]">
                        <span className="text-[10px] text-[#777777] uppercase">Expiry / Confidence</span>
                        <p className="font-semibold mt-0.5">
                          {selectedDoc.extraction.extractedExpiryDate
                            ? new Date(selectedDoc.extraction.extractedExpiryDate).toLocaleDateString('en-IN')
                            : 'N/A'}{' '}
                          ({Math.round(selectedDoc.extraction.confidenceScore * 100)}%)
                        </p>
                      </div>
                    </div>

                    {selectedDoc.extraction.warningsJson && selectedDoc.extraction.warningsJson.length > 0 && (
                      <div className="p-3 rounded-2xl bg-[#F5C3C8] space-y-1">
                        {selectedDoc.extraction.warningsJson.map((w, i) => (
                          <p key={i} className="text-xs text-[#202124] flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {w}
                          </p>
                        ))}
                      </div>
                    )}

                    <div>
                      <span className="text-[11px] font-semibold text-[#777777]">Extracted Text Snippet</span>
                      <pre className="mt-1 p-3 rounded-2xl bg-[#F4F6F5] text-[#202124] text-[11px] max-h-44 overflow-y-auto whitespace-pre-wrap font-mono">
                        {selectedDoc.extraction.rawText || 'No text extracted.'}
                      </pre>
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 saas-card p-5 flex flex-col min-h-[580px]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold truncate">
                    Original Document: {selectedDoc?.originalName || 'Select a document'}
                  </span>
                  {selectedDoc?.isExpired && <StatusBadge status="EXPIRED" />}
                </div>
                {docBlobUrl ? (
                  selectedDoc?.mimeType.startsWith('image/') ? (
                    <img src={docBlobUrl} alt={selectedDoc.originalName} className="flex-1 object-contain rounded-2xl bg-[#F4F6F5] max-h-[540px]" />
                  ) : (
                    <iframe src={docBlobUrl} title="Original Bid Document" className="flex-1 w-full rounded-2xl bg-white border border-[#E8ECEA] min-h-[520px]" />
                  )
                ) : (
                  <div className="flex-1 flex items-center justify-center text-xs text-[#777777] border border-dashed border-[#E8ECEA] rounded-2xl">
                    Upload a PDF or image to view side-by-side with extracted data.
                  </div>
                )}
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
