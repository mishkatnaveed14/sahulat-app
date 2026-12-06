export const CORE_SERVICE_CATEGORIES = [
  'Home Services',
  'Health',
  'Bills',
  'Tutoring',
];

export function formatPKR(amount) {
  return `PKR ${Number(amount || 0).toLocaleString('en-PK')}`;
}

export function formatDateTime(dateInput) {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const STATUS_STYLES = {
  Requested: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    bar: 'bg-amber-500',
  },
  Accepted: {
    bg: 'bg-blue-50',
    text: 'text-blue-700',
    border: 'border-blue-200',
    bar: 'bg-blue-500',
  },
  'On the way': {
    bg: 'bg-sky-50',
    text: 'text-sky-700',
    border: 'border-sky-200',
    bar: 'bg-sky-500',
  },
  'In Progress': {
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
    bar: 'bg-indigo-600',
  },
  Completed: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    bar: 'bg-emerald-500',
  },
  Cancelled: {
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
    bar: 'bg-rose-500',
  },
};

export const VERIFICATION_STYLES = {
  Pending: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
  },
  Approved: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
  },
  Rejected: {
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
  },
};

export const TRANSLATIONS = {
  en: {
    appTagline: 'One app for everyday services',
    marketplace: 'Marketplace',
    myBookings: 'My Bookings',
    wallet: 'Sahulat Wallet',
    providerPortal: 'Provider Workspace',
    adminConsole: 'Admin Console',
    notifications: 'Notifications',
    profileSettings: 'Profile & Settings',
    markAllRead: 'Mark all read',
    signOut: 'Sign Out',
    bookService: 'Book Service',
    verifiedProvider: 'Verified Provider',
    pendingVerification: 'Pending Verification',
    payWithWallet: 'Pay via Sahulat Wallet',
    viewReceipt: 'View Receipt',
    cancelBooking: 'Cancel Booking',
    searchPlaceholder: 'Search services, areas, or SH-2026 IDs...',
    noNotifications: 'You are all caught up.',
  },
  ur: {
    appTagline: 'روزمرہ خدمات کے لیے ایک ایپ',
    marketplace: 'سروسز مارکیٹ',
    myBookings: 'میری بکنگز',
    wallet: 'سہولت والٹ',
    providerPortal: 'پرووائیڈر پورٹل',
    adminConsole: 'ایڈمن ڈیش بورڈ',
    notifications: 'اطلاعات',
    profileSettings: 'پروفائل اور سیٹنگز',
    markAllRead: 'سب پڑھا ہوا نشان لگائیں',
    signOut: 'لاگ آؤٹ',
    bookService: 'سروس بک کریں',
    verifiedProvider: 'تصدیق شدہ پرووائیڈر',
    pendingVerification: 'تصدیق زیر التواء',
    payWithWallet: 'سہولت والٹ سے ادائیگی کریں',
    viewReceipt: 'رسید دیکھیں',
    cancelBooking: 'بکنگ منسوخ کریں',
    searchPlaceholder: 'سروسز، علاقے یا ٹریکنگ نمبر تلاش کریں...',
    noNotifications: 'کوئی نئی اطلاع نہیں ہے۔',
  },
};
