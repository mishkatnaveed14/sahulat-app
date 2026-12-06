import React, { useEffect, useState } from 'react';
import { Globe, Save, ShieldCheck, UserCog } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { api, extractErrorMessage } from '../services/api';
import { VERIFICATION_STYLES } from '../utils/format';

export function ProfilePage() {
  const { user, refreshUser, updateLocalUser } = useAuth();
  const { lang, toggleLang, t } = useLanguage();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [area, setArea] = useState(user?.area || '');
  const [category, setCategory] = useState(user?.category || '');
  const [areasServedText, setAreasServedText] = useState(
    (user?.areasServed || []).join(', ')
  );
  const [bio, setBio] = useState(user?.bio || '');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (!user) return;
    setName(user.name || '');
    setPhone(user.phone || '');
    setArea(user.area || '');
    setCategory(user.category || '');
    setAreasServedText((user.areasServed || []).join(', '));
    setBio(user.bio || '');
  }, [user]);

  if (!user) return null;

  const isProvider = user.role === 'Provider';
  const verStyle = VERIFICATION_STYLES[user.verificationStatus || 'Pending'];

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      let response;
      if (isProvider) {
        const areasServed = areasServedText
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean);
        response = await api.patch('/providers/me/profile', {
          name,
          phone,
          area,
          areasServed,
          category,
          bio,
        });
      } else {
        response = await api.patch('/auth/profile', {
          name,
          phone,
          area,
        });
      }
      if (response.data?.user) {
        updateLocalUser(response.data.user);
      } else {
        await refreshUser();
      }
      setFeedback({ type: 'ok', text: 'Profile updated successfully.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractErrorMessage(err, 'Could not save profile changes.'),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout
      title={t.profileSettings}
      subtitle="Manage your personal contact information, service area, and workspace preferences."
    >
      {feedback && (
        <div
          className={`mb-5 p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between ${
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSave}
          className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center gap-2 pb-4 border-b border-slate-200">
            <UserCog className="w-4 h-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">Account Details</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Email Address (Read-only)
              </label>
              <input
                type="email"
                value={user.email}
                disabled
                className="w-full px-3 py-2 text-sm bg-slate-50 text-slate-500 border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Phone Number
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0300-1234567"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Primary City & Neighbourhood
              </label>
              <input
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="e.g. Gulshan-e-Iqbal, Karachi"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
              />
            </div>
          </div>

          {isProvider && (
            <div className="pt-4 border-t border-slate-200 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Service Category
                  </label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Areas Served (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={areasServedText}
                    onChange={(e) => setAreasServedText(e.target.value)}
                    placeholder="Area 1, Area 2"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Professional Bio
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-600"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </div>
        </form>

        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Account Standing</h3>
            <div className="text-xs text-slate-600 space-y-2">
              <div className="flex items-center justify-between">
                <span>Assigned Role</span>
                <span className="font-semibold text-slate-900">{user.role}</span>
              </div>
              {isProvider && (
                <div className="flex items-center justify-between">
                  <span>Verification</span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-medium ${verStyle.bg} ${verStyle.text} ${verStyle.border}`}
                  >
                    {user.isVerified && <ShieldCheck className="w-3 h-3" />}
                    {user.verificationStatus}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-indigo-600" />
              Language Preference
            </h3>
            <p className="text-xs text-slate-500">
              Switch workspace labels between English and Urdu (اردو).
            </p>
            <button
              type="button"
              onClick={toggleLang}
              className="w-full py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100"
            >
              Active: {lang === 'en' ? 'English (Switch to اردو)' : 'اردو (Switch to English)'}
            </button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
