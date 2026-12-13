import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ColumnDef } from '@tanstack/react-table';
import { Plus, Eye, Trash2, Edit3, FileText, X, Upload } from 'lucide-react';
import { apiFetch, formatCrores } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ConfirmModal, DataTable, ModuleHeader, PastelStatCard, SkeletonCard, StatusBadge } from '../components/ui';

interface Tender {
  id: string;
  tenderNumber: string;
  title: string;
  department: string;
  category: string;
  state: string;
  estimatedValue: number;
  minTurnoverCr: number;
  minExperienceYears: number;
  submissionDeadline: string;
  status: string;
  _count: { bids: number };
}

interface TenderForm {
  tenderNumber: string;
  title: string;
  department: string;
  ministry: string;
  category: string;
  state: string;
  description: string;
  estimatedValue: number;
  emdAmount: number;
  minTurnoverCr: number;
  minExperienceYears: number;
  submissionDeadline: string;
  status: string;
}

export function TendersPage() {
  const { hasRole } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [tenders, setTenders] = useState<Tender[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTender, setEditingTender] = useState<Tender | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Tender | null>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [stateFilter, setStateFilter] = useState('ALL');

  const canManage = hasRole('SUPER_ADMIN', 'PROCUREMENT_OFFICER');
  const { register, handleSubmit, reset } = useForm<TenderForm>();

  const loadTenders = async () => {
    setLoading(true);
    try {
      const q = searchParams.get('search') || '';
      const resp = await apiFetch<{ tenders: Tender[] }>(
        `/api/tenders?status=${statusFilter}&state=${encodeURIComponent(stateFilter)}&search=${encodeURIComponent(q)}`
      );
      setTenders(resp.tenders);
    } catch (err) {
      showToast('error', 'Failed to load tenders', err instanceof Error ? err.message : '');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTenders();
  }, [statusFilter, stateFilter, searchParams]);

  const openCreate = () => {
    setEditingTender(null);
    reset({
      tenderNumber: `GEM/2026/B/${Math.floor(5300000 + Math.random() * 99999)}`,
      category: 'IT Hardware & Cloud Infrastructure',
      state: 'Maharashtra',
      estimatedValue: 35000000,
      emdAmount: 700000,
      minTurnoverCr: 20,
      minExperienceYears: 5,
      submissionDeadline: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
      status: 'PUBLISHED',
    });
    setModalOpen(true);
  };

  const openEdit = (t: Tender) => {
    setEditingTender(t);
    reset({
      tenderNumber: t.tenderNumber,
      title: t.title,
      department: t.department,
      ministry: '',
      category: t.category,
      state: t.state,
      description: t.title,
      estimatedValue: t.estimatedValue,
      emdAmount: Math.round(t.estimatedValue * 0.02),
      minTurnoverCr: t.minTurnoverCr,
      minExperienceYears: t.minExperienceYears,
      submissionDeadline: t.submissionDeadline.slice(0, 10),
      status: t.status,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: TenderForm) => {
    try {
      if (editingTender) {
        await apiFetch(`/api/tenders/${editingTender.id}`, {
          method: 'PATCH',
          body: JSON.stringify(values),
        });
        showToast('success', 'Tender Updated', `${values.tenderNumber} saved.`);
      } else {
        await apiFetch('/api/tenders', {
          method: 'POST',
          body: JSON.stringify(values),
        });
        showToast('success', 'Tender Published', `${values.tenderNumber} is now live.`);
      }
      setModalOpen(false);
      loadTenders();
    } catch (err) {
      showToast('error', 'Action failed', err instanceof Error ? err.message : '');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/tenders/${deleteTarget.id}`, { method: 'DELETE' });
      showToast('success', 'Tender Deleted', `${deleteTarget.tenderNumber} removed.`);
      setDeleteTarget(null);
      loadTenders();
    } catch (err) {
      showToast('error', 'Delete failed', err instanceof Error ? err.message : '');
    }
  };

  const columns: ColumnDef<Tender, unknown>[] = [
    {
      accessorKey: 'tenderNumber',
      header: 'Tender ID',
      cell: ({ row }) => (
        <div>
          <p className="font-bold text-xs">{row.original.tenderNumber}</p>
          <p className="text-[11px] text-[#777777]">{row.original.state}</p>
        </div>
      ),
    },
    {
      accessorKey: 'title',
      header: 'Tender Title & Department',
      cell: ({ row }) => (
        <div className="max-w-md">
          <p className="font-semibold text-xs line-clamp-1">{row.original.title}</p>
          <p className="text-[11px] text-[#777777] truncate">
            {row.original.department} · {row.original.category}
          </p>
        </div>
      ),
    },
    {
      accessorKey: 'estimatedValue',
      header: 'Est. Value',
      cell: ({ row }) => <span className="font-bold text-xs tabular-nums">{formatCrores(row.original.estimatedValue)}</span>,
    },
    {
      accessorKey: '_count.bids',
      header: 'Bids',
      cell: ({ row }) => (
        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#DCCFEB] text-[#202124]">
          {row.original._count?.bids ?? 0}
        </span>
      ),
    },
    {
      accessorKey: 'submissionDeadline',
      header: 'Deadline',
      cell: ({ row }) => (
        <span className="text-xs text-[#777777]">
          {new Date(row.original.submissionDeadline).toLocaleDateString('en-IN')}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: 'actions',
      header: 'Actions',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => navigate(`/tenders/${row.original.id}`)}
            className="p-2 rounded-full bg-[#F4F6F5] hover:bg-[#D5EAE5] text-[#202124] transition"
            title="View Tender Details"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          {canManage && (
            <>
              <button
                onClick={() => openEdit(row.original)}
                className="p-2 rounded-full bg-[#F4F6F5] hover:bg-[#FFE8A8] text-[#202124] transition"
                title="Edit Tender"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setDeleteTarget(row.original)}
                className="p-2 rounded-full bg-[#F4F6F5] hover:bg-[#F5C3C8] text-[#202124] transition"
                title="Delete Tender"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  const publishedCount = tenders.filter((t) => t.status === 'PUBLISHED').length;
  const evalCount = tenders.filter((t) => t.status === 'UNDER_EVALUATION').length;
  const totalEstCr = Number((tenders.reduce((s, t) => s + t.estimatedValue, 0) / 10000000).toFixed(1));
  const uniqueStates = ['ALL', ...Array.from(new Set(tenders.map((t) => t.state)))];

  return (
    <div className="space-y-6">
      <ModuleHeader
        title="Tender Management"
        description="Authorised GeM tender publishing, eligibility criteria definition, deadlines, and lifecycle tracking."
        actions={
          <>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2 rounded-full text-xs font-semibold bg-[#F4F6F5] border border-[#E8ECEA] outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="PUBLISHED">Published</option>
              <option value="UNDER_EVALUATION">Under Evaluation</option>
              <option value="AWARDED">Awarded</option>
              <option value="DRAFT">Draft</option>
            </select>

            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="px-4 py-2 rounded-full text-xs font-semibold bg-[#F4F6F5] border border-[#E8ECEA] outline-none"
            >
              {uniqueStates.map((st) => (
                <option key={st} value={st}>{st === 'ALL' ? 'All States' : st}</option>
              ))}
            </select>

            {canManage && (
              <button
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#202124] text-white text-xs font-semibold hover:opacity-90 transition"
              >
                <Plus className="w-4 h-4" />
                Publish Tender
              </button>
            )}
          </>
        }
      />

      {/* 4 Unified Pastel KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <PastelStatCard label="Total Tenders" value={tenders.length} tone="mint" />
        <PastelStatCard label="Published Open" value={publishedCount} tone="yellow" />
        <PastelStatCard label="Under Evaluation" value={evalCount} tone="lavender" />
        <PastelStatCard label="Total Portfolio Value" value={totalEstCr} prefix="₹" suffix=" Cr" decimals={1} tone="pink" />
      </div>

      {/* Authorised Import Notice */}
      <div className="rounded-2xl px-4 py-3 bg-[#D5EAE5]/60 flex items-center gap-2.5 text-xs text-[#202124]">
        <Upload className="w-4 h-4 shrink-0" />
        <span>
          <strong>Manual GeM Import Workflow:</strong> Tenders are created or imported from authorised GeM bid packets without external scraping.
        </span>
      </div>

      {/* Rounded White Data Table Container */}
      <div className="saas-card p-6">
        {loading ? (
          <SkeletonCard className="h-72" />
        ) : (
          <DataTable
            data={tenders}
            columns={columns}
            searchPlaceholder="Search by tender number, title, state, category..."
            onRowClick={(t) => navigate(`/tenders/${t.id}`)}
          />
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#202124]/40 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="saas-card max-w-2xl w-full p-6 my-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-full bg-[#D5EAE5] flex items-center justify-center">
                  <FileText className="w-4 h-4 text-[#202124]" />
                </span>
                <h2 className="font-display text-lg font-bold">
                  {editingTender ? 'Edit Tender Specifications' : 'Create & Publish New GeM Tender'}
                </h2>
              </div>
              <button onClick={() => setModalOpen(false)} className="p-2 rounded-full bg-[#F4F6F5] hover:bg-[#EAECEB]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
              <div>
                <label className="block text-xs font-semibold mb-1">GeM Tender Number *</label>
                <input {...register('tenderNumber', { required: true })} disabled={Boolean(editingTender)} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E8ECEA] bg-[#F4F6F5] text-xs outline-none" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Status</label>
                <select {...register('status')} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E8ECEA] bg-[#F4F6F5] text-xs outline-none">
                  <option value="PUBLISHED">PUBLISHED</option>
                  <option value="DRAFT">DRAFT</option>
                  <option value="UNDER_EVALUATION">UNDER_EVALUATION</option>
                  <option value="CLOSED">CLOSED</option>
                  <option value="AWARDED">AWARDED</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Tender Title *</label>
                <input {...register('title', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E8ECEA] bg-[#F4F6F5] text-xs outline-none" placeholder="Supply of Sovereign Cloud Compute Nodes" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Department / Buyer *</label>
                <input {...register('department', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E8ECEA] bg-[#F4F6F5] text-xs outline-none" placeholder="National Informatics Centre" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Category *</label>
                <input {...register('category', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E8ECEA] bg-[#F4F6F5] text-xs outline-none" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">State *</label>
                <input {...register('state', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E8ECEA] bg-[#F4F6F5] text-xs outline-none" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Submission Deadline *</label>
                <input type="date" {...register('submissionDeadline', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E8ECEA] bg-[#F4F6F5] text-xs outline-none" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Estimated Value (INR) *</label>
                <input type="number" {...register('estimatedValue', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E8ECEA] bg-[#F4F6F5] text-xs outline-none" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">EMD Amount (INR)</label>
                <input type="number" {...register('emdAmount')} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E8ECEA] bg-[#F4F6F5] text-xs outline-none" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Min Annual Turnover (Cr)</label>
                <input type="number" step="0.5" {...register('minTurnoverCr')} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E8ECEA] bg-[#F4F6F5] text-xs outline-none" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Min Experience (Years)</label>
                <input type="number" {...register('minExperienceYears')} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E8ECEA] bg-[#F4F6F5] text-xs outline-none" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Technical & Scope Description *</label>
                <textarea rows={3} {...register('description', { required: true })} className="w-full px-3.5 py-2.5 rounded-2xl border border-[#E8ECEA] bg-[#F4F6F5] text-xs outline-none" placeholder="Detailed scope, delivery SLA, warranty & eligibility rules..." />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-full bg-[#F4F6F5] text-xs font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-full bg-[#202124] text-white text-xs font-semibold">
                  {editingTender ? 'Save Changes' : 'Publish Tender'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Tender"
        message={`Are you sure you want to delete ${deleteTarget?.tenderNumber}? Associated bids and requirements will also be removed.`}
        confirmLabel="Delete Tender"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
