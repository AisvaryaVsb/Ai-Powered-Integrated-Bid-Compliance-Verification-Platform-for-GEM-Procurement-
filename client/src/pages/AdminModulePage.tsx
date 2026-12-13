import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Users, History, Settings } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UsersPage } from './UsersPage';
import { AuditLogsPage } from './AuditLogsPage';
import { SettingsPage } from './SettingsPage';
import { ModuleHeader } from '../components/ui';

type SettingsTab = 'settings' | 'users' | 'audit';

export function AdminModulePage({ defaultTab }: { defaultTab?: SettingsTab }) {
  const { hasRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const isSuperAdmin = hasRole('SUPER_ADMIN');
  const canAudit = hasRole('SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'EVALUATION_OFFICER');

  const tabs = [
    { id: 'settings' as const, label: 'Platform Settings', icon: Settings, show: true },
    { id: 'users' as const, label: 'Users & RBAC', icon: Users, show: isSuperAdmin },
    { id: 'audit' as const, label: 'Audit Trail', icon: History, show: canAudit },
  ].filter((t) => t.show);

  const requested = (searchParams.get('tab') as SettingsTab) || defaultTab;
  const fallbackTab = tabs[0]?.id || 'settings';
  const [tab, setTab] = useState<SettingsTab>(
    tabs.some((t) => t.id === requested) ? (requested as SettingsTab) : fallbackTab
  );

  useEffect(() => {
    const qTab = searchParams.get('tab') as SettingsTab | null;
    if (qTab && tabs.some((t) => t.id === qTab)) {
      setTab(qTab);
    }
  }, [searchParams]);

  const switchTab = (next: SettingsTab) => {
    setTab(next);
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Settings & Governance"
        description="Manage account preferences, AI engine diagnostics, role-based access control, and immutable audit logs."
        actions={
          tabs.length > 1 ? (
            <div className="inline-flex flex-wrap p-1 rounded-full bg-[#F4F6F5] border border-[#E8ECEA] gap-1">
              {tabs.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    onClick={() => switchTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition ${
                      tab === t.id ? 'bg-[#202124] text-white' : 'text-[#777777] hover:text-[#202124]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {t.label}
                  </button>
                );
              })}
            </div>
          ) : undefined
        }
      />

      {tab === 'settings' && <SettingsPage />}
      {tab === 'users' && isSuperAdmin && <UsersPage />}
      {tab === 'audit' && canAudit && <AuditLogsPage />}
    </div>
  );
}
