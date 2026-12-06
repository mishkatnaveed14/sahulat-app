import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  ClipboardList,
  Layers,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { StatusBadge } from '../components/StatusBadge';
import { useLanguage } from '../context/LanguageContext';
import { useSocket } from '../context/SocketContext';
import { api, extractErrorMessage } from '../services/api';
import { formatDateTime, formatPKR, STATUS_STYLES } from '../utils/format';

export function AdminDashboardPage() {
  const { t } = useLanguage();
  const { adminEventTick } = useSocket();
  const [dashboard, setDashboard] = useState(null);
  const [recentBookings, setRecentBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [hoveredDay, setHoveredDay] = useState(null);

  const loadOverview = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [statsRes, bookingsRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/bookings', { params: { page: 1, limit: 8 } }),
      ]);
      setDashboard(statsRes.data);
      setRecentBookings(bookingsRes.data.bookings || []);
      setError(null);
    } catch (err) {
      if (!silent) {
        setError(extractErrorMessage(err, 'Failed to load marketplace overview.'));
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (adminEventTick > 0) {
      loadOverview(true);
    }
  }, [adminEventTick, loadOverview]);

  const kpis = dashboard?.kpis;
  const trend = dashboard?.last30DaysTrend || [];
  const maxTrendBookings = Math.max(1, ...trend.map((d) => d.bookings || 0));
  const maxStatusCount = Math.max(
    1,
    ...(dashboard?.breakdowns?.byStatus?.map((s) => s.count) || [1])
  );
  const maxCategoryCount = Math.max(
    1,
    ...(dashboard?.breakdowns?.byCategory?.map((c) => c.count) || [1])
  );

  const completionRate =
    kpis && kpis.totalBookings > 0
      ? Math.round((kpis.completedBookings / kpis.totalBookings) * 100)
      : 0;

  return (
    <DashboardLayout
      title={t.adminConsole}
      subtitle="Executive marketplace telemetry, live booking flow, provider verification alerts, and revenue overview."
    >
      {error && (
        <div className="mb-5 p-3.5 rounded-xl border bg-rose-50 border-rose-200 text-rose-700 text-xs font-medium">
          {error}
        </div>
      )}

      {kpis && kpis.pendingProvidersCount > 0 && (
        <div className="mb-6 bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-amber-900">
                {kpis.pendingProvidersCount} provider{' '}
                {kpis.pendingProvidersCount === 1 ? 'application awaits' : 'applications await'} review
              </h2>
              <p className="text-xs text-amber-800 mt-0.5">
                Inspect uploaded CNIC and trade certificates to approve or reject pending partners.
              </p>
            </div>
          </div>
          <Link
            to="/admin/providers?status=Pending"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shrink-0 transition-colors"
          >
            <span>Review Applications</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Simulated Revenue</span>
            <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-2">
            {formatPKR(kpis?.totalSimulatedRevenue ?? 0)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            From Paid & Completed bookings
          </div>
        </div>

        <Link
          to="/admin/bookings"
          className="bg-white border border-slate-200 hover:border-indigo-300 rounded-xl p-5 shadow-xs transition-colors block"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Total Bookings</span>
            <span className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
              <ClipboardList className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-2">
            {kpis?.totalBookings ?? 0}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {kpis?.activeBookings ?? 0} active · {completionRate}% completion rate
          </div>
        </Link>

        <Link
          to="/admin/providers"
          className="bg-white border border-slate-200 hover:border-amber-300 rounded-xl p-5 shadow-xs transition-colors block"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Service Providers</span>
            <span className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
              <UserCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-2">
            {kpis?.totalProvidersCount ?? 0}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            <span className="text-emerald-700 font-medium">
              {kpis?.verifiedProvidersCount ?? 0} verified
            </span>{' '}
            ·{' '}
            <span className="text-amber-700 font-medium">
              {kpis?.pendingProvidersCount ?? 0} pending
            </span>
          </div>
        </Link>

        <Link
          to="/admin/users"
          className="bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-5 shadow-xs transition-colors block"
        >
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Customers</span>
            <span className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-2">
            {kpis?.totalCustomersCount ?? 0}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Manage roles & access control →
          </div>
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <Link
          to="/admin/bookings"
          className="flex items-center justify-between px-4 py-3 bg-white border border-slate-200 rounded-xl hover:border-indigo-300 hover:bg-indigo-50/30 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <ClipboardList className="w-4 h-4 text-indigo-600" />
            <span className="text-xs font-semibold text-slate-900">Bookings Operations</span>
          </div>
          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
        </Link>
        <Link
          to="/admin/providers"
          className="flex items-center justify-between px-4 py-3 bg-white border border-slate-200 rounded-xl hover:border-indigo-300 hover:bg-indigo-50/30 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Briefcase className="w-4 h-4 text-indigo-600" />
            <span className="text-xs font-semibold text-slate-900">Provider Verification</span>
          </div>
          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
        </Link>
        <Link
          to="/admin/services"
          className="flex items-center justify-between px-4 py-3 bg-white border border-slate-200 rounded-xl hover:border-indigo-300 hover:bg-indigo-50/30 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Layers className="w-4 h-4 text-indigo-600" />
            <span className="text-xs font-semibold text-slate-900">Service Catalogue</span>
          </div>
          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
        </Link>
        <Link
          to="/admin/users"
          className="flex items-center justify-between px-4 py-3 bg-white border border-slate-200 rounded-xl hover:border-indigo-300 hover:bg-indigo-50/30 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-indigo-600" />
            <span className="text-xs font-semibold text-slate-900">Users & Access</span>
          </div>
          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
        </Link>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-600" />
              <span>30-Day Booking & Revenue Activity</span>
            </h2>
            <p className="text-xs text-slate-500">
              Daily booking volume and simulated completed revenue over the past 30 days.
            </p>
          </div>
          {hoveredDay && (
            <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 font-mono-tabular text-slate-700">
              <span className="font-semibold text-slate-900">{hoveredDay.date}</span> ·{' '}
              {hoveredDay.bookings} bookings · {formatPKR(hoveredDay.revenue)}
            </div>
          )}
        </div>

        {trend.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
            No booking activity recorded in the last 30 days yet. Activity bars appear automatically as bookings arrive.
          </div>
        ) : (
          <div className="h-44 flex items-end gap-1.5 pt-4 px-1">
            {trend.map((day) => {
              const heightPct = Math.max(10, Math.round((day.bookings / maxTrendBookings) * 100));
              return (
                <button
                  key={day.date}
                  type="button"
                  onMouseEnter={() => setHoveredDay(day)}
                  onFocus={() => setHoveredDay(day)}
                  className="flex-1 h-full flex flex-col justify-end items-center group focus:outline-none"
                  title={`${day.date}: ${day.bookings} bookings (${formatPKR(day.revenue)})`}
                >
                  <div
                    className="w-full max-w-[34px] rounded-t-md bg-indigo-500 group-hover:bg-indigo-700 transition-colors"
                    style={{ height: `${heightPct}%` }}
                  />
                  <span className="text-[10px] font-mono-tabular text-slate-400 mt-1.5 truncate max-w-full">
                    {day.date.slice(5)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Bookings by Status</h2>
          <div className="space-y-3">
            {(dashboard?.breakdowns?.byStatus || []).map((row) => (
              <div key={row.status} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-medium">{row.status}</span>
                  <span className="font-mono-tabular text-slate-900 font-semibold">
                    {row.count}
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${STATUS_STYLES[row.status]?.bar || 'bg-indigo-600'}`}
                    style={{ width: `${(row.count / maxStatusCount) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Bookings by Category</h2>
          {(dashboard?.breakdowns?.byCategory || []).length === 0 ? (
            <p className="text-xs text-slate-500">No category bookings yet.</p>
          ) : (
            <div className="space-y-3">
              {(dashboard?.breakdowns?.byCategory || []).map((row) => (
                <div key={row.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-700 font-medium">{row.category}</span>
                    <span className="font-mono-tabular text-slate-900 font-semibold">
                      {row.count}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{ width: `${(row.count / maxCategoryCount) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Top Service Areas</h2>
          <div className="divide-y divide-slate-100">
            {(dashboard?.breakdowns?.byArea || []).length === 0 ? (
              <p className="text-xs text-slate-500">No area bookings yet.</p>
            ) : (
              dashboard.breakdowns.byArea.slice(0, 6).map((row) => (
                <div key={row.area} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="text-slate-700 truncate pr-2">{row.area}</span>
                  <span className="font-mono-tabular font-semibold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                    {row.count}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Recent Bookings</h2>
            <p className="text-xs text-slate-500">Latest marketplace requests and active dispatches.</p>
          </div>
          <Link
            to="/admin/bookings"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            <span>Open Bookings Console</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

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
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Loading recent bookings...
                  </td>
                </tr>
              ) : recentBookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No bookings created yet.
                  </td>
                </tr>
              ) : (
                recentBookings.map((b) => (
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
                    <td className="py-3 px-4 text-slate-700">{b.customer?.name}</td>
                    <td className="py-3 px-4 text-slate-700">
                      {b.provider?.name || 'Open Request'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={b.status} />
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-medium ${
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
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
