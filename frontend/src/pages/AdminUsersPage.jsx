import React, { useCallback, useEffect, useState } from 'react';
import { Ban, ChevronLeft, ChevronRight, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { api, extractErrorMessage } from '../services/api';
import { formatDateTime, formatPKR } from '../utils/format';

export function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [roleTab, setRoleTab] = useState('All');
  const [blockedFilter, setBlockedFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [blockingId, setBlockingId] = useState(null);
  const [blockReason, setBlockReason] = useState('');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/users', {
        params: {
          page,
          limit: 15,
          role: roleTab === 'All' ? undefined : roleTab,
          isBlocked: blockedFilter === 'All' ? undefined : blockedFilter,
          search: searchQuery.trim() || undefined,
        },
      });
      setUsers(data.users || []);
      setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setBanner({
        type: 'err',
        text: extractErrorMessage(err, 'Failed to load user directory.'),
      });
    } finally {
      setLoading(false);
    }
  }, [page, roleTab, blockedFilter, searchQuery]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleToggleBlock = async (u) => {
    setBlockingId(u._id);
    setBanner(null);
    try {
      const { data } = await api.patch(`/admin/users/${u._id}/block`, {
        isBlocked: !u.isBlocked,
        reason: blockReason.trim() || undefined,
      });
      setBlockReason('');
      setBanner({ type: 'ok', text: data.message });
      await loadUsers();
    } catch (err) {
      setBanner({
        type: 'err',
        text: extractErrorMessage(err, 'Could not update user access status.'),
      });
    } finally {
      setBlockingId(null);
    }
  };

  return (
    <DashboardLayout
      title="Users & Access Control"
      subtitle="Directory of all Customers, Providers, and Admins with wallet balances and account suspension controls."
      searchQuery={searchQuery}
      onSearchChange={(val) => {
        setSearchQuery(val);
        setPage(1);
      }}
    >
      {banner && (
        <div
          className={`mb-5 p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {['All', 'Customer', 'Provider', 'Admin'].map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => {
                setRoleTab(role);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                roleTab === role
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {role}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={blockedFilter}
            onChange={(e) => {
              setBlockedFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="All">All Account States</option>
            <option value="false">Active Only</option>
            <option value="true">Blocked Only</option>
          </select>

          <input
            type="text"
            value={blockReason}
            onChange={(e) => setBlockReason(e.target.value)}
            placeholder="Optional block/unblock reason..."
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg w-full sm:w-64 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Area & Phone</th>
                <th className="py-3 px-4">Wallet Balance</th>
                <th className="py-3 px-4">Account Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Loading users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No users match the selected filters.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u._id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-700 font-semibold flex items-center justify-center shrink-0">
                          {(u.name || '?').slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 flex items-center gap-1">
                            <span>{u.name}</span>
                            {u.role === 'Provider' && u.isVerified && (
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                          </div>
                          <div className="text-slate-500 truncate">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                        <Users className="w-3 h-3" />
                        <span>{u.role}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      <div>{u.area || 'Not specified'}</div>
                      {u.phone && <div className="text-[11px] text-slate-400">{u.phone}</div>}
                    </td>
                    <td className="py-3.5 px-4 font-mono-tabular font-semibold text-slate-900">
                      {u.role === 'Admin' ? '—' : formatPKR(u.walletBalance || 0)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-md text-xs font-medium border ${
                          u.isBlocked
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {u.isBlocked ? 'Blocked' : 'Active'}
                      </span>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {formatDateTime(u.createdAt)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {u.role === 'Admin' ? (
                        <span className="text-[11px] text-slate-400">Protected Admin</span>
                      ) : (
                        <button
                          type="button"
                          disabled={blockingId === u._id}
                          onClick={() => handleToggleBlock(u)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-semibold ${
                            u.isBlocked
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                          }`}
                        >
                          {u.isBlocked ? (
                            <>
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Unblock</span>
                            </>
                          ) : (
                            <>
                              <Ban className="w-3.5 h-3.5" />
                              <span>Block</span>
                            </>
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {pagination.totalPages > 1 && (
          <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-mono-tabular">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} users)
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
