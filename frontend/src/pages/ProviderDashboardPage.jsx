import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileUp,
  MapPin,
  Plus,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { StatusBadge } from '../components/StatusBadge';
import { BookingTimeline } from '../components/BookingTimeline';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useLanguage } from '../context/LanguageContext';
import { api, extractErrorMessage } from '../services/api';
import { formatDateTime, formatPKR, VERIFICATION_STYLES } from '../utils/format';

const NEXT_STATUS_ACTION = {
  Requested: { next: 'Accepted', label: 'Accept Job' },
  Accepted: { next: 'On the way', label: 'Mark On the way' },
  'On the way': { next: 'In Progress', label: 'Start Work' },
  'In Progress': { next: 'Completed', label: 'Complete Job' },
};

const WEEK_DAYS = [
  { id: 0, label: 'Sun' },
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
];

export function ProviderDashboardPage() {
  const { user, refreshUser } = useAuth();
  const { connected, adminEventTick, latestNewBooking, latestBookingUpdate } = useSocket();
  const { t } = useLanguage();

  const [bookings, setBookings] = useState([]);
  const [catalogue, setCatalogue] = useState([]);
  const [myServices, setMyServices] = useState([]);
  const [totalEarnings, setTotalEarnings] = useState(0);
  const [thisMonthEarnings, setThisMonthEarnings] = useState(0);
  const [perServiceEarnings, setPerServiceEarnings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('jobs');

  const [selectedFiles, setSelectedFiles] = useState(null);
  const fileInputRef = useRef(null);
  const [uploadingDocs, setUploadingDocs] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [togglingServiceId, setTogglingServiceId] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [banner, setBanner] = useState(null);

  const [workingDays, setWorkingDays] = useState([1, 2, 3, 4, 5, 6]);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('21:00');
  const [isAcceptingBookings, setIsAcceptingBookings] = useState(true);
  const [savingAvailability, setSavingAvailability] = useState(false);

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues: {
      serviceId: '',
      price: 2000,
      areasText: user?.areasServed?.join(', ') || user?.area || '',
      durationMinutes: 60,
      customDescription: '',
    },
  });

  useEffect(() => {
    if (!user?.availability) return;
    setWorkingDays(user.availability.workingDays || [1, 2, 3, 4, 5, 6]);
    setStartTime(user.availability.startTime || '09:00');
    setEndTime(user.availability.endTime || '21:00');
    setIsAcceptingBookings(user.availability.isAcceptingBookings !== false);
  }, [user?.availability]);

  useEffect(() => {
    if (user?.areasServed?.length || user?.area) {
      setValue('areasText', user.areasServed?.join(', ') || user.area || '');
    }
  }, [user?.areasServed, user?.area, setValue]);

  const selectedServiceId = watch('serviceId');
  const selectedCatalogueItem = catalogue.find((c) => c._id === selectedServiceId) || null;

  const loadProviderWorkspace = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [bookingsRes, servicesRes, catalogueRes, earningsRes] = await Promise.all([
        api.get('/bookings'),
        api.get('/providers/me/services'),
        api.get('/providers/catalogue'),
        api.get('/providers/me/earnings'),
      ]);
      setBookings(bookingsRes.data.bookings || []);
      setMyServices(servicesRes.data.services || []);
      const catList = catalogueRes.data.catalogue || [];
      setCatalogue(catList);
      if (catList.length > 0 && !selectedServiceId) {
        setValue('serviceId', catList[0]._id);
        setValue('price', Math.round((catList[0].minPrice + catList[0].maxPrice) / 2));
        setValue('durationMinutes', catList[0].durationMinutes || 60);
      }
      setTotalEarnings(earningsRes.data.totalEarnings || 0);
      setThisMonthEarnings(earningsRes.data.thisMonthEarnings || 0);
      setPerServiceEarnings(earningsRes.data.perService || []);
    } catch (err) {
      setBanner({
        type: 'err',
        text: extractErrorMessage(err, 'Failed to load provider workspace data.'),
      });
    } finally {
      if (!silent) setLoading(false);
    }
  }, [selectedServiceId, setValue]);

  useEffect(() => {
    loadProviderWorkspace();
  }, [loadProviderWorkspace]);

  useEffect(() => {
    if (adminEventTick > 0 && !connected) loadProviderWorkspace(true);
  }, [adminEventTick, connected, loadProviderWorkspace]);

  useEffect(() => {
    if (!latestNewBooking) return;
    setBookings((prev) => {
      if (prev.some((b) => b._id === latestNewBooking._id)) return prev;
      return [latestNewBooking, ...prev];
    });
  }, [latestNewBooking]);

  useEffect(() => {
    if (!latestBookingUpdate) return;
    setBookings((prev) =>
      prev.map((b) => (b._id === latestBookingUpdate._id ? latestBookingUpdate : b))
    );
  }, [latestBookingUpdate]);

  const handleStatusChange = async (bookingId, nextStatus) => {
    setUpdatingId(bookingId);
    setBanner(null);
    try {
      const note =
        nextStatus === 'Cancelled'
          ? 'Cancelled by provider due to schedule unavailability.'
          : `Provider updated job status to ${nextStatus}.`;
      const { data } = await api.patch(`/bookings/${bookingId}/status`, {
        status: nextStatus,
        note,
      });
      setBookings((prev) => prev.map((b) => (b._id === bookingId ? data.booking : b)));
      if (nextStatus === 'Completed') {
        await refreshUser();
        await loadProviderWorkspace();
      }
      setBanner({
        type: 'ok',
        text: `${data.booking.trackingNumber} updated to ${nextStatus}.`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: extractErrorMessage(err, 'Failed to update job status.'),
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleUploadDocuments = async (e) => {
    e.preventDefault();
    if (!selectedFiles || selectedFiles.length === 0) {
      setBanner({ type: 'err', text: 'Select at least one CNIC or certificate file.' });
      return;
    }
    setUploadingDocs(true);
    setBanner(null);
    try {
      const formData = new FormData();
      Array.from(selectedFiles).forEach((file) => formData.append('documents', file));
      const { data } = await api.post('/providers/documents', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await refreshUser();
      setSelectedFiles(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setBanner({ type: 'ok', text: data.message });
    } catch (err) {
      setBanner({
        type: 'err',
        text: extractErrorMessage(err, 'Document upload failed.'),
      });
    } finally {
      setUploadingDocs(false);
    }
  };

  const handleCreateService = async (values) => {
    setBanner(null);
    try {
      const areasServed = values.areasText
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean);
      const { data } = await api.post('/providers/services', {
        serviceId: values.serviceId,
        price: Number(values.price),
        areasServed,
        durationMinutes: Number(values.durationMinutes),
        customDescription: values.customDescription,
      });
      setMyServices((prev) => {
        const filtered = prev.filter((s) => s._id !== data.service._id);
        return [data.service, ...filtered];
      });
      reset({
        ...values,
        customDescription: '',
      });
      setBanner({ type: 'ok', text: `Offering "${data.service.title}" saved.` });
    } catch (err) {
      setBanner({
        type: 'err',
        text: extractErrorMessage(err, 'Could not publish service offering.'),
      });
    }
  };

  const handleToggleOfferingActive = async (svc) => {
    setTogglingServiceId(svc._id);
    setBanner(null);
    try {
      const { data } = await api.patch(`/providers/services/${svc._id}`, {
        isActive: !svc.isActive,
      });
      setMyServices((prev) => prev.map((item) => (item._id === svc._id ? data.service : item)));
      setBanner({
        type: 'ok',
        text: `"${svc.title}" is now ${data.service.isActive ? 'Active' : 'Paused'}.`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: extractErrorMessage(err, 'Could not update offering status.'),
      });
    } finally {
      setTogglingServiceId(null);
    }
  };

  const handleToggleDay = (dayId) => {
    setWorkingDays((prev) => {
      if (prev.includes(dayId)) {
        return prev.length > 1 ? prev.filter((d) => d !== dayId) : prev;
      }
      return [...prev, dayId].sort((a, b) => a - b);
    });
  };

  const handleSaveAvailability = async (e) => {
    e.preventDefault();
    setSavingAvailability(true);
    setBanner(null);
    try {
      await api.patch('/providers/me/availability', {
        workingDays,
        startTime,
        endTime,
        isAcceptingBookings,
      });
      await refreshUser();
      setBanner({ type: 'ok', text: 'Availability schedule saved and enforced for bookings.' });
    } catch (err) {
      setBanner({
        type: 'err',
        text: extractErrorMessage(err, 'Could not save availability schedule.'),
      });
    } finally {
      setSavingAvailability(false);
    }
  };

  if (!user) return null;

  const verStyle = VERIFICATION_STYLES[user.verificationStatus || 'Pending'];
  const incomingRequests = bookings.filter((b) => b.status === 'Requested');
  const activeJobs = bookings.filter((b) =>
    ['Accepted', 'On the way', 'In Progress'].includes(b.status)
  );

  return (
    <DashboardLayout
      title={t.providerPortal}
      subtitle="Manage onboarding documents, real-time job alerts, availability calendar, and earnings."
    >
      <div
        className={`mb-6 p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${verStyle.bg} ${verStyle.border}`}
      >
        <div className="flex items-start gap-3">
          {user.isVerified ? (
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className={`w-5 h-5 shrink-0 mt-0.5 ${verStyle.text}`} />
          )}
          <div>
            <div className={`text-sm font-semibold ${verStyle.text}`}>
              Verification Status: {user.verificationStatus}
              {user.isVerified && ' · Verified Badge Active'}
            </div>
            <p className="text-xs text-slate-700 mt-0.5">
              {user.verificationNote ||
                (user.isVerified
                  ? 'Customers can view your Verified badge and book your services.'
                  : 'Upload your CNIC and trade/medical certificate so Admin can verify your account.')}
            </p>
          </div>
        </div>
        {!user.isVerified && (
          <button
            type="button"
            onClick={() => setActiveTab('verification')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 whitespace-nowrap shrink-0"
          >
            Upload Documents
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Incoming Alerts</span>
          <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">
            {incomingRequests.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Active Jobs</span>
          <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">
            {activeJobs.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">This Month Earnings</span>
          <div className="text-2xl font-bold font-mono-tabular text-indigo-700 mt-1">
            {formatPKR(thisMonthEarnings)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500 flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5 text-emerald-600" />
            Total Earnings
          </span>
          <div className="text-2xl font-bold font-mono-tabular text-emerald-700 mt-1">
            {formatPKR(totalEarnings)}
          </div>
        </div>
      </div>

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
            Close
          </button>
        </div>
      )}

      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
        {[
          { id: 'jobs', label: `Jobs Board (${bookings.length})` },
          { id: 'services', label: `My Services (${myServices.length})` },
          { id: 'availability', label: 'Availability' },
          { id: 'verification', label: `Onboarding Docs (${(user.documents || []).length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'jobs' && (
        <div className="space-y-4">
          {loading ? (
            <div className="h-40 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ) : bookings.length === 0 ? (
            <div className="p-10 bg-white border border-slate-200 rounded-xl text-center text-sm text-slate-500">
              No job requests assigned yet. Ensure your account is verified and services are
              published.
            </div>
          ) : (
            bookings.map((b) => {
              const nextAction = NEXT_STATUS_ACTION[b.status];
              const canDecline =
                Boolean(b.provider) && ['Requested', 'Accepted', 'On the way'].includes(b.status);
              const expanded = expandedId === b._id;

              return (
                <div
                  key={b._id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                >
                  <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                          to={`/bookings/${b._id}`}
                          className="text-xs font-semibold font-mono-tabular text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 hover:bg-indigo-100"
                        >
                          {b.trackingNumber}
                        </Link>
                        <StatusBadge status={b.status} />
                        {b.isOpenRequest && (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                            Open Area Request
                          </span>
                        )}
                        <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {formatDateTime(b.scheduledAt)}
                        </span>
                      </div>

                      <h3 className="text-base font-semibold text-slate-900">
                        <Link to={`/bookings/${b._id}`} className="hover:text-indigo-700">
                          {b.service?.name || b.service?.title}
                        </Link>
                      </h3>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span>
                          Customer: <strong className="text-slate-800">{b.customer?.name}</strong>
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          {b.address} ({b.area})
                        </span>
                      </div>
                      {b.notes && <p className="text-xs text-slate-500">Note: {b.notes}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <div className="text-right mr-2">
                        <div className="text-sm font-bold font-mono-tabular text-slate-900">
                          {formatPKR(b.amount)}
                        </div>
                        <div className="text-[11px] text-slate-500">{b.paymentStatus}</div>
                      </div>

                      {nextAction && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(b._id, nextAction.next)}
                          disabled={updatingId === b._id || !user.isVerified}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{nextAction.label}</span>
                        </button>
                      )}

                      {canDecline && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(b._id, 'Cancelled')}
                          disabled={updatingId === b._id}
                          className="px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      )}

                      <Link
                        to={`/bookings/${b._id}`}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                      >
                        <span>Details</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>

                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : b._id)}
                        className="px-3 py-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100"
                      >
                        {expanded ? 'Hide Trail' : 'Audit Trail'}
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="px-5 py-4 bg-slate-50 border-t border-slate-200">
                      <BookingTimeline history={b.statusHistory} />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {activeTab === 'services' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSubmit(handleCreateService)}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit"
          >
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-indigo-600" />
              Offer Catalogue Service
            </h2>

            {catalogue.length === 0 ? (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                No catalogue services exist in MongoDB yet. An Admin must create services in the
                Admin Console first.
              </p>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Sahulat Service Catalogue
                  </label>
                  <select
                    {...register('serviceId', { required: 'Select a catalogue service' })}
                    onChange={(e) => {
                      const chosen = catalogue.find((c) => c._id === e.target.value);
                      setValue('serviceId', e.target.value);
                      if (chosen) {
                        setValue('price', Math.round((chosen.minPrice + chosen.maxPrice) / 2));
                        setValue('durationMinutes', chosen.durationMinutes || 60);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {catalogue.map((c) => (
                      <option key={c._id} value={c._id}>
                        [{c.category}] {c.name}
                      </option>
                    ))}
                  </select>
                  {selectedCatalogueItem && (
                    <p className="mt-1 text-[11px] text-slate-500 font-mono-tabular">
                      Allowed price range: {formatPKR(selectedCatalogueItem.minPrice)} –{' '}
                      {formatPKR(selectedCatalogueItem.maxPrice)}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Your Price (PKR)
                    </label>
                    <input
                      type="number"
                      min={selectedCatalogueItem?.minPrice || 50}
                      max={selectedCatalogueItem?.maxPrice || 100000}
                      {...register('price', {
                        required: 'Price is required',
                        min: {
                          value: selectedCatalogueItem?.minPrice || 50,
                          message: `Min ${selectedCatalogueItem?.minPrice || 50}`,
                        },
                        max: {
                          value: selectedCatalogueItem?.maxPrice || 100000,
                          message: `Max ${selectedCatalogueItem?.maxPrice || 100000}`,
                        },
                      })}
                      className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                    />
                    {errors.price && (
                      <p className="text-xs text-rose-600 mt-1">{errors.price.message}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Duration (min)
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={480}
                      {...register('durationMinutes', { required: true, min: 15 })}
                      className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Areas Served (comma-separated)
                  </label>
                  <input
                    type="text"
                    placeholder="Gulshan-e-Iqbal, Karachi, DHA Phase 6, Karachi"
                    {...register('areasText', { required: 'At least one area is required' })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Custom Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Tools, warranty, or visit details..."
                    {...register('customDescription')}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
                >
                  Publish Offering
                </button>
              </>
            )}
          </form>

          <div className="lg:col-span-2 space-y-4">
            <div className="space-y-3">
              {myServices.length === 0 ? (
                <div className="p-8 bg-white border border-slate-200 rounded-xl text-center text-xs text-slate-500">
                  You have not published any service offerings yet.
                </div>
              ) : (
                myServices.map((svc) => (
                  <div
                    key={svc._id}
                    className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500">
                        {svc.category} · {(svc.areasServed || [svc.area]).join(', ')}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 mt-0.5">{svc.title}</h3>
                      <p className="text-xs text-slate-600 mt-1">{svc.description}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="text-sm font-bold font-mono-tabular text-slate-900">
                          {formatPKR(svc.price)}
                        </div>
                        <div className="text-xs text-slate-500">{svc.durationMinutes} min</div>
                      </div>
                      <button
                        type="button"
                        disabled={togglingServiceId === svc._id}
                        onClick={() => handleToggleOfferingActive(svc)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          svc.isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                        }`}
                      >
                        {svc.isActive ? 'Active' : 'Paused'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {perServiceEarnings.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <h3 className="text-xs font-semibold text-slate-900 mb-3">
                  Earnings Breakdown by Service
                </h3>
                <div className="divide-y divide-slate-100 text-xs">
                  {perServiceEarnings.map((row) => (
                    <div key={row.service} className="py-2 flex items-center justify-between">
                      <span className="text-slate-700">
                        {row.service} ({row.count} jobs)
                      </span>
                      <span className="font-mono-tabular font-semibold text-emerald-700">
                        {formatPKR(row.totalAmount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'availability' && (
        <form
          onSubmit={handleSaveAvailability}
          className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-5"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Provider Availability Calendar & Conflict Prevention
              </h2>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isAcceptingBookings}
                onChange={(e) => setIsAcceptingBookings(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Accepting New Bookings</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">
              Working Days
            </label>
            <div className="flex flex-wrap gap-2">
              {WEEK_DAYS.map((day) => {
                const selected = workingDays.includes(day.id);
                return (
                  <button
                    key={day.id}
                    type="button"
                    onClick={() => handleToggleDay(day.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                      selected
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Daily Start Time
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Daily End Time
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <p className="text-xs text-slate-500">
            Customers will only be able to book slots inside these working days/hours, and
            overlapping appointments are automatically rejected.
          </p>

          <button
            type="submit"
            disabled={savingAvailability}
            className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
          >
            {savingAvailability ? 'Saving Schedule...' : 'Save Availability'}
          </button>
        </form>
      )}

      {activeTab === 'verification' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleUploadDocuments}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <FileUp className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Submit CNIC & Trade / Medical Certificates
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Upload up to 5 files (JPG, PNG, WebP, or PDF, max 5 MB each). Files are stored via
              Cloudinary or secure server storage for Admin review.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              onChange={(e) => setSelectedFiles(e.target.files)}
              className="block w-full text-xs text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border file:border-slate-200 file:text-xs file:font-semibold file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
            />
            <button
              type="submit"
              disabled={uploadingDocs}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              {uploadingDocs ? 'Uploading...' : 'Submit for Verification'}
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Submitted Documents ({(user.documents || []).length})
            </h3>
            {(user.documents || []).length === 0 ? (
              <p className="text-xs text-slate-500">No documents uploaded yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {(user.documents || []).map((doc) => (
                  <li
                    key={doc._id || doc.name}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="font-medium text-slate-800 truncate">{doc.name}</span>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono-tabular text-slate-400">
                        {formatDateTime(doc.uploadedAt)}
                      </span>
                      {doc.url && !doc.url.startsWith('data:') && (
                        <a
                          href={doc.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700 font-medium"
                        >
                          View <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
