import React from 'react';
import { ExternalLink, FileText, X } from 'lucide-react';
import { formatDateTime } from '../utils/format';

export function DocumentViewerModal({ provider, onClose }) {
  if (!provider) return null;

  const docs = provider.documents || [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Verification Documents — {provider.name}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {provider.category || 'General'} · {provider.area} · {docs.length} file(s)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Close document viewer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {docs.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              This provider has not uploaded any CNIC or certificate documents yet.
            </div>
          ) : (
            docs.map((doc) => {
              const isPdf =
                doc.mimeType === 'application/pdf' ||
                (doc.url && doc.url.toLowerCase().endsWith('.pdf'));
              return (
                <div
                  key={doc._id || doc.name}
                  className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50"
                >
                  <div className="flex items-center justify-between px-4 py-2.5 bg-white border-b border-slate-200">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span className="text-xs font-medium text-slate-800 truncate">
                        {doc.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-mono-tabular text-slate-400">
                        {formatDateTime(doc.uploadedAt)}
                      </span>
                      {doc.url && !doc.url.startsWith('data:') && (
                        <a
                          href={doc.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                        >
                          Open <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="p-4 flex items-center justify-center">
                    {isPdf ? (
                      <div className="text-center py-6 space-y-2">
                        <FileText className="w-10 h-10 text-slate-400 mx-auto" />
                        <p className="text-xs text-slate-600">
                          PDF document attached ({doc.name})
                        </p>
                      </div>
                    ) : (
                      <img
                        src={doc.url}
                        alt={doc.name}
                        referrerPolicy="no-referrer"
                        className="max-h-72 rounded-md border border-slate-200 object-contain bg-white"
                      />
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
