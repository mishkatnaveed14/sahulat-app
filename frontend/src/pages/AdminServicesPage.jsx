import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Layers, Plus, X } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { api, extractErrorMessage } from '../services/api';
import { CORE_SERVICE_CATEGORIES, formatPKR } from '../utils/format';

export function AdminServicesPage() {
  const [services, setServices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [activeFilter, setActiveFilter] = useState('All');

  // Create form state
  const [name, setName] = useState('');
  const [category, setCategory] = useState(CORE_SERVICE_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState('');
  const [minPrice, setMinPrice] = useState('1000');
  const [maxPrice, setMaxPrice] = useState('3500');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit modal state
  const [editingService, setEditingService] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadServices = useCallback(async () => {
    setLoading(true);
    try {
      const [svcRes, catRes] = await Promise.all([
        api.get('/admin/services', {
          params: {
            limit: 100,
            category: categoryFilter === 'All' ? undefined : categoryFilter,
            isActive: activeFilter === 'All' ? undefined : activeFilter,
            search: searchQuery.trim() || undefined,
          },
        }),
        api.get('/meta/categories'),
      ]);
      setServices(svcRes.data.services || []);
      setCategories(catRes.data.categories || []);
    } catch (err) {
      setBanner({
        type: 'err',
        text: extractErrorMessage(err, 'Failed to load service catalogue.'),
      });
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, activeFilter, searchQuery]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    setBanner(null);
    const chosenCategory = category === '__custom' ? customCategory.trim() : category;
    try {
      await api.post('/admin/services', {
        name: name.trim(),
        category: chosenCategory,
        minPrice: Number(minPrice),
        maxPrice: Number(maxPrice),
        durationMinutes: Number(durationMinutes) || 60,
        description: description.trim(),
      });
      setName('');
      setDescription('');
      setCustomCategory('');
      setBanner({ type: 'ok', text: 'Service added to marketplace catalogue.' });
      await loadServices();
    } catch (err) {
      setBanner({
        type: 'err',
        text: extractErrorMessage(err, 'Could not create catalogue service.'),
      });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (svc) => {
    try {
      await api.patch(`/admin/services/${svc._id}`, { isActive: !svc.isActive });
      await loadServices();
    } catch (err) {
      setBanner({
        type: 'err',
        text: extractErrorMessage(err, 'Could not update service state.'),
      });
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingService) return;
    setSavingEdit(true);
    setBanner(null);
    try {
      await api.patch(`/admin/services/${editingService._id}`, {
        name: editingService.name.trim(),
        category: editingService.category.trim(),
        minPrice: Number(editingService.minPrice),
        maxPrice: Number(editingService.maxPrice),
        durationMinutes: Number(editingService.durationMinutes),
        description: editingService.description.trim(),
      });
      setEditingService(null);
      setBanner({ type: 'ok', text: 'Service catalogue item updated.' });
      await loadServices();
    } catch (err) {
      setBanner({
        type: 'err',
        text: extractErrorMessage(err, 'Could not save changes.'),
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const categoryChoices = Array.from(new Set([...CORE_SERVICE_CATEGORIES, ...categories]));

  return (
    <DashboardLayout
      title="Service Catalogue"
      subtitle="Define standardized services, regulated min/max price bands, durations, and active availability."
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
    >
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
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 h-fit">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-4">
            <Plus className="w-4 h-4 text-indigo-600" />
            <span>Add Catalogue Service</span>
          </h2>

          <form onSubmit={handleCreate} className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Service Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Split AC Master Service"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {categoryChoices.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value="__custom">+ Custom Category</option>
              </select>
              {category === '__custom' && (
                <input
                  type="text"
                  required
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="Enter new category name"
                  className="mt-2 w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Min PKR</label>
                <input
                  type="number"
                  min={100}
                  required
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono-tabular"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Max PKR</label>
                <input
                  type="number"
                  min={100}
                  required
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono-tabular"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Duration (m)</label>
                <input
                  type="number"
                  min={15}
                  max={480}
                  required
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono-tabular"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Description</label>
              <textarea
                rows={3}
                required
                minLength={10}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe scope of work included in this service..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full py-2.5 font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-60"
            >
              {creating ? 'Creating...' : 'Create Catalogue Service'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              <span>Catalogue Items ({services.length})</span>
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              >
                <option value="All">All Categories</option>
                {categoryChoices.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={activeFilter}
                onChange={(e) => setActiveFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              >
                <option value="All">All States</option>
                <option value="true">Active Only</option>
                <option value="false">Inactive Only</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Service</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Price Band</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      Loading catalogue...
                    </td>
                  </tr>
                ) : services.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No catalogue services found. Create your first service on the left.
                    </td>
                  </tr>
                ) : (
                  services.map((svc) => (
                    <tr key={svc._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-semibold text-slate-900">{svc.name}</div>
                        <div className="text-[11px] text-slate-500 line-clamp-2">
                          {svc.description}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {svc.category}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-slate-900 whitespace-nowrap">
                        {formatPKR(svc.minPrice)} – {formatPKR(svc.maxPrice)}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-slate-600 whitespace-nowrap">
                        {svc.durationMinutes || 60} min
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(svc)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
                            svc.isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {svc.isActive ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditingService({ ...svc })}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {editingService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">Edit Catalogue Service</h3>
              <button
                type="button"
                onClick={() => setEditingService(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Service Name</label>
                <input
                  type="text"
                  required
                  value={editingService.name}
                  onChange={(e) =>
                    setEditingService((s) => ({ ...s, name: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Category</label>
                <input
                  type="text"
                  required
                  value={editingService.category}
                  onChange={(e) =>
                    setEditingService((s) => ({ ...s, category: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Min PKR</label>
                  <input
                    type="number"
                    required
                    value={editingService.minPrice}
                    onChange={(e) =>
                      setEditingService((s) => ({ ...s, minPrice: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Max PKR</label>
                  <input
                    type="number"
                    required
                    value={editingService.maxPrice}
                    onChange={(e) =>
                      setEditingService((s) => ({ ...s, maxPrice: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Duration (m)</label>
                  <input
                    type="number"
                    required
                    value={editingService.durationMinutes || 60}
                    onChange={(e) =>
                      setEditingService((s) => ({ ...s, durationMinutes: e.target.value }))
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono-tabular"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  value={editingService.description}
                  onChange={(e) =>
                    setEditingService((s) => ({ ...s, description: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingService(null)}
                  className="px-4 py-2 font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
