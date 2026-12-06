import React from 'react';
import {
  CheckCircle2,
  Clock,
  Navigation,
  Sparkles,
  Wrench,
  XCircle,
} from 'lucide-react';
import { STATUS_STYLES } from '../utils/format';

const ICONS = {
  Requested: <Clock className="w-3.5 h-3.5 shrink-0" />,
  Accepted: <Sparkles className="w-3.5 h-3.5 shrink-0" />,
  'On the way': <Navigation className="w-3.5 h-3.5 shrink-0" />,
  'In Progress': <Wrench className="w-3.5 h-3.5 shrink-0" />,
  Completed: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
  Cancelled: <XCircle className="w-3.5 h-3.5 shrink-0" />,
};

export function StatusBadge({ status }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.Requested;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border whitespace-nowrap shrink-0 ${style.bg} ${style.text} ${style.border}`}
    >
      {ICONS[status] || ICONS.Requested}
      <span>{status}</span>
    </span>
  );
}
