import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Printer, ShieldCheck } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { StatusBadge } from '../components/StatusBadge';
import { BookingTimeline } from '../components/BookingTimeline';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { formatDateTime, formatPKR } from '../utils/format';

export function ReceiptPage() {
  const { user } = useAuth();
  const { bookingId } = useParams();
  const [booking, setBooking] = useState(null);
  const [transaction, setTransaction] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!bookingId) return;
    (async () => {
      setLoading(true);
      try {
        const { data } = await api.get(`/wallet/receipt/${bookingId}`);
        setBooking(data.booking);
        setTransaction(data.transaction);
      } catch (err) {
        setError(extractErrorMessage(err, 'Unable to load receipt.'));
      } finally {
        setLoading(false);
      }
    })();
  }, [bookingId]);

  const trackUrl = booking
    ? `${window.location.origin}/track/${booking.trackingNumber}`
    : '';
  const backPath =
    user?.role === 'Provider'
      ? '/provider'
      : user?.role === 'Admin'
      ? '/admin'
      : '/bookings';

  return (
    <DashboardLayout
      title="Booking Receipt"
      subtitle="Official Sahulat Wallet receipt and verifiable public tracking QR."
    >
      <div className="mb-4 flex items-center justify-between gap-3 no-print">
        <Link
          to={backPath}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Workspace</span>
        </Link>
        {booking && (
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Receipt</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : error || !booking ? (
        <div className="p-8 bg-white border border-rose-200 rounded-xl text-center text-sm text-rose-700">
          {error || 'Receipt not found.'}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-3xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-slate-200">
            <div>
              <div className="text-xs font-semibold text-indigo-600 uppercase tracking-wider">
                Sahulat Official Receipt
              </div>
              <h2 className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">
                {booking.trackingNumber}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StatusBadge status={booking.status} />
                <span
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
                    booking.paymentStatus === 'Paid'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {booking.paymentStatus}
                </span>
              </div>
            </div>

            <div className="flex flex-col items-center p-3 bg-slate-50 border border-slate-200 rounded-xl shrink-0">
              <QRCodeSVG value={trackUrl} size={96} level="M" />
              <Link
                to={`/track/${booking.trackingNumber}`}
                className="mt-2 text-[11px] font-medium text-indigo-600 hover:underline"
              >
                Public Track Link
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-500">Customer</div>
              <div className="text-sm font-semibold text-slate-900">{booking.customer.name}</div>
              <div className="text-slate-600">{booking.customer.email}</div>
              <div className="text-slate-600">{booking.address}</div>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-slate-500">Service Provider</div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <span>{booking.provider?.name || 'Pending Assignment'}</span>
                {booking.provider?.isVerified && (
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                )}
              </div>
              <div className="text-slate-600">
                {booking.provider?.category || booking.category} · {booking.area}
              </div>
              <div className="text-slate-600">Scheduled: {formatDateTime(booking.scheduledAt)}</div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Service Item</span>
              <span>Amount</span>
            </div>
            <div className="px-4 py-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {booking.service?.name || booking.service?.title}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {booking.service?.category || booking.category} ·{' '}
                  {booking.service?.durationMinutes || booking.durationMinutes} min
                </div>
              </div>
              <div className="text-base font-bold font-mono-tabular text-slate-900">
                {formatPKR(booking.amount)}
              </div>
            </div>
            {transaction && (
              <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-600 font-mono-tabular">
                <div>Receipt: {transaction.receiptNumber}</div>
                <div>Paid: {formatDateTime(transaction.createdAt)}</div>
                <div className="truncate">Key: {transaction.idempotencyKey}</div>
              </div>
            )}
          </div>

          <div className="pt-2">
            <BookingTimeline history={booking.statusHistory} />
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
