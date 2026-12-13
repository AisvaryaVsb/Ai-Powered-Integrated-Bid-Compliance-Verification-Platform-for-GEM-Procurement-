import React, { useEffect, useState } from 'react';
import { Sparkles, Sun, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

export function SettingsPage() {
  const { user } = useAuth();
  const [aiStatus, setAiStatus] = useState<{ configuredProvider: string; isFallbackMode: boolean; model: string; notice: string } | null>(null);

  useEffect(() => {
    apiFetch<{ configuredProvider: string; isFallbackMode: boolean; model: string; notice: string }>('/api/verification/status').then(setAiStatus);
  }, []);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="saas-card p-6 space-y-4">
        <h2 className="font-display font-bold text-base flex items-center gap-2 text-[#202124]">
          <Shield className="w-4 h-4 text-[#202124]" /> Signed-In Identity
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-[#F3F5F3]">
            <span className="text-[#777777]">Full Name</span>
            <p className="font-bold mt-0.5 text-[#202124]">{user?.fullName}</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#F3F5F3]">
            <span className="text-[#777777]">Email</span>
            <p className="font-bold mt-0.5 text-[#202124]">{user?.email}</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#F3F5F3]">
            <span className="text-[#777777]">Assigned Role</span>
            <p className="font-bold mt-0.5 text-[#202124]">{user?.roleDisplayName} ({user?.role})</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#F3F5F3]">
            <span className="text-[#777777]">Department</span>
            <p className="font-bold mt-0.5 text-[#202124]">{user?.department || 'Procurement Portal'}</p>
          </div>
        </div>
      </div>

      <div className="saas-card p-6 flex items-center justify-between">
        <div>
          <h2 className="font-display font-bold text-base text-[#202124]">Workspace Theme</h2>
          <p className="text-xs text-[#777777]">Unified Light Pastel SaaS theme active across all 10 modules</p>
        </div>
        <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#D5EAE5] text-[#202124] text-xs font-semibold">
          <Sun className="w-4 h-4" /> Light Pastel Theme
        </span>
      </div>

      {aiStatus && (
        <div className="saas-card p-6 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-[#202124] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#202124]" /> AI Provider Diagnostics
            </h2>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#DCCFEB] text-[#202124]">
              {aiStatus.configuredProvider}
            </span>
          </div>
          <p className="text-xs text-[#777777]">{aiStatus.notice}</p>
          <p className="text-[11px] text-[#777777] font-mono">
            Active Engine: {aiStatus.model} · To enable live LLM verification, set GEMINI_API_KEY or OPENAI_API_KEY in server/.env.
          </p>
        </div>
      )}
    </div>
  );
}
