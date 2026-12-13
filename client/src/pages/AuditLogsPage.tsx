import React, { useEffect, useState } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { History } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { DataTable, SkeletonCard } from '../components/ui';

interface AuditItem {
  id: string;
  userEmail: string | null;
  userRole: string | null;
  action: string;
  module: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
}

export function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [moduleFilter, setModuleFilter] = useState('ALL');

  useEffect(() => {
    setLoading(true);
    apiFetch<{ logs: AuditItem[] }>(`/api/admin/audit-logs?module=${moduleFilter}`)
      .then((res) => setLogs(res.logs))
      .finally(() => setLoading(false));
  }, [moduleFilter]);

  const columns: ColumnDef<AuditItem, unknown>[] = [
    {
      accessorKey: 'createdAt',
      header: 'Timestamp',
      cell: ({ row }) => <span className="text-xs text-gray-500">{new Date(row.original.createdAt).toLocaleString('en-IN')}</span>,
    },
    {
      accessorKey: 'action',
      header: 'Action',
      cell: ({ row }) => <span className="font-mono text-xs font-bold text-[#477BFF]">{row.original.action}</span>,
    },
    {
      accessorKey: 'module',
      header: 'Module',
      cell: ({ row }) => <span className="text-xs font-semibold">{row.original.module}</span>,
    },
    {
      accessorKey: 'userEmail',
      header: 'Actor',
      cell: ({ row }) => (
        <div>
          <p className="text-xs font-medium">{row.original.userEmail || 'System'}</p>
          <p className="text-[10px] text-gray-400">{row.original.userRole || ''}</p>
        </div>
      ),
    },
    {
      accessorKey: 'entityType',
      header: 'Entity',
      cell: ({ row }) => <span className="text-xs text-gray-500">{row.original.entityType}</span>,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-gray-500">Tamper-evident record of tender edits, bid submissions, AI runs, and officer approvals</p>
        <select
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold"
        >
          <option value="ALL">All Modules</option>
          <option value="Auth">Auth</option>
          <option value="Tenders">Tenders</option>
          <option value="Vendors">Vendors</option>
          <option value="Bids">Bids</option>
          <option value="AI Verification">AI Verification</option>
          <option value="Evaluation">Evaluation</option>
          <option value="Risk">Risk</option>
        </select>
      </div>

      <div className="quantix-glass-card rounded-3xl p-5">
        {loading ? <SkeletonCard className="h-72" /> : <DataTable data={logs} columns={columns} searchPlaceholder="Search action, actor email..." />}
      </div>
    </div>
  );
}
