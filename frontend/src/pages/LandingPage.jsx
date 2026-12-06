import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
  Star,
  Wallet,
} from 'lucide-react';
import { SahulatLogo } from '../assets/SahulatLogo';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { formatPKR } from '../utils/format';
import heroHomeImg from '../assets/images/sahulat_hero_home.jpg';
import healthVisitImg from '../assets/images/sahulat_health_visit.jpg';
import tutoringDeskImg from '../assets/images/sahulat_tutoring_desk.jpg';
import billsConciergeImg from '../assets/images/sahulat_bills_concierge.jpg';

const CATEGORY_SHOWCASE = [
  {
    name: 'Home Services',
    urdu: 'گھریلو خدمات',
    description:
      'AC maintenance, electrical diagnostics, plumbing repairs, and certified home appliance servicing.',
    image: heroHomeImg,
  },
  {
    name: 'Health',
    urdu: 'صحت اور معائنہ',
    description:
      'Home physician consultations, nursing care, and scheduled vital checkups with verified practitioners.',
    image: healthVisitImg,
  },
  {
    name: 'Bills',
    urdu: 'بلوں کی ادائیگی',
    description:
      'Guided utility bill handling, meter verification errands, and documented digital receipts.',
    image: billsConciergeImg,
  },
  {
    name: 'Tutoring',
    urdu: 'تعلیمی رہنمائی',
    description:
      'One-on-one home tutoring across mathematics, sciences, O/A Levels, and Urdu or English coaching.',
    image: tutoringDeskImg,
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [trackingInput, setTrackingInput] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get('/meta/marketplace-preview')
      .then(({ data }) => {
        if (active) setPreview(data);
      })
      .catch(() => {
        if (active) setPreview(null);
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const workspacePath =
    user?.role === 'Provider'
      ? '/provider'
      : user?.role === 'Admin'
      ? '/admin'
      : user
      ? '/marketplace'
      : '/login';

  const handleTrackSubmit = (e) => {
    e.preventDefault();
    const cleaned = trackingInput.trim().toUpperCase();
    if (!cleaned) return;
    navigate(`/track/${encodeURIComponent(cleaned)}`);
  };

  const stats = preview?.stats || {
    activeOfferingsCount: 0,
    catalogueCount: 0,
    verifiedProvidersCount: 0,
    completedBookingsCount: 0,
    areasCount: 0,
  };
  const featuredOfferings = preview?.featuredOfferings || [];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <Link to="/" aria-label="Sahulat Home">
            <SahulatLogo />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#categories" className="hover:text-slate-900 transition-colors whitespace-nowrap">
              Services
            </a>
            <a href="#workflow" className="hover:text-slate-900 transition-colors whitespace-nowrap">
              How it Works
            </a>
            <Link to="/track" className="hover:text-slate-900 transition-colors whitespace-nowrap">
              Track Order
            </Link>
            <Link to="/register" className="hover:text-slate-900 transition-colors whitespace-nowrap">
              Create Account
            </Link>
          </nav>

          <Link
            to={workspacePath}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
          >
            <span>{user ? 'Open Workspace' : 'Sign In'}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="text-xs font-semibold tracking-wide text-indigo-700">
                Sahulat · سہولت · Household & Health Dispatch
              </div>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.12] text-balance">
                One app for everyday household, health, and tutoring services.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                Connect with Admin-verified service providers across Pakistan, pay securely via
                Sahulat Wallet with idempotent receipts, and follow every booking update in real
                time from request to completion.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to={user ? workspacePath : '/register'}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors"
                >
                  <span>{user ? 'Go to Workspace' : 'Book a Service'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/register?role=Provider"
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <span>Apply as Provider</span>
                </Link>
              </div>

              <form
                onSubmit={handleTrackSubmit}
                className="pt-4 border-t border-slate-200 max-w-md space-y-2"
              >
                <label className="block text-xs font-semibold text-slate-700">
                  Track a Booking Receipt ID
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={trackingInput}
                      onChange={(e) => setTrackingInput(e.target.value)}
                      placeholder="e.g. SH-2026-0001"
                      className="w-full pl-9 pr-3 py-2.5 text-sm font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-600"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2.5 text-sm font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap"
                  >
                    Track
                  </button>
                </div>
              </form>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[16/10]">
                <img
                  src={heroHomeImg}
                  alt="Technician inspecting split air conditioner in a sunlit Pakistani home"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Live Offerings</div>
                  <div className="text-xl font-bold font-mono-tabular text-slate-900 mt-0.5">
                    {loadingPreview ? '—' : stats.activeOfferingsCount}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Verified Partners</div>
                  <div className="text-xl font-bold font-mono-tabular text-emerald-700 mt-0.5">
                    {loadingPreview ? '—' : stats.verifiedProvidersCount}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Completed Jobs</div>
                  <div className="text-xl font-bold font-mono-tabular text-indigo-700 mt-0.5">
                    {loadingPreview ? '—' : stats.completedBookingsCount}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Served Areas</div>
                  <div className="text-xl font-bold font-mono-tabular text-slate-900 mt-0.5">
                    {loadingPreview ? '—' : stats.areasCount}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="categories" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Four everyday service pillars
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Every provider uploads CNIC and qualification documents for Admin approval before
                accepting bookings.
              </p>
            </div>
            <Link
              to={user ? workspacePath : '/register'}
              className="text-sm font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Browse marketplace</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {CATEGORY_SHOWCASE.map((cat) => (
              <div
                key={cat.name}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                  <img
                    src={cat.image}
                    alt={cat.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                      <span>{cat.urdu}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{cat.name}</h3>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      {cat.description}
                    </p>
                  </div>
                  <Link
                    to={user ? workspacePath : '/login'}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
                  >
                    <span>Explore {cat.name}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Live Verified Offerings
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Loaded directly from MongoDB — reflecting only active offerings from verified
                providers.
              </p>
            </div>
          </div>

          {loadingPreview ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-44 bg-white border border-slate-200 rounded-xl animate-pulse"
                />
              ))}
            </div>
          ) : featuredOfferings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900">
                  No verified offerings published in MongoDB yet
                </h3>
                <p className="text-xs text-slate-600 max-w-2xl">
                  Add catalogue services via an Admin account, verify a Provider account, and
                  publish offerings from the Provider Workspace to see live listings here.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Link
                  to="/register?role=Admin"
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200"
                >
                  Admin Sign Up
                </Link>
                <Link
                  to="/register?role=Provider"
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
                >
                  Provider Sign Up
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {featuredOfferings.map((svc) => (
                <div
                  key={svc._id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                      <span className="font-medium text-slate-700">{svc.category}</span>
                      <span className="inline-flex items-center gap-1 font-mono-tabular">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {svc.durationMinutes} min
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">{svc.title}</h3>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">{svc.description}</p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 truncate">
                        <span>{svc.provider.name}</span>
                        {svc.provider.isVerified && (
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        )}
                        {svc.provider.ratingAverage > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-amber-600 font-mono-tabular">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {svc.provider.ratingAverage.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-slate-500 truncate mt-0.5">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>
                          {svc.areasServed?.length ? svc.areasServed.join(' · ') : svc.provider.area}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono-tabular text-slate-900">
                        {formatPKR(svc.price)}
                      </div>
                      <Link
                        to={user ? '/marketplace' : '/login'}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                      >
                        Book
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section id="workflow" className="bg-white border-t border-slate-200 py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Built for strict trust & role accountability
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Every workflow enforces JWT role authorization, resource ownership, and immutable
                history on the backend.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <CheckCircle2 className="w-5 h-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">Customers</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Browse verified providers by category and neighbourhood, book conflict-free
                  calendar slots, pay with idempotent Sahulat Wallet protection, and download QR
                  receipts.
                </p>
              </div>

              <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <ClipboardCheck className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">Service Providers</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Submit CNIC and trade or medical certificates for Admin review, receive live
                  Socket.IO job alerts, advance job statuses step-by-step, and track PKR earnings.
                </p>
              </div>

              <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <Lock className="w-5 h-5 text-slate-800" />
                <h3 className="text-base font-bold text-slate-900">Marketplace Admins</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Register strictly with an invite code, verify or reject provider documents, manage
                  the dynamic service catalogue and price bounds, and export CSV/PDF reports.
                </p>
              </div>
            </div>

            <div className="p-5 rounded-xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3">
                <Wallet className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <div className="text-sm font-semibold">
                    Idempotent Wallet & Immutable Booking Timeline
                  </div>
                  <div className="text-xs text-slate-300">
                    Retrying a payment never double-charges; past booking transitions can never be
                    altered.
                  </div>
                </div>
              </div>
              <Link
                to="/register"
                className="px-4 py-2 text-xs font-semibold bg-white text-slate-900 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                Create Your Account
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-slate-200 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>Sahulat · One app for everyday services · Pakistan</span>
          <div className="flex items-center gap-5">
            <Link to="/track" className="hover:text-slate-800">
              Public Tracking
            </Link>
            <Link to="/login" className="hover:text-slate-800">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-slate-800">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
