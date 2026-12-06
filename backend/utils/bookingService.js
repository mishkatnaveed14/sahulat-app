import Booking from '../model/Booking.js';
import User from '../model/User.js';
import WalletTransaction from '../model/WalletTransaction.js';
import { generateReceiptNumber } from './generateTrackingNumber.js';
import { createAndEmitNotification } from './socketEmitter.js';

export const ALLOWED_TRANSITIONS = {
  Requested: ['Accepted', 'Cancelled'],
  Accepted: ['On the way', 'Cancelled'],
  'On the way': ['In Progress', 'Cancelled'],
  'In Progress': ['Completed'],
  Completed: [],
  Cancelled: [],
};

export function calculateCancellationFee(booking, now = new Date()) {
  const scheduledMs = new Date(booking.scheduledAt).getTime();
  const hoursUntilScheduled = (scheduledMs - now.getTime()) / (1000 * 60 * 60);

  // Free cancellation up to 2 hours before scheduledAt
  if (hoursUntilScheduled >= 2) {
    return 0;
  }

  // Within 2 hours: PKR 200 fee for Home Services, none for Health / Education / Tutoring
  const cat = String(booking.category || '').toLowerCase();
  if (cat.includes('home')) {
    return Math.min(200, Number(booking.amount) || 0);
  }
  return 0;
}

export async function hasProviderSlotConflict(
  providerId,
  scheduledAt,
  durationMinutes = 60,
  excludeBookingId = null
) {
  if (!providerId) return false;
  const start = new Date(scheduledAt);
  const dur = Math.max(15, Number(durationMinutes) || 60);
  const end = new Date(start.getTime() + dur * 60 * 1000);

  const windowStart = new Date(start.getTime() - 4 * 60 * 60 * 1000);
  const windowEnd = new Date(end.getTime() + 4 * 60 * 60 * 1000);

  const query = {
    provider: providerId,
    status: { $nin: ['Cancelled', 'Completed'] },
    scheduledAt: { $gte: windowStart, $lte: windowEnd },
  };
  if (excludeBookingId) {
    query._id = { $ne: excludeBookingId };
  }

  const nearby = await Booking.find(query).select('scheduledAt durationMinutes').lean();
  for (const b of nearby) {
    const bStart = new Date(b.scheduledAt).getTime();
    const bEnd = bStart + (Math.max(15, Number(b.durationMinutes) || 60) * 60 * 1000);
    if (start.getTime() < bEnd && end.getTime() > bStart) {
      return true;
    }
  }
  return false;
}

export async function appendBookingStatusHistory({
  bookingId,
  expectedCurrentStatus,
  nextStatus,
  changedBy,
  changedByRole,
  note,
  extraCondition = {},
  extraSet = {},
}) {
  const historyEntry = {
    status: nextStatus,
    changedBy,
    changedByRole,
    timestamp: new Date(),
    note: note || `Status updated to ${nextStatus} by ${changedByRole}.`,
  };

  const updated = await Booking.findOneAndUpdate(
    {
      _id: bookingId,
      status: expectedCurrentStatus,
      ...extraCondition,
    },
    {
      $set: {
        status: nextStatus,
        ...extraSet,
      },
      $push: {
        statusHistory: historyEntry,
      },
    },
    {
      returnDocument: 'after',
      runValidators: true,
      allowHistoryPush: true,
    }
  )
    .populate('customer', 'name email area phone')
    .populate('provider', 'name email area phone isVerified verificationStatus category')
    .populate('service', 'name title category minPrice maxPrice durationMinutes');

  return updated;
}

export async function creditProviderOnCompletion(booking) {
  if (
    !booking ||
    booking.status !== 'Completed' ||
    booking.paymentStatus !== 'Paid' ||
    !booking.provider
  ) {
    return null;
  }

  const providerId = booking.provider._id || booking.provider;
  const payoutKey = `payout:${String(booking._id)}`;

  const existingPayout = await WalletTransaction.findOne({ idempotencyKey: payoutKey });
  if (existingPayout) {
    return existingPayout;
  }

  const receiptNumber = await generateReceiptNumber();

  try {
    const tx = await WalletTransaction.create({
      user: providerId,
      booking: booking._id,
      amount: booking.amount,
      type: 'Credit',
      category: 'provider_payout',
      idempotencyKey: payoutKey,
      receiptNumber: `${receiptNumber}-PR`,
      description: `Earnings credited for completed booking ${booking.trackingNumber}`,
    });

    await User.findByIdAndUpdate(providerId, {
      $inc: { walletBalance: booking.amount },
    });

    await createAndEmitNotification({
      recipientId: providerId,
      title: `Earnings Credited (${booking.trackingNumber})`,
      message: `PKR ${booking.amount.toLocaleString()} credited to your wallet upon job completion.`,
      type: 'payment',
      bookingId: booking._id,
      trackingNumber: booking.trackingNumber,
    });

    return tx;
  } catch (err) {
    if (err.code === 11000) {
      return WalletTransaction.findOne({ idempotencyKey: payoutKey });
    }
    throw err;
  }
}

export async function processCancellationRefund(booking, fee) {
  if (!booking || booking.paymentStatus !== 'Paid') {
    return { refunded: 0, transaction: null };
  }

  const refundAmount = Math.max(0, (Number(booking.amount) || 0) - fee);
  const refundKey = `refund:${String(booking._id)}`;

  const existingRefund = await WalletTransaction.findOne({ idempotencyKey: refundKey });
  if (existingRefund) {
    return { refunded: existingRefund.amount, transaction: existingRefund };
  }

  const customerId = booking.customer._id || booking.customer;
  const newPaymentStatus = fee > 0 ? 'Partially Refunded' : 'Refunded';

  await Booking.updateOne(
    { _id: booking._id },
    {
      $set: {
        paymentStatus: newPaymentStatus,
        cancellationFee: fee,
        refundAmount,
      },
    }
  );

  if (refundAmount === 0) {
    return { refunded: 0, transaction: null };
  }

  const receiptNumber = await generateReceiptNumber();
  const tx = await WalletTransaction.create({
    user: customerId,
    booking: booking._id,
    amount: refundAmount,
    type: 'Credit',
    category: 'refund',
    idempotencyKey: refundKey,
    receiptNumber: `${receiptNumber}-RF`,
    description:
      fee > 0
        ? `Refund for cancelled ${booking.trackingNumber} (PKR ${fee} late cancellation fee applied)`
        : `Full refund for cancelled ${booking.trackingNumber}`,
  });

  await User.findByIdAndUpdate(customerId, {
    $inc: { walletBalance: refundAmount },
  });

  await createAndEmitNotification({
    recipientId: customerId,
    title: `Refund Processed (${booking.trackingNumber})`,
    message: `PKR ${refundAmount.toLocaleString()} refunded to your Sahulat Wallet${
      fee > 0 ? ` (after PKR ${fee} cancellation fee)` : ''
    }.`,
    type: 'refund',
    bookingId: booking._id,
    trackingNumber: booking.trackingNumber,
  });

  return { refunded: refundAmount, transaction: tx };
}
