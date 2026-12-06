import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Printer,
  RotateCcw,
} from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { StatusBadge } from '../components/StatusBadge';
import { useSocket } from '../context/SocketContext';
import { api, extractErrorMessage } from '../services/api';
import { formatDateTime, formatPKR } from '../utils/format';

export function AdminBookingsPage() {
  const { adminEventTick } = useSocket();
  const [bookings, setBookings] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [categories, setCategories] = useState([]);
  const [areas, setAreas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [areaFilter, setAreaFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const loadBookings = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [bookingsRes, catRes, areaRes] = await Promise.all([
          api.get('/admin/bookings', {
            params: {
              page,
              limit: 15,
              status: statusFilter === 'All' ? undefined : statusFilter,
              category: categoryFilter === 'All' ? undefined : categoryFilter,
              area: areaFilter === 'All' ? undefined : areaFilter,
              paymentStatus: paymentFilter === 'All' ? undefined : paymentFilter,
              from: fromDate || undefined,
              to: toDate || undefined,
              search: searchQuery.trim() || undefined,
            },
          }),
          api.get('/meta/categories'),
          api.get('/meta/areas'),
        ]);
        setBookings(bookingsRes.data.bookings || []);
        setPagination(bookingsRes.data.pagination || { page: 1, totalPages: 1, total: 0 });
        setCategories(catRes.data.categories || []);
        setAreas(areaRes.data.areas || []);
        setError(null);
      } catch (err) {
        if (!silent) {
          setError(extractErrorMessage(err, 'Failed to load marketplace bookings.'));
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [page, statusFilter, categoryFilter, areaFilter, paymentFilter, fromDate, toDate, searchQuery]
  );

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  useEffect(() => {
    if (adminEventTick > 0) {
      loadBookings(true);
    }
  }, [adminEventTick, loadBookings]);

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('All');
    setCategoryFilter('All');
    setAreaFilter('All');
    setPaymentFilter('All');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  const handleExportCsv = () => {
    const headers = [
      'TrackingNumber',
      'Service',
      'Category',
      'Customer',
      'CustomerEmail',
      'Provider',
      'Area',
      'Status',
      'PaymentStatus',
      'AmountPKR',
      'ScheduledAt',
    ];
    const rows = bookings.map((b) => [
      b.trackingNumber,
      `"${(b.service?.name || b.service?.title || '').replace(/"/g, '""')}"`,
      b.service?.category || b.category || '',
      `"${(b.customer?.name || '').replace(/"/g, '""')}"`,
      b.customer?.email || '',
      `"${(b.provider?.name || 'Open Request').replace(/"/g, '""')}"`,
      `"${(b.area || '').replace(/"/g, '""')}"`,
      b.status,
      b.paymentStatus,
      b.amount,
      new Date(b.scheduledAt).toISOString(),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sahulat-bookings-page-${page}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardLayout
      title="Marketplace Bookings"
      subtitle="Search, filter, audit status history, inspect receipts, and export operational reports."
      searchQuery={searchQuery}
      onSearchChange={(val) => {
        setSearchQuery(val);
        setPage(1);
      }}
    >
      {error && (
        <div className="mb-5 p-3.5 rounded-xl border bg-rose-50 border-rose-200 text-rose-700 text-xs font-medium">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-5 no-print">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="All">All Statuses</option>
            {['Requested', 'Accepted', 'On the way', 'In Progress', 'Completed', 'Cancelled'].map(
              (s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              )
            )}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={areaFilter}
            onChange={(e) => {
              setAreaFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="All">All Areas</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => {
              setPaymentFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="All">All Payment States</option>
            {['Paid', 'Unpaid', 'Refunded', 'Partially Refunded'].map((ps) => (
              <option key={ps} value={ps}>
                {ps}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            aria-label="Scheduled from date"
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          />

          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            aria-label="Scheduled to date"
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          />
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            Showing <span className="font-semibold text-slate-900">{bookings.length}</span> of{' '}
            <span className="font-semibold text-slate-900">{pagination.total}</span> bookings
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Tracking ID</th>
                <th className="py-3 px-4">Service & Area</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Provider</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Payment</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right no-print">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Loading bookings...
                  </td>
                </tr>
              ) : bookings.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No bookings match the selected filters.
                  </td>
                </tr>
              ) : (
                bookings.map((b) => (
                  <tr key={b._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono-tabular font-semibold text-indigo-700 whitespace-nowrap">
                      <Link to={`/bookings/${b._id}`} className="hover:underline">
                        {b.trackingNumber}
                      </Link>
                      <div className="text-[11px] font-normal text-slate-400">
                        {formatDateTime(b.scheduledAt)}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">
                        {b.service?.name || b.service?.title}
                      </div>
                      <div className="text-slate-500">
                        {b.service?.category || b.category} · {b.area}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{b.customer?.name}</div>
                      <div className="text-[11px] text-slate-400">{b.customer?.email}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800 font-medium">
                        {b.provider?.name || 'Open Request'}
                      </div>
                      {b.provider?.email && (
                        <div className="text-[11px] text-slate-400">{b.provider.email}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={b.status} />
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-semibold ${
                          b.paymentStatus === 'Paid'
                            ? 'text-emerald-700'
                            : b.paymentStatus === 'Unpaid'
                            ? 'text-amber-700'
                            : 'text-indigo-700'
                        }`}
                      >
                        {b.paymentStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                      {formatPKR(b.amount)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap no-print">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/bookings/${b._id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Details</span>
                        </Link>
                        {b.paymentStatus !== 'Unpaid' && (
                          <Link
                            to={`/receipt/${b._id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Receipt</span>
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {pagination.totalPages > 1 && (
          <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between text-xs no-print">
            <span className="text-slate-500 font-mono-tabular">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
