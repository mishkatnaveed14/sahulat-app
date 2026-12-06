import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  MapPin,
  ShieldCheck,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { StatusBadge } from '../components/StatusBadge';
import { BookingTimeline } from '../components/BookingTimeline';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { api, extractErrorMessage } from '../services/api';
import { formatDateTime, formatPKR } from '../utils/format';

const NEXT_PROVIDER_STATUS = {
  Requested: { next: 'Accepted', label: 'Accept Job' },
  Accepted: { next: 'On the way', label: 'Mark On the way' },
  'On the way': { next: 'In Progress', label: 'Start Work' },
  'In Progress': { next: 'Completed', label: 'Complete Job' },
};

function makeIdempotencyKey(bookingId) {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `sahulat-detail-pay-${bookingId}-${rand}`;
}

export function BookingDetailPage() {
  const { id } = useParams();
  const { user, updateLocalWallet, refreshUser } = useAuth();
  const { connected, adminEventTick, latestBookingUpdate } = useSocket();

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [busyAction, setBusyAction] = useState(false);
  const [idemKey, setIdemKey] = useState('');

  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const fetchDetail = useCallback(async (silent = false) => {
    if (!id) return;
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const { data } = await api.get(`/bookings/${id}`);
      setBooking(data.booking);
    } catch (err) {
      if (!silent) setError(extractErrorMessage(err, 'Unable to load booking details.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  useEffect(() => {
    if (adminEventTick > 0 && !connected) fetchDetail(true);
  }, [adminEventTick, connected, fetchDetail]);

  useEffect(() => {
    if (latestBookingUpdate && latestBookingUpdate._id === id) {
      setBooking(latestBookingUpdate);
    }
  }, [latestBookingUpdate, id]);

  const handlePay = async () => {
    if (!booking) return;
    const key = idemKey || makeIdempotencyKey(booking._id);
    if (!idemKey) setIdemKey(key);

    setBusyAction(true);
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
      if (data.booking) setBooking(data.booking);
      setFeedback({
        type: 'ok',
        text: data.idempotentReplay
          ? `Idempotent replay completed safely (${data.transaction?.receiptNumber}).`
          : `Paid ${formatPKR(booking.amount)}. Receipt ${data.transaction?.receiptNumber} issued.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractErrorMessage(err, 'Payment failed.'),
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleStatusUpdate = async (nextStatus, note) => {
    if (!booking) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      const { data } = await api.patch(`/bookings/${booking._id}/status`, {
        status: nextStatus,
        note,
      });
      setBooking(data.booking);
      await refreshUser();
      setFeedback({
        type: 'ok',
        text: `Booking updated to ${nextStatus}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractErrorMessage(err, 'Status update failed.'),
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!booking) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      const { data } = await api.post(`/bookings/${booking._id}/review`, {
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setBooking((prev) =>
        prev ? { ...prev, hasReview: true, reviewRating: data.reviewRating || reviewRating } : prev
      );
      setReviewModalOpen(false);
      setReviewComment('');
      setFeedback({ type: 'ok', text: `Submitted ${reviewRating}-star review.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractErrorMessage(err, 'Failed to submit review.'),
      });
    } finally {
      setBusyAction(false);
    }
  };

  const backPath =
    user?.role === 'Provider'
      ? '/provider'
      : user?.role === 'Admin'
      ? '/admin'
      : '/bookings';

  const trackUrl = booking
    ? `${window.location.origin}/track/${booking.trackingNumber}`
    : '';

  const isCustomer = user?.role === 'Customer';
  const isProvider = user?.role === 'Provider';
  const canCustomerPay =
    isCustomer && booking?.paymentStatus === 'Unpaid' && booking?.status !== 'Cancelled';
  const canCustomerCancel =
    isCustomer && ['Requested', 'Accepted'].includes(booking?.status);
  const canCustomerReview =
    isCustomer &&
    booking?.status === 'Completed' &&
    Boolean(booking?.provider) &&
    !booking?.hasReview;
  const nextProviderAction = isProvider ? NEXT_PROVIDER_STATUS[booking?.status] : null;
  const hasReceipt =
    booking?.paymentStatus === 'Paid' ||
    booking?.paymentStatus === 'Refunded' ||
    booking?.paymentStatus === 'Partially Refunded';

  return (
    <DashboardLayout
      title={booking ? `Booking ${booking.trackingNumber}` : 'Booking Details'}
      subtitle="Full booking metadata, Sahulat Wallet status, QR verification, and immutable audit trail."
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link
          to={backPath}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Bookings</span>
        </Link>
      </div>

      {feedback && (
        <div
          className={`mb-5 p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : error || !booking ? (
        <div className="p-8 bg-white border border-rose-200 rounded-xl text-center text-sm text-rose-700">
          {error || 'Booking not found.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs font-semibold font-mono-tabular text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                      {booking.trackingNumber}
                    </span>
                    <StatusBadge status={booking.status} />
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 mt-2">
                    {booking.service?.name || booking.service?.title}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {booking.service?.category || booking.category} ·{' '}
                    {booking.durationMinutes || 60} min · Scheduled{' '}
                    {formatDateTime(booking.scheduledAt)}
                  </p>
                </div>

                <div className="text-left sm:text-right">
                  <div className="text-2xl font-bold font-mono-tabular text-slate-900">
                    {formatPKR(booking.amount)}
                  </div>
                  <div className="text-xs font-medium text-slate-600 mt-0.5">
                    Payment: {booking.paymentStatus}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="font-semibold text-slate-500">Customer & Location</div>
                  <div className="text-sm font-semibold text-slate-900">
                    {booking.customer?.name}
                  </div>
                  <div className="text-slate-600 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>
                      {booking.address} ({booking.area})
                    </span>
                  </div>
                  {booking.notes && (
                    <div className="text-slate-500 pt-1">Note: {booking.notes}</div>
                  )}
                </div>

                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="font-semibold text-slate-500">Assigned Service Provider</div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <span>{booking.provider?.name || 'Awaiting Provider Match'}</span>
                    {booking.provider?.isVerified && (
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    )}
                  </div>
                  <div className="text-slate-600">
                    {booking.provider?.category || booking.category}
                  </div>
                  {booking.provider?.phone && (
                    <div className="text-slate-500 font-mono-tabular">{booking.provider.phone}</div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {canCustomerPay && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={handlePay}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Pay via Sahulat Wallet</span>
                  </button>
                )}

                {hasReceipt && (
                  <Link
                    to={`/receipt/${booking._id}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                  >
                    <FileCheck2 className="w-3.5 h-3.5" />
                    <span>View Official Receipt</span>
                  </Link>
                )}

                {canCustomerReview && (
                  <button
                    type="button"
                    onClick={() => setReviewModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100"
                  >
                    <Star className="w-3.5 h-3.5 text-amber-500" />
                    <span>Rate Service</span>
                  </button>
                )}

                {canCustomerCancel && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      handleStatusUpdate('Cancelled', 'Cancelled by customer from booking detail.')
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Cancel Booking</span>
                  </button>
                )}

                {nextProviderAction && (
                  <button
                    type="button"
                    disabled={busyAction || !user?.isVerified}
                    onClick={() =>
                      handleStatusUpdate(
                        nextProviderAction.next,
                        `Provider updated status to ${nextProviderAction.next}.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{nextProviderAction.label}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <BookingTimeline history={booking.statusHistory} />
            </div>
          </div>

          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col items-center text-center space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Public Tracking QR</h3>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <QRCodeSVG value={trackUrl} size={132} level="M" />
              </div>
              <Link
                to={`/track/${booking.trackingNumber}`}
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Open Public Tracking Page
              </Link>
              <p className="text-[11px] text-slate-500">
                Scanning opens a read-only tracking status page with customer address & phone
                redacted.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
              <h3 className="font-semibold text-slate-900">Cancellation Policy</h3>
              <p className="text-slate-600 leading-relaxed">
                Home Services cancelled less than 2 hours before the scheduled slot incur a PKR 200
                late cancellation fee. Health, Bills, and Tutoring bookings receive full refunds
                when cancelled before work begins.
              </p>
            </div>
          </div>
        </div>
      )}

      {reviewModalOpen && booking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Rate Completed Service</h2>
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReview} className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className="p-1.5 rounded-lg hover:bg-amber-50"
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

              <textarea
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share punctuality and service quality..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
              />

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setReviewModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
                >
                  Submit Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
