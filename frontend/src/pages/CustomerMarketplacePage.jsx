import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  GraduationCap,
  MapPin,
  Receipt,
  ShieldCheck,
  Star,
  Stethoscope,
  Wrench,
  X,
} from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { BookingModal } from '../components/BookingModal';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { api, extractErrorMessage } from '../services/api';
import { formatDateTime, formatPKR } from '../utils/format';
import { useGsapEntrance } from '../hooks/useGsapEntrance';

function getCategoryIcon(category) {
  const lower = String(category || '').toLowerCase();
  if (lower.includes('health') || lower.includes('doctor')) {
    return <Stethoscope className="w-4 h-4 text-emerald-600" />;
  }
  if (lower.includes('bill')) {
    return <Receipt className="w-4 h-4 text-amber-600" />;
  }
  if (lower.includes('tutor') || lower.includes('edu')) {
    return <GraduationCap className="w-4 h-4 text-blue-600" />;
  }
  return <Wrench className="w-4 h-4 text-indigo-600" />;
}

export function CustomerMarketplacePage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [services, setServices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [areas, setAreas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [category, setCategory] = useState('All');
  const [area, setArea] = useState('All');
  const [verifiedOnly, setVerifiedOnly] = useState(true);
  const [sortBy, setSortBy] = useState('newest');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedService, setSelectedService] = useState(null);
  const [bookingBanner, setBookingBanner] = useState('');

  const [reviewsProvider, setReviewsProvider] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  const gridRef = useGsapEntrance([services.length, category]);

  useEffect(() => {
    (async () => {
      try {
        const [catRes, areaRes] = await Promise.all([
          api.get('/meta/categories'),
          api.get('/meta/areas'),
        ]);
        setCategories(catRes.data.categories || []);
        setAreas(areaRes.data.areas || []);
      } catch {
        return;
      }
    })();
  }, []);

  const fetchServices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/providers/services', {
        params: {
          category: category === 'All' ? undefined : category,
          area: area === 'All' ? undefined : area,
          search: searchQuery.trim() || undefined,
          verifiedOnly: verifiedOnly ? 'true' : 'false',
          sort: sortBy,
        },
      });
      setServices(data.services || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load services.'));
    } finally {
      setLoading(false);
    }
  }, [category, area, searchQuery, verifiedOnly, sortBy]);

  useEffect(() => {
    fetchServices();
  }, [fetchServices]);

  const openReviewsModal = async (svc) => {
    if (!svc.provider?._id) return;
    setReviewsProvider({
      id: svc.provider._id,
      name: svc.provider.name,
      ratingAverage: svc.provider.ratingAverage || 0,
      ratingCount: svc.provider.ratingCount || 0,
    });
    setReviews([]);
    setLoadingReviews(true);
    try {
      const { data } = await api.get(`/providers/${svc.provider._id}/reviews`);
      setReviews(data.reviews || []);
      setReviewsProvider((prev) =>
        prev
          ? {
              ...prev,
              ratingAverage: data.ratingAverage ?? prev.ratingAverage,
              ratingCount: data.ratingCount ?? prev.ratingCount,
            }
          : prev
      );
    } catch {
      setReviews([]);
    } finally {
      setLoadingReviews(false);
    }
  };

  const handleBookingSuccess = (trackingNumber) => {
    setSelectedService(null);
    setBookingBanner(
      `Booking ${trackingNumber} created! Track status or pay via Sahulat Wallet.`
    );
  };

  return (
    <DashboardLayout
      title={t.marketplace}
      subtitle="Browse Admin-verified providers dynamically loaded from the Sahulat service catalogue."
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
    >
      {bookingBanner && (
        <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-emerald-800 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{bookingBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/bookings')}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap"
          >
            Go to My Bookings
          </button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {['All', ...categories].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                category === cat
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={area}
            onChange={(e) => setArea(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
            aria-label="Filter by area"
          >
            <option value="All">All Areas</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
            aria-label="Sort services"
          >
            <option value="newest">Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating_desc">Highest Rated</option>
          </select>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Verified Providers Only</span>
          </label>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              className="h-56 bg-white border border-slate-200 rounded-xl p-5 animate-pulse flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="h-4 w-28 bg-slate-200 rounded" />
                <div className="h-5 w-3/4 bg-slate-200 rounded" />
                <div className="h-3 w-full bg-slate-100 rounded" />
              </div>
              <div className="h-9 w-full bg-slate-100 rounded-lg" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="p-8 bg-white border border-rose-200 rounded-xl text-center space-y-3">
          <p className="text-sm text-rose-700">{error}</p>
          <button
            type="button"
            onClick={fetchServices}
            className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg"
          >
            Retry
          </button>
        </div>
      ) : services.length === 0 ? (
        <div className="p-12 bg-white border border-slate-200 rounded-xl text-center space-y-2">
          <p className="text-sm font-semibold text-slate-900">No services found</p>
          <p className="text-xs text-slate-500">
            No active offerings match your filters, or no verified providers have published services
            to MongoDB yet.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('All');
              setArea('All');
              setSearchQuery('');
            }}
            className="mt-2 px-4 py-2 text-xs font-medium text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div ref={gridRef} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {services.map((svc) => {
            const isPaused = svc.provider?.availability?.isAcceptingBookings === false;
            const canBook = Boolean(svc.provider?.isVerified) && !isPaused;
            const ratingAvg = svc.provider?.ratingAverage || 0;
            const ratingCount = svc.provider?.ratingCount || 0;

            return (
              <div
                key={svc._id}
                data-gsap-item
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-slate-300 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2.5">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                      {getCategoryIcon(svc.category)}
                      {svc.category}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-tabular">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {svc.durationMinutes} min
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-slate-900 leading-snug">
                    {svc.title}
                  </h3>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed line-clamp-2">
                    {svc.description}
                  </p>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-medium text-slate-800 truncate">
                        <span>{svc.provider?.name || 'Provider'}</span>
                        {svc.provider?.isVerified && (
                          <span
                            title={t.verifiedProvider}
                            className="inline-flex items-center gap-0.5 text-emerald-700"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            <span>Verified</span>
                          </span>
                        )}
                        {ratingAvg > 0 && (
                          <button
                            type="button"
                            onClick={() => openReviewsModal(svc)}
                            className="inline-flex items-center gap-0.5 text-amber-600 hover:text-amber-700 font-mono-tabular underline decoration-amber-300"
                            title="View provider reviews"
                          >
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {ratingAvg.toFixed(1)} ({ratingCount})
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-slate-500 mt-0.5 truncate">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>
                          {svc.areasServed && svc.areasServed.length > 0
                            ? svc.areasServed.join(' · ')
                            : svc.area}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <span className="block text-[11px] text-slate-400">Provider Rate</span>
                    <span className="text-base font-bold font-mono-tabular text-slate-900">
                      {formatPKR(svc.price)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedService(svc)}
                    disabled={!canBook}
                    className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500 transition-colors whitespace-nowrap shrink-0"
                  >
                    {!svc.provider?.isVerified
                      ? 'Unverified'
                      : isPaused
                      ? 'Paused'
                      : t.bookService}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BookingModal
        service={selectedService}
        defaultArea={user?.area}
        onClose={() => setSelectedService(null)}
        onSuccess={handleBookingSuccess}
      />

      {reviewsProvider && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Reviews — {reviewsProvider.name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1 font-mono-tabular">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  <span>
                    {reviewsProvider.ratingAverage.toFixed(1)} average (
                    {reviewsProvider.ratingCount} reviews)
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewsProvider(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Close reviews"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-3">
              {loadingReviews ? (
                <p className="text-xs text-slate-500 text-center py-6">Loading reviews...</p>
              ) : reviews.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No written reviews yet for this provider.
                </p>
              ) : (
                reviews.map((rev) => (
                  <div
                    key={rev._id}
                    className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">
                        {rev.customer?.name || 'Verified Customer'}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-tabular text-amber-600 font-semibold">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        {rev.rating}/5
                      </span>
                    </div>
                    {rev.comment && <p className="text-xs text-slate-700">{rev.comment}</p>}
                    <div className="text-[11px] text-slate-400 flex items-center justify-between">
                      <span>{rev.service?.name || rev.service?.title || 'Service'}</span>
                      <span>{formatDateTime(rev.createdAt)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
