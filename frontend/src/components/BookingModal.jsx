import React, { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { AlertTriangle, Calendar, Clock, MapPin, ShieldCheck, X } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { formatDateTime, formatPKR } from '../utils/format';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function computeDefaultLocalDateTime(availability) {
  const candidate = new Date(Date.now() + 2 * 3600 * 1000);
  if (availability?.startTime) {
    const [sh, sm] = availability.startTime.split(':').map(Number);
    const [eh, em] = (availability.endTime || '23:59').split(':').map(Number);
    const mins = candidate.getHours() * 60 + candidate.getMinutes();
    if (mins < sh * 60 + sm || mins > eh * 60 + em) {
      candidate.setDate(candidate.getDate() + 1);
      candidate.setHours(sh, sm, 0, 0);
    }
  }
  if (availability?.workingDays && availability.workingDays.length > 0) {
    for (let i = 0; i < 7; i += 1) {
      if (availability.workingDays.includes(candidate.getDay())) break;
      candidate.setDate(candidate.getDate() + 1);
    }
  }
  return new Date(candidate.getTime() - candidate.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export function BookingModal({ service, defaultArea, onClose, onSuccess }) {
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [availability, setAvailability] = useState(null);
  const [busySlots, setBusySlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const servedAreas = useMemo(
    () =>
      service?.areasServed && service.areasServed.length > 0
        ? service.areasServed
        : service?.area
        ? [service.area]
        : defaultArea
        ? [defaultArea]
        : [],
    [service, defaultArea]
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm({
    defaultValues: {
      scheduledAt: '',
      area: servedAreas[0] || '',
      address: defaultArea ? `Street 4, ${defaultArea}` : '',
      notes: '',
    },
  });

  useEffect(() => {
    if (!service) return;
    const initialArea =
      service.areasServed?.find((a) => a === defaultArea) ||
      service.areasServed?.[0] ||
      service.area ||
      defaultArea ||
      '';
    const initialAvail = service.provider?.availability || null;
    setAvailability(initialAvail);
    setBusySlots([]);
    reset({
      scheduledAt: computeDefaultLocalDateTime(initialAvail || undefined),
      area: initialArea,
      address: initialArea ? `Street 4, ${initialArea}` : '',
      notes: '',
    });
    setServerError('');

    if (service.provider?._id) {
      let active = true;
      setLoadingSlots(true);
      api
        .get(`/providers/${service.provider._id}/busy-slots`)
        .then(({ data }) => {
          if (!active) return;
          if (data.availability) setAvailability(data.availability);
          setBusySlots(data.busySlots || []);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoadingSlots(false);
        });
      return () => {
        active = false;
      };
    }
  }, [service, defaultArea, reset]);

  const watchedScheduledAt = watch('scheduledAt');

  const scheduleIssue = useMemo(() => {
    if (!service || !watchedScheduledAt) return '';
    const parsed = new Date(watchedScheduledAt);
    if (Number.isNaN(parsed.getTime())) return 'Select a valid date and time.';
    if (parsed.getTime() <= Date.now()) return 'Selected slot must be in the future.';

    if (availability) {
      if (availability.isAcceptingBookings === false) {
        return 'This provider is currently paused and not accepting new bookings.';
      }
      if (
        Array.isArray(availability.workingDays) &&
        availability.workingDays.length > 0 &&
        !availability.workingDays.includes(parsed.getDay())
      ) {
        return `Provider is unavailable on ${DAY_LABELS[parsed.getDay()]}. Available days: ${availability.workingDays
          .map((d) => DAY_LABELS[d])
          .join(', ')}.`;
      }
      if (availability.startTime && availability.endTime) {
        const [sh, sm] = availability.startTime.split(':').map(Number);
        const [eh, em] = availability.endTime.split(':').map(Number);
        const mins = parsed.getHours() * 60 + parsed.getMinutes();
        if (mins < sh * 60 + sm || mins > eh * 60 + em) {
          return `Provider working hours are ${availability.startTime} – ${availability.endTime}.`;
        }
      }
    }

    const durMs = Math.max(15, service.durationMinutes || 60) * 60 * 1000;
    const reqStart = parsed.getTime();
    const reqEnd = reqStart + durMs;
    const conflict = busySlots.find((slot) => {
      const sStart = new Date(slot.start).getTime();
      const sEnd = new Date(slot.end).getTime();
      return reqStart < sEnd && reqEnd > sStart;
    });

    if (conflict) {
      return `Time slot conflicts with an existing booking (${formatDateTime(conflict.start)}). Choose another time.`;
    }
    return '';
  }, [service, watchedScheduledAt, availability, busySlots]);

  if (!service) return null;

  const onSubmit = async (values) => {
    if (scheduleIssue) {
      setServerError(scheduleIssue);
      return;
    }
    setSubmitting(true);
    setServerError('');
    try {
      const { data } = await api.post('/bookings', {
        providerServiceId: service.providerServiceId || service._id,
        area: values.area,
        scheduledAt: values.scheduledAt,
        address: values.address,
        notes: values.notes,
      });
      onSuccess(data.booking?.trackingNumber || '');
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Could not place booking.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <div>
            <h2 id="booking-modal-title" className="text-base font-semibold text-slate-900">
              Confirm Service Booking
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {service.category} · {servedAreas.join(', ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4 overflow-y-auto">
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">{service.title}</h3>
              <div className="mt-1 flex items-center gap-2 text-xs text-slate-600">
                <span>{service.provider?.name}</span>
                {service.provider?.isVerified && (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verified
                  </span>
                )}
              </div>
              {availability && (
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-400" />
                    Hours: {availability.startTime}–{availability.endTime}
                  </span>
                  <span>
                    Days: {(availability.workingDays || []).map((d) => DAY_LABELS[d]).join(', ')}
                  </span>
                </div>
              )}
            </div>
            <div className="text-right shrink-0">
              <div className="text-sm font-semibold font-mono-tabular text-slate-900">
                {formatPKR(service.price)}
              </div>
              <div className="text-xs text-slate-500">{service.durationMinutes} min</div>
            </div>
          </div>

          {!loadingSlots && busySlots.length > 0 && (
            <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-900">
              <div className="font-semibold mb-1">Provider Busy Slots (Conflict Protected)</div>
              <div className="flex flex-wrap gap-1.5">
                {busySlots.slice(0, 4).map((slot, idx) => (
                  <span
                    key={`${slot.start}-${idx}`}
                    className="px-2 py-0.5 rounded bg-white border border-amber-200 text-[11px] font-mono-tabular"
                  >
                    {formatDateTime(slot.start)} ({slot.durationMinutes}m)
                  </span>
                ))}
              </div>
            </div>
          )}

          {(scheduleIssue || serverError) && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{serverError || scheduleIssue}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  Preferred Date & Time
                </span>
              </label>
              <input
                type="datetime-local"
                {...register('scheduledAt', { required: 'Please select a date and time' })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
              />
              {errors.scheduledAt && (
                <p className="mt-1 text-xs text-rose-600">{errors.scheduledAt.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Service Area
              </label>
              <select
                {...register('area', { required: 'Select service area' })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
              >
                {servedAreas.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                Complete House / Flat Address
              </span>
            </label>
            <input
              type="text"
              placeholder="e.g. House 14-B, Block 13-D, Gulshan-e-Iqbal"
              {...register('address', {
                required: 'Address is required',
                minLength: { value: 6, message: 'Enter complete street address' },
              })}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
            />
            {errors.address && (
              <p className="mt-1 text-xs text-rose-600">{errors.address.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Instructions for Provider (Optional)
            </label>
            <textarea
              rows={2}
              placeholder="Gate code, floor number, or issue details..."
              {...register('notes')}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || Boolean(scheduleIssue)}
              className="px-5 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {submitting ? 'Confirming...' : 'Confirm Booking'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
