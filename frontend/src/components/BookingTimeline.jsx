import React from 'react';
import { Lock } from 'lucide-react';
import { formatDateTime } from '../utils/format';
import { StatusBadge } from './StatusBadge';

export function BookingTimeline({ history }) {
  if (!history || history.length === 0) {
    return (
      <p className="text-xs text-slate-500 py-2">No status transitions recorded yet.</p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span className="font-medium text-slate-700">Audit Trail</span>
        <span className="inline-flex items-center gap-1 text-slate-500">
          <Lock className="w-3 h-3" />
          Immutable append-only history
        </span>
      </div>
      <ol className="relative space-y-3 border-l border-slate-200 ml-2 pl-4">
        {history.map((entry, idx) => (
          <li key={`${entry.status}-${entry.timestamp}-${idx}`} className="relative">
            <span className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full bg-indigo-600 ring-4 ring-white" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusBadge status={entry.status} />
                <span className="text-xs text-slate-500">
                  by {entry.changedByRole}
                </span>
              </div>
              <span className="text-xs font-mono-tabular text-slate-500">
                {formatDateTime(entry.timestamp)}
              </span>
            </div>
            {entry.note && (
              <p className="mt-1 text-xs text-slate-600">{entry.note}</p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
