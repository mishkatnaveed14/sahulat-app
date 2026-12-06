import React from 'react';

export function SahulatLogo({ size = 32, showWordmark = true, dark = false }) {
  return (
    <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect width="36" height="36" rx="10" fill="#1E293B" />
        <path
          d="M11 19.5C11 15.9101 13.9101 13 17.5 13H24.5"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M25 16.5C25 20.0899 22.0899 23 18.5 23H11.5"
          stroke="#6366F1"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="24.5" cy="13" r="2.2" fill="#10B981" />
        <circle cx="11.5" cy="23" r="2.2" fill="#FFFFFF" />
      </svg>
      {showWordmark && (
        <span
          className={`text-lg font-bold tracking-tight whitespace-nowrap ${
            dark ? 'text-white' : 'text-slate-900'
          }`}
        >
          Sahulat
        </span>
      )}
    </div>
  );
}
