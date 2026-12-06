import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowRight, CheckCircle2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { SahulatLogo } from '../assets/SahulatLogo';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { extractErrorMessage } from '../services/api';
import { useGsapEntrance } from '../hooks/useGsapEntrance';

export function LoginPage() {
  const { login } = useAuth();
  const { t, lang, toggleLang } = useLanguage();
  const navigate = useNavigate();
  const containerRef = useGsapEntrance([]);

  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    defaultValues: { email: '', password: '' },
  });

  const redirectByRole = (role) => {
    if (role === 'Provider') navigate('/provider');
    else if (role === 'Admin') navigate('/admin');
    else navigate('/marketplace');
  };

  const onSubmit = async (values) => {
    setSubmitting(true);
    setServerError('');
    try {
      const signedInUser = await login(values.email, values.password);
      redirectByRole(signedInUser?.role || 'Customer');
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Unable to sign in.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={containerRef} className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      <div className="lg:w-[46%] bg-slate-900 text-white p-8 lg:p-14 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <SahulatLogo showWordmark dark />
          </Link>
          <button
            type="button"
            onClick={toggleLang}
            className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors"
          >
            {lang === 'en' ? 'اردو' : 'English'}
          </button>
        </div>

        <div className="my-12 space-y-6 max-w-md" data-gsap-item>
          <p className="text-xs font-medium tracking-wide text-indigo-300">
            {t.appTagline} · سہولت
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
            Book, track, and pay for trusted household services in real time.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Verified home technicians, home doctor visits, utility bill concierges, and qualified
            tutors — backed by immutable status logs and idempotent wallet payments.
          </p>

          <ul className="space-y-3 pt-2 text-sm text-slate-200">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Admin-verified service providers across Pakistan</span>
            </li>
            <li className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>Live Socket.IO job tracking from Requested to Completed</span>
            </li>
          </ul>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Sahulat Services Platform</span>
          <Link to="/track" className="text-slate-300 hover:text-white">
            Track Booking ID
          </Link>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div
          className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm"
          data-gsap-item
        >
          <div className="mb-6">
            <h2 className="text-xl font-bold text-slate-900">Sign in to Sahulat</h2>
            <p className="text-sm text-slate-500 mt-1">
              Enter your registered email and password to open your workspace
            </p>
          </div>

          {serverError && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  placeholder="you@example.com"
                  {...register('email', { required: 'Email is required' })}
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  placeholder="Enter your password"
                  {...register('password', { required: 'Password is required' })}
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                />
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>New to Sahulat?</span>
            <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-700">
              Create an account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
