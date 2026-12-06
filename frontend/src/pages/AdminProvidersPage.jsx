import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  ShieldCheck,
  Star,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { DocumentViewerModal } from '../components/DocumentViewerModal';
import { useSocket } from '../context/SocketContext';
import { api, extractErrorMessage } from '../services/api';
import { CORE_SERVICE_CATEGORIES, formatDateTime, VERIFICATION_STYLES } from '../utils/format';

export function AdminProvidersPage() {
  const { adminEventTick } = useSocket();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = searchParams.get('status') || 'All';

  const [providers, setProviders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [statusTab, setStatusTab] = useState(initialStatus);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [inspectProvider, setInspectProvider] = useState(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [verifyingId, setVerifyingId] = useState(null);
  const [blockingId, setBlockingId] = useState(null);

  const loadProviders = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [provRes, catRes] = await Promise.all([
          api.get('/admin/providers', {
            params: {
              page,
              limit: 15,
              verificationStatus: statusTab === 'All' ? undefined : statusTab,
              category: categoryFilter === 'All' ? undefined : categoryFilter,
              search: searchQuery.trim() || undefined,
            },
          }),
          api.get('/meta/categories'),
        ]);
        setProviders(provRes.data.providers || []);
        setPagination(provRes.data.pagination || { page: 1, totalPages: 1, total: 0 });
        setCategories(catRes.data.categories || []);
      } catch (err) {
        if (!silent) {
          setBanner({
            type: 'err',
            text: extractErrorMessage(err, 'Failed to load provider records.'),
          });
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [page, statusTab, categoryFilter, searchQuery]
  );

  useEffect(() => {
    loadProviders();
  }, [loadProviders]);

  useEffect(() => {
    if (adminEventTick > 0) {
      loadProviders(true);
    }
  }, [adminEventTick, loadProviders]);

  const handleStatusTab = (tab) => {
    setStatusTab(tab);
    setPage(1);
    if (tab === 'All') {
      searchParams.delete('status');
    } else {
      searchParams.set('status', tab);
    }
    setSearchParams(searchParams, { replace: true });
  };

  const handleVerifyDecision = async (providerId, decision) => {
    setVerifyingId(providerId);
    setBanner(null);
    try {
      const { data } = await api.patch(`/admin/providers/${providerId}/verify`, {
        decision,
        note: decisionNote.trim() || undefined,
      });
      setDecisionNote('');
      setBanner({ type: 'ok', text: data.message });
      await loadProviders(true);
    } catch (err) {
      setBanner({
        type: 'err',
        text: extractErrorMessage(err, 'Verification action failed.'),
      });
    } finally {
      setVerifyingId(null);
    }
  };

  const handleToggleBlock = async (p) => {
    setBlockingId(p._id);
    setBanner(null);
    try {
      const { data } = await api.patch(`/admin/users/${p._id}/block`, {
        isBlocked: !p.isBlocked,
      });
      setBanner({ type: 'ok', text: data.message });
      await loadProviders(true);
    } catch (err) {
      setBanner({
        type: 'err',
        text: extractErrorMessage(err, 'Could not update provider status.'),
      });
    } finally {
      setBlockingId(null);
    }
  };

  const categoryChoices = Array.from(new Set([...CORE_SERVICE_CATEGORIES, ...categories]));

  return (
    <DashboardLayout
      title="Providers & Onboarding"
      subtitle="Inspect CNIC and trade certificates, approve verified badges, and manage marketplace partners."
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
          {['All', 'Pending', 'Approved', 'Rejected'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => handleStatusTab(tab)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusTab === tab
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          >
            <option value="All">All Categories</option>
            {categoryChoices.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={decisionNote}
            onChange={(e) => setDecisionNote(e.target.value)}
            placeholder="Optional approval / rejection note..."
            className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg w-full sm:w-64 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Provider</th>
                <th className="py-3 px-4">Category & Area</th>
                <th className="py-3 px-4">Rating</th>
                <th className="py-3 px-4">Documents</th>
                <th className="py-3 px-4">Verification Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Loading providers...
                  </td>
                </tr>
              ) : providers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No provider applications match this view.
                  </td>
                </tr>
              ) : (
                providers.map((p) => {
                  const st = VERIFICATION_STYLES[p.verificationStatus || 'Pending'];
                  return (
                    <tr key={p._id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                          <span>{p.name}</span>
                          {p.isVerified && (
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                          {p.isBlocked && (
                            <span className="px-1.5 py-0.5 text-[10px] rounded bg-rose-50 text-rose-700 border border-rose-200">
                              Blocked
                            </span>
                          )}
                        </div>
                        <div className="text-slate-500">{p.email}</div>
                        <div className="text-[11px] text-slate-400">
                          Joined {formatDateTime(p.createdAt)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        <div className="font-medium text-slate-800">{p.category || 'General'}</div>
                        <div className="text-[11px] text-slate-500">{p.area || 'Not set'}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono-tabular">
                        <div className="inline-flex items-center gap-1 text-slate-800 font-semibold">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                          <span>{Number(p.avgRating || 0).toFixed(1)}</span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {p.reviewCount || 0} reviews
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => setInspectProvider(p)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 font-medium"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Inspect ({(p.documents || []).length})</span>
                        </button>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-md text-xs font-medium border ${st.bg} ${st.text} ${st.border}`}
                        >
                          {p.verificationStatus}
                        </span>
                        {p.verificationNote && (
                          <div className="text-[11px] text-slate-500 mt-1 max-w-xs truncate">
                            {p.verificationNote}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {p.verificationStatus !== 'Approved' && (
                            <button
                              type="button"
                              onClick={() => handleVerifyDecision(p._id, 'Approved')}
                              disabled={verifyingId === p._id}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                          )}
                          {p.verificationStatus !== 'Rejected' && (
                            <button
                              type="button"
                              onClick={() => handleVerifyDecision(p._id, 'Rejected')}
                              disabled={verifyingId === p._id}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleBlock(p)}
                            disabled={blockingId === p._id}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border ${
                              p.isBlocked
                                ? 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-rose-50 hover:text-rose-700'
                            }`}
                          >
                            {p.isBlocked ? (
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
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {pagination.totalPages > 1 && (
          <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-mono-tabular">
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} providers)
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

      <DocumentViewerModal
        provider={inspectProvider}
        onClose={() => setInspectProvider(null)}
      />
    </DashboardLayout>
  );
}
