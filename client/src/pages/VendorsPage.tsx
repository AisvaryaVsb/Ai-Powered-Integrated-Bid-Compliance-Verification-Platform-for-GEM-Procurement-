import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ColumnDef } from '@tanstack/react-table';
import { CheckCircle2, Eye } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DataTable, ModuleHeader, PastelStatCard, SkeletonCard, StatusBadge } from '../components/ui';

interface VendorRow {
  id: string;
  companyName: string;
  gemSellerId: string | null;
  gstNumber: string;
  state: string;
  annualTurnoverCr: number;
  yearsOfExperience: number;
  verificationStatus: string;
  performanceScore: number;
  onTimeDeliveryRate: number;
  _count?: { bids: number; documents: number };
}

export function VendorsPage() {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [loading, setLoading] = useState(true);

  const canVerify = hasRole('SUPER_ADMIN', 'PROCUREMENT_OFFICER');

  const loadVendors = async () => {
    setLoading(true);
    try {
      const resp = await apiFetch<{ vendors: VendorRow[] }>('/api/vendors');
      setVendors(resp.vendors);
    } catch (err) {
      showToast('error', 'Failed to load vendors', err instanceof Error ? err.message : '');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVendors();
  }, []);

  const verifyVendor = async (id: string) => {
    try {
      await apiFetch(`/api/vendors/${id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus: 'VERIFIED' }),
      });
      showToast('success', 'Vendor Verified', 'Vendor verification status updated.');
      loadVendors();
    } catch (err) {
      showToast('error', 'Verification failed', err instanceof Error ? err.message : '');
    }
  };

  const columns: ColumnDef<VendorRow, unknown>[] = [
    {
      accessorKey: 'companyName',
      header: 'Vendor Organization',
      cell: ({ row }) => (
        <div>
          <p className="font-bold text-xs">{row.original.companyName}</p>
          <p className="text-[11px] text-[#777777]">{row.original.gemSellerId || 'Pending ID'} · {row.original.state}</p>
        </div>
      ),
    },
    {
      accessorKey: 'gstNumber',
      header: 'GSTIN',
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.gstNumber}</span>,
    },
    {
      accessorKey: 'annualTurnoverCr',
      header: 'Turnover & Exp',
      cell: ({ row }) => (
        <span className="text-xs font-semibold tabular-nums">
          ₹{row.original.annualTurnoverCr} Cr · {row.original.yearsOfExperience} yrs
        </span>
      ),
    },
    {
      accessorKey: 'performanceScore',
      header: 'Performance',
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold tabular-nums">{row.original.performanceScore}</span>
          <span className="text-[11px] text-[#777777]">({row.original.onTimeDeliveryRate}% SLA)</span>
        </div>
      ),
    },
    {
      accessorKey: 'verificationStatus',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.verificationStatus} />,
    },
    {
      id: 'actions',
      header: 'Actions',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => navigate(`/vendors/${row.original.id}`)}
            className="p-2 rounded-full bg-[#F4F6F5] hover:bg-[#D5EAE5] text-[#202124] transition"
            title="View Profile & Certificates"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          {canVerify && row.original.verificationStatus !== 'VERIFIED' && (
            <button
              onClick={() => verifyVendor(row.original.id)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#B9E5CC] text-[#202124] text-[11px] font-semibold hover:opacity-90"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Verify
            </button>
          )}
        </div>
      ),
    },
  ];

  const verifiedVendors = vendors.filter((v) => v.verificationStatus === 'VERIFIED').length;
  const avgPerf = vendors.length
    ? Number((vendors.reduce((s, v) => s + v.performanceScore, 0) / vendors.length).toFixed(1))
    : 0;
  const totalBids = vendors.reduce((s, v) => s + (v._count?.bids ?? 0), 0);

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Vendor Management"
        description="GeM registered suppliers, GST/PAN credentials, statutory certificates, and delivery performance."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <PastelStatCard label="Registered Vendors" value={vendors.length} tone="mint" />
        <PastelStatCard label="Verified Suppliers" value={verifiedVendors} tone="yellow" />
        <PastelStatCard label="Avg Performance" value={avgPerf} decimals={1} tone="lavender" />
        <PastelStatCard label="Total Vendor Bids" value={totalBids} tone="pink" />
      </div>

      <div className="saas-card p-6">
        {loading ? (
          <SkeletonCard className="h-72" />
        ) : (
          <DataTable
            data={vendors}
            columns={columns}
            searchPlaceholder="Search company, GSTIN, state..."
            onRowClick={(v) => navigate(`/vendors/${v.id}`)}
          />
        )}
      </div>
    </div>
  );
}
