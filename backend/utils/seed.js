import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import User from '../model/User.js';
import Service from '../model/Service.js';
import ProviderService from '../model/ProviderService.js';
import Booking from '../model/Booking.js';
import WalletTransaction from '../model/WalletTransaction.js';
import Notification from '../model/Notification.js';
import Review from '../model/Review.js';
import { generateReceiptNumber, generateTrackingNumber } from './generateTrackingNumber.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SAMPLE_DOC_SVG_DATA = (label) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360"><rect width="600" height="360" rx="16" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="2"/><rect x="28" y="28" width="544" height="54" rx="8" fill="#4F46E5"/><text x="48" y="62" font-family="sans-serif" font-size="20" font-weight="bold" fill="#FFFFFF">SAHULAT VERIFICATION RECORD</text><text x="48" y="136" font-family="sans-serif" font-size="18" font-weight="bold" fill="#0F172A">${label}</text><text x="48" y="172" font-family="monospace" font-size="14" fill="#475569">CNIC / LICENSE REF: 42201-8841293-7</text></svg>`
  )}`;

const STATUS_SEQUENCE = ['Requested', 'Accepted', 'On the way', 'In Progress', 'Completed'];

function buildConsistentHistory(finalStatus, customerId, providerId, baseDate, cancelNote) {
  const history = [];
  const startMs = new Date(baseDate || Date.now()).getTime() - 4 * 3600 * 1000;

  if (finalStatus === 'Cancelled') {
    history.push({
      status: 'Requested',
      changedBy: customerId,
      changedByRole: 'Customer',
      timestamp: new Date(startMs),
      note: 'Booking created by customer.',
    });
    history.push({
      status: 'Cancelled',
      changedBy: providerId || customerId,
      changedByRole: providerId ? 'Provider' : 'Customer',
      timestamp: new Date(startMs + 30 * 60 * 1000),
      note: cancelNote || 'Booking cancelled.',
    });
    return history;
  }

  const endIdx = Math.max(0, STATUS_SEQUENCE.indexOf(finalStatus));
  for (let i = 0; i <= endIdx; i += 1) {
    const st = STATUS_SEQUENCE[i];
    const isCustomerStep = i === 0 || !providerId;
    history.push({
      status: st,
      changedBy: isCustomerStep ? customerId : providerId,
      changedByRole: isCustomerStep ? 'Customer' : 'Provider',
      timestamp: new Date(startMs + i * 45 * 60 * 1000),
      note: i === 0 ? 'Booking created by customer.' : `Status transitioned to ${st}.`,
    });
  }
  return history;
}

async function resetAllCollections() {
  const db = mongoose.connection.db;
  if (!db) return;
  const collections = await db.listCollections().toArray();
  const names = new Set(collections.map((c) => c.name));
  const targets = [
    'users',
    'services',
    'providerservices',
    'bookings',
    'wallettransactions',
    'notifications',
    'reviews',
    'counters',
  ];
  for (const name of targets) {
    if (names.has(name)) {
      await db.collection(name).deleteMany({});
    }
  }
}

export async function seedDatabase({ forceReset = false } = {}) {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0 && !forceReset) {
    return { seeded: false, message: 'Database already populated.' };
  }

  if (forceReset) {
    await resetAllCollections();
  }

  const demoPasswordHash = await bcrypt.hash('Password123!', 12);

  // Minimal seeded accounts for each role (Customer, Approved Provider, Pending Provider, Admin)
  const [adminUser, demoCustomer, demoProvider, pendingProvider] = await User.insertMany([
    {
      name: 'Mahnoor Ali (Admin)',
      email: 'admin@sahulat.pk',
      password: demoPasswordHash,
      role: 'Admin',
      area: 'Karachi HQ',
      phone: '021-35880011',
      walletBalance: 0,
      isVerified: true,
      verificationStatus: 'Approved',
    },
    {
      name: 'Ayesha Khan',
      email: 'customer@sahulat.pk',
      password: demoPasswordHash,
      role: 'Customer',
      area: 'Gulshan-e-Iqbal, Karachi',
      phone: '0300-4112233',
      walletBalance: 15000,
      isVerified: true,
      verificationStatus: 'Approved',
    },
    {
      name: 'Tariq Mahmood',
      email: 'provider@sahulat.pk',
      password: demoPasswordHash,
      role: 'Provider',
      area: 'Gulshan-e-Iqbal, Karachi',
      areasServed: ['Gulshan-e-Iqbal, Karachi', 'DHA Phase 6, Karachi'],
      phone: '0333-2244668',
      category: 'Home Services',
      bio: 'Certified AC & household electrical technician.',
      walletBalance: 4500,
      isVerified: true,
      verificationStatus: 'Approved',
      verificationNote: 'CNIC & Technical Diploma verified.',
      ratingAverage: 5,
      ratingCount: 1,
      availability: {
        workingDays: [1, 2, 3, 4, 5, 6],
        startTime: '09:00',
        endTime: '21:00',
        isAcceptingBookings: true,
      },
      documents: [
        {
          name: 'Tariq_CNIC.svg',
          url: SAMPLE_DOC_SVG_DATA('CNIC - Tariq Mahmood'),
          mimeType: 'image/svg+xml',
        },
      ],
    },
    {
      name: 'Hamza Solar & Electrical',
      email: 'hamza@sahulat.pk',
      password: demoPasswordHash,
      role: 'Provider',
      area: 'F-10 Markaz, Islamabad',
      areasServed: ['F-10 Markaz, Islamabad'],
      phone: '0334-9900112',
      category: 'Home Services',
      bio: 'Solar inverter diagnostics and UPS wiring.',
      walletBalance: 0,
      isVerified: false,
      verificationStatus: 'Pending',
      verificationNote: 'Awaiting Admin review of submitted CNIC and PEC certificate.',
      availability: {
        workingDays: [1, 2, 3, 4, 5, 6],
        startTime: '09:00',
        endTime: '21:00',
        isAcceptingBookings: true,
      },
      documents: [
        {
          name: 'Hamza_CNIC.svg',
          url: SAMPLE_DOC_SVG_DATA('CNIC - Hamza Solar'),
          mimeType: 'image/svg+xml',
        },
      ],
    },
  ]);

  const sanaProvider = await User.create({
    name: 'Dr. Sana Siddiqui',
    email: 'sana@sahulat.pk',
    password: 'Password123!',
    role: 'Provider',
    area: 'Clifton Block 4, Karachi',
    areasServed: ['Clifton Block 4, Karachi', 'DHA Phase 6, Karachi'],
    phone: '0345-5566778',
    category: 'Health',
    bio: 'PMDC registered General Physician for home wellness visits.',
    walletBalance: 8000,
    isVerified: true,
    verificationStatus: 'Approved',
    ratingAverage: 4.9,
    ratingCount: 1,
    availability: {
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      startTime: '08:00',
      endTime: '22:00',
      isAcceptingBookings: true,
    },
  });

  const zainabProvider = await User.create({
    name: 'Zainab Raza',
    email: 'zainab@sahulat.pk',
    password: 'Password123!',
    role: 'Provider',
    area: 'Johar Town, Lahore',
    areasServed: ['Johar Town, Lahore'],
    phone: '0312-7788990',
    category: 'Tutoring',
    bio: 'M.Phil Mathematics & O/A-Level STEM tutor.',
    walletBalance: 3000,
    isVerified: true,
    verificationStatus: 'Approved',
    ratingAverage: 4.8,
    ratingCount: 1,
    availability: {
      workingDays: [1, 2, 3, 4, 5, 6],
      startTime: '10:00',
      endTime: '21:00',
      isAcceptingBookings: true,
    },
  });

  const [svcAc, svcPlumb, svcDoctor, svcTutor, svcBills] = await Service.insertMany([
    {
      name: 'Split AC Deep Cleaning & Gas Check',
      title: 'Split AC Deep Cleaning & Gas Check',
      category: 'Home Services',
      description: 'Indoor/outdoor jet wash, drain clearance, and refrigerant check.',
      minPrice: 1800,
      maxPrice: 4000,
      durationMinutes: 90,
      isActive: true,
      createdBy: adminUser._id,
    },
    {
      name: 'Emergency Plumbing & Pump Repair',
      title: 'Emergency Plumbing & Pump Repair',
      category: 'Home Services',
      description: 'Water motor troubleshooting, leak sealing, and valve replacement.',
      minPrice: 1200,
      maxPrice: 3500,
      durationMinutes: 60,
      isActive: true,
      createdBy: adminUser._id,
    },
    {
      name: 'Home GP Consultation & Vitals',
      title: 'Home GP Consultation & Vitals',
      category: 'Health',
      description: 'Physician home visit with BP, glucose, SpO2, and prescription.',
      minPrice: 2500,
      maxPrice: 5000,
      durationMinutes: 45,
      isActive: true,
      createdBy: adminUser._id,
    },
    {
      name: 'O-Level Mathematics & Physics Coaching',
      title: 'O-Level Mathematics & Physics Coaching',
      category: 'Tutoring',
      description: 'Focused 90-minute past-paper tutoring session.',
      minPrice: 1500,
      maxPrice: 3000,
      durationMinutes: 90,
      isActive: true,
      createdBy: adminUser._id,
    },
    {
      name: 'Monthly Utility Bills Concierge',
      title: 'Monthly Utility Bills Concierge',
      category: 'Bills',
      description: 'Consolidated K-Electric, SSGC, and PTCL bill clearance with stamped receipt.',
      minPrice: 500,
      maxPrice: 1500,
      durationMinutes: 45,
      isActive: true,
      createdBy: adminUser._id,
    },
  ]);

  const [psAc, _psPlumb, psDoc] = await ProviderService.insertMany([
    {
      provider: demoProvider._id,
      service: svcAc._id,
      price: 2500,
      areasServed: ['Gulshan-e-Iqbal, Karachi', 'DHA Phase 6, Karachi'],
      durationMinutes: 90,
    },
    {
      provider: demoProvider._id,
      service: svcPlumb._id,
      price: 1800,
      areasServed: ['Gulshan-e-Iqbal, Karachi'],
      durationMinutes: 60,
    },
    {
      provider: sanaProvider._id,
      service: svcDoctor._id,
      price: 3500,
      areasServed: ['Clifton Block 4, Karachi', 'DHA Phase 6, Karachi'],
      durationMinutes: 45,
    },
    {
      provider: zainabProvider._id,
      service: svcTutor._id,
      price: 2000,
      areasServed: ['Johar Town, Lahore'],
      durationMinutes: 90,
    },
    {
      provider: demoProvider._id,
      service: svcBills._id,
      price: 900,
      areasServed: ['Gulshan-e-Iqbal, Karachi'],
      durationMinutes: 45,
    },
  ]);

  const tn1 = await generateTrackingNumber();
  const tn2 = await generateTrackingNumber();
  const futureDate = new Date(Date.now() + 24 * 3600 * 1000);
  const pastDate = new Date(Date.now() - 48 * 3600 * 1000);

  const b1 = await Booking.create({
    trackingNumber: tn1,
    customer: demoCustomer._id,
    provider: demoProvider._id,
    service: svcAc._id,
    providerService: psAc._id,
    category: svcAc.category,
    area: 'Gulshan-e-Iqbal, Karachi',
    address: 'House B-42, Block 13-D, Gulshan-e-Iqbal, Karachi',
    notes: 'Lounge 1.5 ton inverter AC.',
    scheduledAt: pastDate,
    durationMinutes: 90,
    amount: psAc.price,
    paymentStatus: 'Paid',
    status: 'Completed',
    hasReview: true,
    reviewRating: 5,
    statusHistory: buildConsistentHistory('Completed', demoCustomer._id, demoProvider._id, pastDate),
  });

  const b2 = await Booking.create({
    trackingNumber: tn2,
    customer: demoCustomer._id,
    provider: sanaProvider._id,
    service: svcDoctor._id,
    providerService: psDoc._id,
    category: svcDoctor.category,
    area: 'Clifton Block 4, Karachi',
    address: 'Apt 602, Sea Breeze Plaza, Clifton Block 4, Karachi',
    notes: 'Routine BP checkup.',
    scheduledAt: futureDate,
    durationMinutes: 45,
    amount: psDoc.price,
    paymentStatus: 'Unpaid',
    status: 'Accepted',
    statusHistory: buildConsistentHistory('Accepted', demoCustomer._id, sanaProvider._id, new Date()),
  });

  await Review.create({
    booking: b1._id,
    customer: demoCustomer._id,
    provider: demoProvider._id,
    service: svcAc._id,
    rating: 5,
    comment: 'Prompt arrival, clean jet wash, and cooling restored immediately.',
  });

  const rcp1 = await generateReceiptNumber();
  await WalletTransaction.create([
    {
      user: demoCustomer._id,
      booking: b1._id,
      amount: b1.amount,
      type: 'Debit',
      category: 'payment',
      idempotencyKey: `seed-pay-${tn1}`,
      receiptNumber: rcp1,
      description: `Payment for ${tn1} (${svcAc.name})`,
    },
    {
      user: demoProvider._id,
      booking: b1._id,
      amount: b1.amount,
      type: 'Credit',
      category: 'provider_payout',
      idempotencyKey: `payout:${String(b1._id)}`,
      receiptNumber: `${rcp1}-PR`,
      description: `Earnings credited for completed booking ${tn1}`,
    },
  ]);

  await Notification.insertMany([
    {
      recipient: demoCustomer._id,
      title: `Booking ${tn2} Accepted`,
      message: 'Dr. Sana Siddiqui accepted your home GP appointment.',
      type: 'booking_status',
      bookingId: b2._id,
      trackingNumber: tn2,
      isRead: false,
    },
    {
      recipient: adminUser._id,
      title: 'Provider Verification Pending',
      message: `${pendingProvider.name} is awaiting Admin verification.`,
      type: 'verification',
      isRead: false,
    },
  ]);

  return {
    seeded: true,
    mode: 'dynamic',
    message: 'Seeded role accounts, dynamic catalogue services, provider offerings, and sample bookings.',
  };
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  (async () => {
    try {
      await connectDB();
      const result = await seedDatabase({ forceReset: true });
      console.log(result.message);
      await disconnectDB();
      process.exit(0);
    } catch (error) {
      console.error('Seed error:', error);
      process.exit(1);
    }
  })();
}
