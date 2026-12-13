import React, { useEffect, useState } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  flexRender,
  ColumnDef,
  SortingState,
} from '@tanstack/react-table';
import { ArrowUpDown, ArrowUpRight, ChevronLeft, ChevronRight, Search, AlertTriangle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export function AnimatedCounter({
  value,
  decimals = 0,
  suffix = '',
  prefix = '',
}: {
  value: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
}) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const start = 0;
    const duration = 600;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(start + (value - start) * eased);
      if (progress < 1) rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return (
    <span className="tabular-nums">
      {prefix}
      {display.toLocaleString('en-IN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}
      {suffix}
    </span>
  );
}

/** Shared Pastel Stat Card matching the reference design across ALL modules */
export function PastelStatCard({
  label,
  value,
  sublabel,
  tone = 'mint',
  onClick,
  suffix = '',
  prefix = '',
  decimals = 0,
}: {
  label: string;
  value: number;
  sublabel?: string;
  tone?: 'mint' | 'pink' | 'lavender' | 'yellow';
  onClick?: () => void;
  suffix?: string;
  prefix?: string;
  decimals?: number;
}) {
  const toneClass = {
    mint: 'pastel-mint',
    pink: 'pastel-pink',
    lavender: 'pastel-lavender',
    yellow: 'pastel-yellow',
  }[tone];

  return (
    <motion.div
      whileHover={{ y: -2 }}
      onClick={onClick}
      className={`${toneClass} rounded-[24px] p-5 flex flex-col justify-between transition-all ${
        onClick ? 'cursor-pointer' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold text-[#202124]/80">{label}</p>
        {sublabel && (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/75 text-[#202124]">
            {sublabel}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-end justify-between">
        <span className="font-display text-3xl font-bold text-[#202124] leading-none">
          <AnimatedCounter value={value} decimals={decimals} prefix={prefix} suffix={suffix} />
        </span>
        <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-[#202124] shadow-2xs shrink-0">
          <ArrowUpRight className="w-4 h-4" />
        </span>
      </div>
    </motion.div>
  );
}

/** Unified Module Page Header for all modules */
export function ModuleHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
      <div>
        <h1 className="font-display text-2xl sm:text-[28px] font-bold text-[#202124] tracking-tight">
          {title}
        </h1>
        <p className="text-xs sm:text-sm text-[#777777] mt-0.5">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function ComplianceRing({
  percentage,
  size = 86,
  strokeWidth = 8,
  label,
}: {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percentage));
  const offset = circumference - (clamped / 100) * circumference;

  const dynamicColor =
    clamped >= 80 ? '#202124' : clamped >= 60 ? '#6B7280' : '#D95367';

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#EAECEB"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={dynamicColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.85, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-sm font-bold leading-none tabular-nums">{Math.round(clamped)}%</span>
        {label && <span className="text-[9px] uppercase tracking-wider text-[#777777] mt-0.5">{label}</span>}
      </div>
    </div>
  );
}

// Pastel Status Badges matching the requested palette (#B9E5CC, #FFE3A3, #F5C3C8, #DCCFEB, #D5EAE5)
const BADGE_STYLES: Record<string, string> = {
  PUBLISHED: 'bg-[#B9E5CC] text-[#202124]',
  VERIFIED: 'bg-[#B9E5CC] text-[#202124]',
  COMPLIANT: 'bg-[#B9E5CC] text-[#202124]',
  APPROVED: 'bg-[#B9E5CC] text-[#202124]',
  PASSED: 'bg-[#B9E5CC] text-[#202124]',
  LOW: 'bg-[#B9E5CC] text-[#202124]',
  SUCCESS: 'bg-[#B9E5CC] text-[#202124]',

  UNDER_EVALUATION: 'bg-[#DCCFEB] text-[#202124]',
  SUBMITTED: 'bg-[#D5EAE5] text-[#202124]',
  UNDER_VERIFICATION: 'bg-[#D5EAE5] text-[#202124]',
  AWARDED: 'bg-[#DCCFEB] text-[#202124]',
  INFO: 'bg-[#D5EAE5] text-[#202124]',

  DRAFT: 'bg-[#F4F6F5] text-[#777777]',
  CLOSED: 'bg-[#F4F6F5] text-[#777777]',

  PENDING: 'bg-[#FFE3A3] text-[#202124]',
  NEEDS_REVIEW: 'bg-[#FFE3A3] text-[#202124]',
  WARNING: 'bg-[#FFE3A3] text-[#202124]',
  MEDIUM: 'bg-[#FFE3A3] text-[#202124]',
  CLARIFICATION_REQUESTED: 'bg-[#FFE3A3] text-[#202124]',

  NON_COMPLIANT: 'bg-[#F5C3C8] text-[#202124]',
  FLAGGED: 'bg-[#F5C3C8] text-[#202124]',
  REJECTED: 'bg-[#F5C3C8] text-[#202124]',
  FAILED: 'bg-[#F5C3C8] text-[#202124]',
  MISSING: 'bg-[#F5C3C8] text-[#202124]',
  EXPIRED: 'bg-[#F5C3C8] text-[#202124]',
  HIGH: 'bg-[#F5C3C8] text-[#202124]',
  ALERT: 'bg-[#F5C3C8] text-[#202124]',
  CANCELLED: 'bg-[#F5C3C8] text-[#202124]',
};

export function StatusBadge({ status, className = '' }: { status: string; className?: string }) {
  const style = BADGE_STYLES[status] || 'bg-[#F4F6F5] text-[#202124]';
  return (
    <span
      className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap ${style} ${className}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function SkeletonCard({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-[26px] bg-white/80 ${className}`} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="saas-card p-10 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-2xl bg-[#D5EAE5] text-[#202124] flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="text-base font-bold">{title}</h3>
      <p className="text-sm text-[#777777] max-w-md mt-1">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-[#202124]/40 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            className="saas-card max-w-md w-full p-6"
          >
            <div className="flex items-start gap-3">
              <div className={`p-2.5 rounded-2xl ${danger ? 'bg-[#F5C3C8] text-[#202124]' : 'bg-[#D5EAE5] text-[#202124]'}`}>
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold">{title}</h3>
                <p className="text-sm text-[#777777] mt-1">{message}</p>
              </div>
            </div>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                onClick={onCancel}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-[#F4F6F5] text-[#202124] hover:bg-[#EAECEB] transition"
              >
                Cancel
              </button>
              <button
                onClick={onConfirm}
                className={`px-5 py-2 rounded-full text-xs font-semibold transition ${
                  danger
                    ? 'bg-[#F5C3C8] text-[#202124] hover:opacity-90'
                    : 'bg-[#202124] text-white hover:opacity-90'
                }`}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function DataTable<T>({
  data,
  columns,
  searchPlaceholder = 'Filter records...',
  pageSize = 8,
  onRowClick,
}: {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  searchPlaceholder?: string;
  dark?: boolean;
  pageSize?: number;
  onRowClick?: (row: T) => void;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState('');

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize } },
  });

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="relative w-full max-w-xs">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#777777]" />
          <input
            value={globalFilter ?? ''}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full pl-10 pr-4 py-2 text-xs rounded-full bg-[#F4F6F5] border border-[#E8ECEA] focus:border-[#202124] outline-none transition"
          />
        </div>
        <span className="text-xs font-medium text-[#777777]">
          {table.getFilteredRowModel().rows.length} record(s)
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-[#E8ECEA] text-[11px] uppercase tracking-wider text-[#777777]">
                {hg.headers.map((header) => (
                  <th
                    key={header.id}
                    onClick={header.column.getToggleSortingHandler()}
                    className="py-3 px-3 font-semibold cursor-pointer select-none hover:text-[#202124] transition-colors whitespace-nowrap"
                  >
                    <div className="inline-flex items-center gap-1">
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {header.column.getCanSort() && <ArrowUpDown className="w-3 h-3 opacity-50" />}
                    </div>
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-[#F1F3F2] text-sm">
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-10 text-center text-xs text-[#777777]">
                  No matching records found.
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => onRowClick?.(row.original)}
                  className={`transition-colors ${onRowClick ? 'cursor-pointer' : ''} hover:bg-[#F4F6F5]/70`}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="py-3.5 px-3 align-middle">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {table.getPageCount() > 1 && (
        <div className="flex items-center justify-between mt-4 pt-3 border-t border-[#E8ECEA] text-xs">
          <span className="text-[#777777]">
            Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className="p-1.5 rounded-full border border-[#E8ECEA] disabled:opacity-40 hover:bg-[#F4F6F5]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className="p-1.5 rounded-full border border-[#E8ECEA] disabled:opacity-40 hover:bg-[#F4F6F5]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
