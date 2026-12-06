import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  CreditCard,
  ExternalLink,
  FileCheck2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { StatusBadge } from '../components/StatusBadge';
import { BookingTimeline } from '../components/BookingTimeline';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useLanguage } from '../context/LanguageContext';
import { api, extractErrorMessage } from '../services/api';
import { formatDateTime, formatPKR } from '../utils/format';

function makeIdempotencyKey(bookingId) {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `sahulat-pay-${bookingId}-${rand}`;
}

export function CustomerBookingsPage() {
  const { updateLocalWallet, refreshUser } = useAuth();
  const { connected, adminEventTick, latestBookingUpdate } = useSocket();
  const { t } = useLanguage();

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  const [payingId, setPayingId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [idempotencyKeys, setIdempotencyKeys] = useState({});

  const [reviewBooking, setReviewBooking] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const fetchBookings = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const { data } = await api.get('/bookings', {
        params: {
          status: statusFilter === 'All' ? undefined : statusFilter,
          search: searchQuery.trim() || undefined,
        },
      });
      setBookings(data.bookings || []);
    } catch (err) {
      if (!silent) setError(extractErrorMessage(err, 'Unable to load bookings.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  useEffect(() => {
    if (adminEventTick > 0 && !connected) fetchBookings(true);
  }, [adminEventTick, connected, fetchBookings]);

  useEffect(() => {
    if (!latestBookingUpdate) return;
    setBookings((prev) =>
      prev.map((b) => (b._id === latestBookingUpdate._id ? latestBookingUpdate : b))
    );
  }, [latestBookingUpdate]);

  const handlePay = async (booking) => {
    const key = idempotencyKeys[booking._id] || makeIdempotencyKey(booking._id);
    setIdempotencyKeys((prev) => ({ ...prev, [booking._id]: key }));

    setPayingId(booking._id);
    setFeedback(null);
    try {
      const { data } = await api.post(
        '/wallet/pay',
        { bookingId: booking._id },
        { headers: { 'Idempotency-Key': key } }
      );
      if (typeof data.walletBalance === 'number') {
        updateLocalWallet(data.walletBalance);
      }
      if (data.booking) {
        setBookings((prev) =>
          prev.map((b) => (b._id === data.booking._id ? data.booking : b))
        );
      }
      setFeedback({
        type: 'ok',
        text: data.idempotentReplay
          ? `Idempotent retry succeeded safely (${data.transaction?.receiptNumber}) without double charging.`
          : `Paid ${formatPKR(booking.amount)}! Receipt ${data.transaction?.receiptNumber} generated.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractErrorMessage(err, 'Payment failed.'),
      });
    } finally {
      setPayingId(null);
    }
  };

  const handleCancel = async (bookingId) => {
    setCancellingId(bookingId);
    setFeedback(null);
    try {
      const { data } = await api.patch(`/bookings/${bookingId}/status`, {
        status: 'Cancelled',
        note: 'Cancelled by customer from My Bookings.',
      });
      setBookings((prev) => prev.map((b) => (b._id === bookingId ? data.booking : b)));
      await refreshUser();
      const feeText =
        data.cancellationFee > 0
          ? ` Cancellation fee: ${formatPKR(data.cancellationFee)}.`
          : '';
      const refundText =
        data.refundAmount > 0
          ? ` Refunded ${formatPKR(data.refundAmount)} to Sahulat Wallet.`
          : '';
      setFeedback({
        type: 'ok',
        text: `Booking ${data.booking.trackingNumber} cancelled.${feeText}${refundText}`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractErrorMessage(err, 'Could not cancel booking.'),
      });
    } finally {
      setCancellingId(null);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewBooking) return;
    setSubmittingReview(true);
    setFeedback(null);
    try {
      const { data } = await api.post(`/bookings/${reviewBooking._id}/review`, {
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setBookings((prev) =>
        prev.map((b) =>
          b._id === reviewBooking._id
            ? { ...b, hasReview: true, reviewRating: data.reviewRating || reviewRating }
            : b
        )
      );
      setFeedback({
        type: 'ok',
        text: `Thank you! Your ${reviewRating}-star review for ${reviewBooking.trackingNumber} is live.`,
      });
      setReviewBooking(null);
      setReviewComment('');
      setReviewRating(5);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractErrorMessage(err, 'Could not submit review.'),
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <DashboardLayout
      title={t.myBookings}
      subtitle="Live Socket.IO booking tracking, immutable audit trail, and idempotent Sahulat Wallet checkout."
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
    >
      {feedback && (
        <div
          className={`mb-5 p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-3 mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {['All', 'Requested', 'Accepted', 'On the way', 'In Progress', 'Completed', 'Cancelled'].map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            )
          )}
        </div>
        <button
          type="button"
          onClick={fetchBookings}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 border border-slate-200 rounded-lg"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-8 bg-white border border-rose-200 rounded-xl text-center text-sm text-rose-700">
          {error}
        </div>
      ) : bookings.length === 0 ? (
        <div className="p-12 bg-white border border-slate-200 rounded-xl text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900">No bookings found</p>
          <p className="text-xs text-slate-500">
            Book a verified service from the Marketplace to see live tracking here.
          </p>
          <Link
            to="/marketplace"
            className="inline-block px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
          >
            Browse Marketplace
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const expanded = expandedId === booking._id;
            const canCancel = ['Requested', 'Accepted'].includes(booking.status);
            const canPay = booking.paymentStatus === 'Unpaid' && booking.status !== 'Cancelled';
            const canReview =
              booking.status === 'Completed' && Boolean(booking.provider) && !booking.hasReview;
            const hasReceipt =
              booking.paymentStatus === 'Paid' ||
              booking.paymentStatus === 'Refunded' ||
              booking.paymentStatus === 'Partially Refunded';

            return (
              <div
                key={booking._id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        to={`/bookings/${booking._id}`}
                        className="text-xs font-semibold font-mono-tabular text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 hover:bg-indigo-100"
                      >
                        {booking.trackingNumber}
                      </Link>
                      <StatusBadge status={booking.status} />
                      <span className="text-xs text-slate-500">
                        {booking.service?.category || booking.category} ·{' '}
                        {formatDateTime(booking.scheduledAt)}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-slate-900">
                      <Link to={`/bookings/${booking._id}`} className="hover:text-indigo-700">
                        {booking.service?.name || booking.service?.title}
                      </Link>
                    </h3>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        Provider:{' '}
                        <strong className="font-medium text-slate-800">
                          {booking.provider?.name || 'Awaiting Provider Match'}
                        </strong>
                        {booking.provider?.isVerified && (
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {booking.address}
                      </span>
                    </div>

                    {booking.status === 'Cancelled' &&
                      ((booking.cancellationFee || 0) > 0 || (booking.refundAmount || 0) > 0) && (
                        <p className="text-xs text-slate-500 font-mono-tabular">
                          Fee: {formatPKR(booking.cancellationFee || 0)} · Refunded:{' '}
                          {formatPKR(booking.refundAmount || 0)}
                        </p>
                      )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <div className="text-left lg:text-right mr-2">
                      <div className="text-base font-bold font-mono-tabular text-slate-900">
                        {formatPKR(booking.amount)}
                      </div>
                      <div
                        className={`text-xs font-medium ${
                          booking.paymentStatus === 'Paid'
                            ? 'text-emerald-700'
                            : booking.paymentStatus === 'Unpaid'
                            ? 'text-amber-700'
                            : 'text-indigo-700'
                        }`}
                      >
                        {booking.paymentStatus}
                      </div>
                    </div>

                    {canPay && (
                      <button
                        type="button"
                        onClick={() => handlePay(booking)}
                        disabled={payingId === booking._id}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>
                          {payingId === booking._id ? 'Processing...' : t.payWithWallet}
                        </span>
                      </button>
                    )}

                    {hasReceipt && (
                      <Link
                        to={`/receipt/${booking._id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>{t.viewReceipt}</span>
                      </Link>
                    )}

                    {canReview && (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewBooking(booking);
                          setReviewRating(5);
                          setReviewComment('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0"
                      >
                        <Star className="w-3.5 h-3.5 text-amber-500" />
                        <span>Rate Service</span>
                      </button>
                    )}

                    {booking.hasReview && typeof booking.reviewRating === 'number' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg font-mono-tabular whitespace-nowrap">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        {booking.reviewRating}/5 Rated
                      </span>
                    )}

                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => handleCancel(booking._id)}
                        disabled={cancellingId === booking._id}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{t.cancelBooking}</span>
                      </button>
                    )}

                    <Link
                      to={`/bookings/${booking._id}`}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <span>Details</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>

                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : booking._id)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <span>Timeline</span>
                      {expanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="px-5 py-4 bg-slate-50 border-t border-slate-200">
                    <BookingTimeline history={booking.statusHistory} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {reviewBooking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Rate Completed Service</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {reviewBooking.trackingNumber} · {reviewBooking.provider?.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewBooking(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Close review modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReview} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Your Rating
                </label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      className="p-1.5 rounded-lg hover:bg-amber-50 transition-colors"
                      aria-label={`Rate ${star} stars`}
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= reviewRating
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-xs font-mono-tabular font-semibold text-slate-700">
                    {reviewRating} / 5
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Review Comment (Optional)
                </label>
                <textarea
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Share punctuality, work quality, or helpfulness..."
                  maxLength={600}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReviewBooking(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                >
                  {submittingReview ? 'Submitting...' : 'Submit Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
