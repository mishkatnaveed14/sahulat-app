import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowRight, KeyRound } from 'lucide-react';
import { SahulatLogo } from '../assets/SahulatLogo';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { CORE_SERVICE_CATEGORIES } from '../utils/format';

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialRoleParam = searchParams.get('role');
  const initialRole = ['Customer', 'Provider', 'Admin'].includes(initialRoleParam)
    ? initialRoleParam
    : 'Customer';

  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [dynamicAreas, setDynamicAreas] = useState([]);
  const [dynamicCategories, setDynamicCategories] = useState([]);
  const [customAreaMode, setCustomAreaMode] = useState(false);
  const [customCatMode, setCustomCatMode] = useState(false);

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm({
    defaultValues: {
      name: '',
      email: '',
      password: '',
      role: initialRole,
      area: '',
      phone: '',
      category: CORE_SERVICE_CATEGORIES[0],
      bio: '',
      adminInviteCode: '',
    },
  });

  const selectedRole = watch('role');

  useEffect(() => {
    (async () => {
      try {
        const [catRes, areaRes] = await Promise.all([
          api.get('/meta/categories'),
          api.get('/meta/areas'),
        ]);
        const cats =
          catRes.data.categories && catRes.data.categories.length > 0
            ? catRes.data.categories
            : CORE_SERVICE_CATEGORIES;
        const areas = areaRes.data.areas || [];
        setDynamicCategories(cats);
        setDynamicAreas(areas);
        if (areas.length > 0) {
          setValue('area', areas[0]);
        } else {
          setCustomAreaMode(true);
        }
        if (cats.length > 0) {
          setValue('category', cats[0]);
        }
      } catch {
        setDynamicCategories(CORE_SERVICE_CATEGORIES);
        setCustomAreaMode(true);
      }
    })();
  }, [setValue]);

  const onSubmit = async (values) => {
    setSubmitting(true);
    setServerError('');
    try {
      const createdUser = await registerUser(values);
      const role = createdUser?.role || values.role;
      if (role === 'Provider') navigate('/provider');
      else if (role === 'Admin') navigate('/admin');
      else navigate('/marketplace');
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Registration failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <Link to="/">
            <SahulatLogo />
          </Link>
          <Link to="/login" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
            Sign in instead
          </Link>
        </div>

        <h1 className="text-xl font-bold text-slate-900">Create your Sahulat account</h1>
        <p className="text-sm text-slate-500 mt-1 mb-6">
          Register as a Customer, Service Provider, or Admin.
        </p>

        {serverError && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <input type="hidden" {...register('role')} />

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Account Role
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
              {['Customer', 'Provider', 'Admin'].map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setValue('role', role, { shouldValidate: true })}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                    selectedRole === role
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                placeholder="e.g. Sara Tariq"
                {...register('name', {
                  required: 'Name is required',
                  minLength: { value: 2, message: 'Minimum 2 characters' },
                })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
              />
              {errors.name && (
                <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Phone Number
              </label>
              <input
                type="text"
                placeholder="0300-1234567"
                {...register('phone')}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                placeholder="you@example.com"
                {...register('email', { required: 'Email is required' })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <input
                type="password"
                placeholder="Minimum 8 characters"
                {...register('password', {
                  required: 'Password is required',
                  minLength: { value: 8, message: 'At least 8 characters' },
                })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
              />
              {errors.password && (
                <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-slate-700">
                City & Neighbourhood Area
              </label>
              {dynamicAreas.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextCustom = !customAreaMode;
                    setCustomAreaMode(nextCustom);
                    setValue('area', nextCustom ? '' : dynamicAreas[0] || '');
                  }}
                  className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
                >
                  {customAreaMode ? 'Select from list' : 'Enter another area'}
                </button>
              )}
            </div>
            {customAreaMode || dynamicAreas.length === 0 ? (
              <input
                type="text"
                placeholder="e.g. Gulshan-e-Iqbal, Karachi"
                {...register('area', { required: 'Area is required' })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
              />
            ) : (
              <select
                {...register('area', { required: 'Area is required' })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
              >
                {dynamicAreas.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            )}
            {errors.area && (
              <p className="mt-1 text-xs text-rose-600">{errors.area.message}</p>
            )}
          </div>

          {selectedRole === 'Provider' && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Primary Service Category
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const nextCustom = !customCatMode;
                      setCustomCatMode(nextCustom);
                      setValue('category', nextCustom ? '' : dynamicCategories[0] || '');
                    }}
                    className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    {customCatMode ? 'Choose standard category' : 'Custom category'}
                  </button>
                </div>
                {!customCatMode && dynamicCategories.length > 0 ? (
                  <select
                    {...register('category', { required: 'Category is required for providers' })}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                  >
                    {dynamicCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    placeholder="e.g. Home Services, Health, Bills, Tutoring"
                    {...register('category', { required: 'Category is required for providers' })}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                  />
                )}
                {errors.category && (
                  <p className="mt-1 text-xs text-rose-600">{errors.category.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Short Professional Bio
                </label>
                <textarea
                  rows={2}
                  placeholder="Years of experience, certifications, tools..."
                  {...register('bio')}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                />
              </div>
              <p className="text-xs text-slate-500">
                After registration, upload your CNIC or trade certificate in the Provider Workspace
                for Admin verification.
              </p>
            </div>
          )}

          {selectedRole === 'Admin' && (
            <div className="p-4 rounded-lg bg-indigo-50/60 border border-indigo-200 space-y-2">
              <label className="block text-xs font-semibold text-indigo-900">
                <span className="inline-flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  Admin Invite Code (Server-verified)
                </span>
              </label>
              <input
                type="password"
                placeholder="Enter ADMIN_INVITE_CODE"
                {...register('adminInviteCode', {
                  required: 'Invite code is required for Admin registration',
                })}
                className="w-full px-3 py-2 text-sm bg-white border border-indigo-200 rounded-lg focus:outline-none focus:border-indigo-600"
              />
              {errors.adminInviteCode && (
                <p className="text-xs text-rose-600">{errors.adminInviteCode.message}</p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            <span>{submitting ? 'Creating account...' : `Register as ${selectedRole}`}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
