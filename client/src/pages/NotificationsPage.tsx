import React, { useEffect, useState } from 'react';
import { CheckCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { ModuleHeader, PastelStatCard, StatusBadge } from '../components/ui';

interface Notif {
  id: string;
  title: string;
  message: string;
  type: string;
  module: string | null;
  isRead: boolean;
  createdAt: string;
}

export function NotificationsPage({ embedded = false }: { embedded?: boolean }) {
  const [items, setItems] = useState<Notif[]>([]);

  const load = async () => {
    const resp = await apiFetch<{ notifications: Notif[] }>('/api/admin/notifications');
    setItems(resp.notifications);
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: string) => {
    await apiFetch(`/api/admin/notifications/${id}/read`, { method: 'PATCH' });
    load();
  };

  const markAll = async () => {
    await apiFetch('/api/admin/notifications/read-all', { method: 'POST' });
    load();
  };

  const unread = items.filter((n) => !n.isRead).length;
  const alerts = items.filter((n) => n.type === 'ALERT').length;

  return (
    <div className="space-y-6">
      {!embedded && (
        <>
          <ModuleHeader
            title="Notifications"
            description="Real-time alerts on high-risk bids, officer evaluations, and tender submissions."
            actions={
              <button
                onClick={markAll}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#202124] text-white text-xs font-semibold"
              >
                <CheckCheck className="w-4 h-4" /> Mark All Read
              </button>
            }
          />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <PastelStatCard label="Total Alerts" value={items.length} tone="mint" />
            <PastelStatCard label="Unread" value={unread} tone="yellow" />
            <PastelStatCard label="Risk Flags" value={alerts} tone="pink" />
            <PastelStatCard label="Read History" value={items.length - unread} tone="lavender" />
          </div>
        </>
      )}

      <div className="saas-card p-6 space-y-3">
        {items.length === 0 ? (
          <p className="py-10 text-center text-sm text-[#777777]">No notifications yet.</p>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              onClick={() => !n.isRead && markRead(n.id)}
              className={`p-4 rounded-2xl cursor-pointer transition flex items-start justify-between gap-4 ${
                !n.isRead ? 'pastel-mint' : 'bg-[#F4F6F5] opacity-80'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm">{n.title}</span>
                  <StatusBadge status={n.type} />
                </div>
                <p className="text-xs text-[#202124]/80 mt-1">{n.message}</p>
                <p className="text-[11px] text-[#777777] mt-1">{new Date(n.createdAt).toLocaleString('en-IN')}</p>
              </div>
              {!n.isRead && <span className="text-[11px] font-semibold shrink-0">Mark read</span>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
