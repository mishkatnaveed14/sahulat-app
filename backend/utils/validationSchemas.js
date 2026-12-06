import { z } from 'zod';

const passwordRule = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password is too long.');

export const registerCustomerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.string().trim().email('Valid email address is required.'),
  password: passwordRule,
  area: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  role: z.string().optional(),
});

export const registerProviderSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.string().trim().email('Valid email address is required.'),
  password: passwordRule,
  category: z.string().trim().min(2, 'Service category is required.').max(80),
  area: z.string().trim().max(120).optional(),
  areasServed: z.array(z.string().trim().min(2)).optional(),
  phone: z.string().trim().max(30).optional(),
  bio: z.string().trim().max(500).optional(),
});

export const registerAdminSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.string().trim().email('Valid email address is required.'),
  password: passwordRule,
  adminInviteCode: z.string().trim().min(1, 'Admin invite code is required.'),
  area: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required.'),
  password: z.string().min(1, 'Password is required.'),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(30).optional(),
  area: z.string().trim().min(2).max(120).optional(),
});

export const providerProfileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(30).optional(),
  area: z.string().trim().min(2).max(120).optional(),
  areasServed: z.array(z.string().trim().min(2)).min(1).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  bio: z.string().trim().max(500).optional(),
});

export const providerServiceSchema = z.object({
  serviceId: z.string().trim().min(1, 'serviceId is required.'),
  price: z.coerce.number().min(50, 'Price must be at least 50 PKR.'),
  areasServed: z.array(z.string().trim().min(2)).optional(),
  durationMinutes: z.coerce.number().min(15).max(480).optional(),
  customDescription: z.string().trim().max(600).optional(),
});

export const createBookingSchema = z
  .object({
    providerServiceId: z.string().trim().optional(),
    serviceId: z.string().trim().optional(),
    scheduledAt: z.string().trim().min(1, 'Scheduled date/time is required.'),
    area: z.string().trim().max(120).optional(),
    address: z.string().trim().min(5, 'Complete service address is required.').max(300),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((d) => Boolean(d.providerServiceId || d.serviceId), {
    message: 'Either providerServiceId or serviceId is required.',
  });

export const updateBookingStatusSchema = z.object({
  status: z.enum([
    'Requested',
    'Accepted',
    'On the way',
    'In Progress',
    'Completed',
    'Cancelled',
  ]),
  note: z.string().trim().max(300).optional(),
});

export const topUpSchema = z.object({
  amount: z.coerce.number().min(500, 'Minimum top-up is 500 PKR.'),
});

export const walletPaySchema = z.object({
  bookingId: z.string().trim().min(1, 'bookingId is required.'),
  idempotencyKey: z.string().trim().optional(),
});

export const markNotificationsSchema = z.object({
  all: z.boolean().optional(),
  ids: z.array(z.string().trim()).optional(),
  notificationId: z.string().trim().optional(),
});

export const verifyProviderSchema = z.object({
  decision: z.enum(['Approved', 'Rejected']),
  note: z.string().trim().max(300).optional(),
});

export const blockUserSchema = z.object({
  isBlocked: z.boolean(),
  reason: z.string().trim().max(300).optional(),
});

export const adminCreateServiceSchema = z
  .object({
    name: z.string().trim().min(3, 'Service name is required.').max(140),
    category: z.string().trim().min(2, 'Category is required.').max(80),
    description: z.string().trim().min(10, 'Description (min 10 chars) is required.').max(800),
    minPrice: z.coerce.number().min(50),
    maxPrice: z.coerce.number().min(50),
    durationMinutes: z.coerce.number().min(15).max(480).optional(),
  })
  .refine((d) => d.maxPrice >= d.minPrice, {
    message: 'maxPrice must be greater than or equal to minPrice.',
  });

export const adminUpdateServiceSchema = z.object({
  name: z.string().trim().min(3).max(140).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().min(10).max(800).optional(),
  minPrice: z.coerce.number().min(50).optional(),
  maxPrice: z.coerce.number().min(50).optional(),
  durationMinutes: z.coerce.number().min(15).max(480).optional(),
  isActive: z.boolean().optional(),
});

export const createReviewSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Rating must be 1 to 5 stars.').max(5, 'Rating must be 1 to 5 stars.'),
  comment: z.string().trim().max(600).optional(),
});

export const providerAvailabilitySchema = z.object({
  workingDays: z.array(z.coerce.number().int().min(0).max(6)).min(1, 'Select at least one working day.'),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Use HH:MM 24-hour format.'),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Use HH:MM 24-hour format.'),
  isAcceptingBookings: z.boolean().optional(),
});

export const providerServiceToggleSchema = z.object({
  isActive: z.boolean(),
});

