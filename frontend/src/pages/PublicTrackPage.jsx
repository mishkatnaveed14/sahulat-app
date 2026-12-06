import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MapPin, Search, ShieldCheck } from 'lucide-react';
import { SahulatLogo } from '../assets/SahulatLogo';
import { StatusBadge } from '../components/StatusBadge';
import { BookingTimeline } from '../components/BookingTimeline';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { formatDateTime } from '../utils/format';

export function PublicTrackPage() {
  const { trackingNumber } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [lookupInput, setLookupInput] = useState(trackingNumber || '');
  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(Boolean(trackingNumber));
  const [error, setError] = useState('');

  useEffect(() => {
    setLookupInput(trackingNumber || '');
    if (!trackingNumber) {
      setTracking(null);
      setError('');
      setLoading(false);
      return;
    }
    (async () => {
      setLoading(true);
      setError('');
      try {
        const { data } = await api.get(
          `/bookings/public-track/${encodeURIComponent(trackingNumber.trim().toUpperCase())}`
        );
        setTracking(data.tracking);
      } catch (err) {
        setTracking(null);
        setError(extractErrorMessage(err, 'Tracking ID not found.'));
      } finally {
        setLoading(false);
      }
    })();
  }, [trackingNumber]);

  const handleLookup = (e) => {
    e.preventDefault();
    const cleaned = lookupInput.trim().toUpperCase();
    if (!cleaned) return;
    navigate(`/track/${encodeURIComponent(cleaned)}`);
  };

  const workspacePath =
    user?.role === 'Provider'
      ? '/provider'
      : user?.role === 'Admin'
      ? '/admin'
      : user
      ? '/bookings'
      : '/login';

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-4 sm:p-8 flex flex-col items-center">
      <div className="w-full max-w-2xl mb-6 flex items-center justify-between gap-4">
        <Link to="/">
          <SahulatLogo />
        </Link>
        <Link
          to={workspacePath}
          className="px-3.5 py-2 text-xs font-semibold text-indigo-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
        >
          {user ? 'Back to Workspace' : 'Sign in to Sahulat'}
        </Link>
      </div>

      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <form onSubmit={handleLookup} className="space-y-2 pb-5 border-b border-slate-200">
          <label className="block text-xs font-semibold text-slate-700">
            Lookup Sahulat Tracking ID (QR Receipt Verification)
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder="Enter tracking number e.g. SH-2026-0001"
                className="w-full pl-9 pr-3 py-2 text-sm font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-600"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 whitespace-nowrap"
            >
              Track Booking
            </button>
          </div>
        </form>

        {!trackingNumber ? (
          <div className="text-center py-8 space-y-2">
            <p className="text-sm font-semibold text-slate-900">
              Enter a booking tracking ID above
            </p>
            <p className="text-xs text-slate-500">
              Public tracking displays limited status and service details with customer PII redacted.
            </p>
          </div>
        ) : loading ? (
          <p className="text-sm text-slate-500 text-center py-8">
            Loading public tracking details...
          </p>
        ) : error || !tracking ? (
          <div className="text-center py-8 space-y-2">
            <p className="text-sm font-semibold text-rose-700">{error || 'Not found'}</p>
            <p className="text-xs text-slate-500">
              Verify the SH-2026 tracking ID from your Sahulat receipt QR code.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
              <div>
                <p className="text-xs text-slate-500">
                  Public QR Receipt Tracking · Limited Info (PII Redacted)
                </p>
                <h1 className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">
                  {tracking.trackingNumber}
                </h1>
              </div>
              <StatusBadge status={tracking.status} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Service</span>
                <span className="text-sm font-semibold text-slate-900 mt-0.5 block">
                  {tracking.service?.name || 'Sahulat Service'}
                </span>
                <span className="text-slate-600 mt-0.5 block">
                  {tracking.service?.category || tracking.category} ·{' '}
                  {formatDateTime(tracking.scheduledAt)}
                </span>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block">Assigned Partner</span>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 mt-0.5">
                  {tracking.provider?.name || 'Awaiting Provider Match'}
                  {tracking.provider?.isVerified && (
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  )}
                </span>
                <span className="flex items-center gap-1 text-slate-600 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  {tracking.area}
                </span>
              </div>
            </div>

            <BookingTimeline history={tracking.statusHistory} />
          </div>
        )}
      </div>
    </div>
  );
}
