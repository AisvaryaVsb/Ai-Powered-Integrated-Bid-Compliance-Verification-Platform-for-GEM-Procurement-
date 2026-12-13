import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Send, FolderUp } from 'lucide-react';
import { BidSubmissionPage } from './BidSubmissionPage';
import { DocumentUploadPage } from './DocumentUploadPage';
import { ModuleHeader } from '../components/ui';

export function BidsModulePage({ defaultTab }: { defaultTab?: 'submit' | 'vault' }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as 'submit' | 'vault') || defaultTab || 'vault';
  const [tab, setTab] = useState<'submit' | 'vault'>(initialTab);

  const switchTab = (next: 'submit' | 'vault') => {
    setTab(next);
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Bid Document Management"
        description="Submit commercial & technical bids, upload PDF/DOCX packets, validate formats, and preview documents."
        actions={
          <div className="inline-flex p-1 rounded-full bg-[#F4F6F5] border border-[#E8ECEA]">
            <button
              onClick={() => switchTab('vault')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition ${
                tab === 'vault' ? 'bg-[#202124] text-white' : 'text-[#777777] hover:text-[#202124]'
              }`}
            >
              <FolderUp className="w-3.5 h-3.5" /> Document Vault
            </button>
            <button
              onClick={() => switchTab('submit')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition ${
                tab === 'submit' ? 'bg-[#202124] text-white' : 'text-[#777777] hover:text-[#202124]'
              }`}
            >
              <Send className="w-3.5 h-3.5" /> Submit New Bid
            </button>
          </div>
        }
      />

      {tab === 'submit' ? <BidSubmissionPage /> : <DocumentUploadPage />}
    </div>
  );
}
