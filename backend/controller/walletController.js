import mongoose from 'mongoose';
import Booking from '../model/Booking.js';
import User from '../model/User.js';
import WalletTransaction from '../model/WalletTransaction.js';
import { isReplicaSet } from '../config/db.js';
import { generateReceiptNumber } from '../utils/generateTrackingNumber.js';
import { parsePagination } from '../middleware/validateMiddleware.js';
import { creditProviderOnCompletion } from '../utils/bookingService.js';
import { createAndEmitNotification, emitToUser } from '../utils/socketEmitter.js';

export async function getWalletSummary(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { user: req.user._id };

    const [total, transactions] = await Promise.all([
      WalletTransaction.countDocuments(filter),
      WalletTransaction.find(filter)
        .populate({
          path: 'booking',
          select: 'trackingNumber amount status paymentStatus scheduledAt area',
          populate: { path: 'service', select: 'name title category' },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return res.status(200).json({
      walletBalance: req.user.walletBalance,
      transactions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function topUpSimulatedWallet(req, res, next) {
  try {
    const maxCap = Number(process.env.TOPUP_MAX_PKR) || 50000;
    const amount = Math.round(Number(req.body.amount));
    if (!Number.isFinite(amount) || amount < 500 || amount > maxCap) {
      return res.status(422).json({
        message: `Simulated top-up amount must be between 500 and ${maxCap.toLocaleString()} PKR.`,
      });
    }

    const receiptNumber = await generateReceiptNumber();
    const idempotencyKey = `topup-${String(req.user._id)}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $inc: { walletBalance: amount } },
      { returnDocument: 'after' }
    ).select('-password');

    const transaction = await WalletTransaction.create({
      user: req.user._id,
      booking: null,
      amount,
      type: 'Credit',
      category: 'topup',
      idempotencyKey,
      receiptNumber: `${receiptNumber}-TP`,
      description: `Simulated Sahulat Wallet top-up`,
    });

    return res.status(200).json({
      message: `Added PKR ${amount.toLocaleString()} to your Sahulat Wallet.`,
      walletBalance: updated.walletBalance,
      transaction,
    });
  } catch (error) {
    next(error);
  }
}

export async function payBookingWithWallet(req, res, next) {
  try {
    const { bookingId } = req.body;
    const rawKey = req.headers['idempotency-key'] || req.body.idempotencyKey;
    const idempotencyKey = typeof rawKey === 'string' ? rawKey.trim() : '';

    if (!mongoose.isValidObjectId(bookingId)) {
      return res.status(400).json({ message: 'Valid bookingId is required.' });
    }
    if (!idempotencyKey || idempotencyKey.length < 8) {
      return res.status(422).json({
        message: 'A valid Idempotency-Key header or body field (min 8 chars) is required.',
      });
    }

    // 1. Idempotency check before debiting
    const existingTx = await WalletTransaction.findOne({ idempotencyKey }).populate({
      path: 'booking',
      populate: [
        { path: 'customer', select: 'name email area phone' },
        { path: 'provider', select: 'name email area phone isVerified category' },
        { path: 'service', select: 'name title category minPrice maxPrice durationMinutes' },
      ],
    });

    if (existingTx) {
      if (String(existingTx.user) !== String(req.user._id)) {
        return res.status(403).json({ message: 'Idempotency-Key belongs to a different user.' });
      }
      const freshUser = await User.findById(req.user._id).select('walletBalance');
      return res.status(200).json({
        idempotentReplay: true,
        message: 'Payment already completed earlier; returning existing receipt safely.',
        transaction: existingTx,
        booking: existingTx.booking,
        walletBalance: freshUser?.walletBalance ?? req.user.walletBalance,
      });
    }

    // 2. Ownership & eligibility check
    const booking = await Booking.findById(bookingId)
      .populate('service', 'name title category')
      .populate('provider', 'name');

    if (!booking) {
      return res.status(404).json({ message: 'Booking not found.' });
    }
    if (String(booking.customer) !== String(req.user._id)) {
      return res.status(403).json({ message: 'You can only pay for your own bookings.' });
    }
    if (booking.status === 'Cancelled') {
      return res.status(409).json({ message: 'Cancelled bookings cannot be paid.' });
    }
    if (booking.paymentStatus !== 'Unpaid') {
      const priorDebit = await WalletTransaction.findOne({
        booking: booking._id,
        user: req.user._id,
        type: 'Debit',
      });
      return res.status(409).json({
        message: 'This booking has already been paid.',
        receiptNumber: priorDebit?.receiptNumber || null,
      });
    }

    const useTx = await isReplicaSet();
    let debitTx = null;
    let updatedBalance = 0;

    if (useTx) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const debited = await User.findOneAndUpdate(
            { _id: req.user._id, walletBalance: { $gte: booking.amount } },
            { $inc: { walletBalance: -booking.amount } },
            { returnDocument: 'after', session }
          );
          if (!debited) {
            const err = new Error(
              `Insufficient Sahulat Wallet balance. Required: PKR ${booking.amount.toLocaleString()}.`
            );
            err.statusCode = 400;
            throw err;
          }
          updatedBalance = debited.walletBalance;
          const receiptNumber = await generateReceiptNumber();
          const [createdTx] = await WalletTransaction.create(
            [
              {
                user: req.user._id,
                booking: booking._id,
                amount: booking.amount,
                type: 'Debit',
                category: 'payment',
                idempotencyKey,
                receiptNumber,
                description: `Payment for ${booking.trackingNumber} (${booking.service?.name || 'Service'})`,
              },
            ],
            { session }
          );
          debitTx = createdTx;
          await Booking.updateOne(
            { _id: booking._id, paymentStatus: 'Unpaid' },
            { $set: { paymentStatus: 'Paid' } },
            { session }
          );
        });
      } catch (err) {
        if (err.code === 11000) {
          const raceTx = await WalletTransaction.findOne({ idempotencyKey }).populate('booking');
          const currentUser = await User.findById(req.user._id).select('walletBalance');
          return res.status(200).json({
            idempotentReplay: true,
            message: 'Concurrent duplicate request handled safely without double deduction.',
            transaction: raceTx,
            booking: raceTx?.booking,
            walletBalance: currentUser?.walletBalance ?? req.user.walletBalance,
          });
        }
        throw err;
      } finally {
        await session.endSession();
      }
    } else {
      // Standalone MongoDB path: atomic conditional debit + unique idempotencyKey index + rollback on race
      const debitedCustomer = await User.findOneAndUpdate(
        { _id: req.user._id, walletBalance: { $gte: booking.amount } },
        { $inc: { walletBalance: -booking.amount } },
        { returnDocument: 'after' }
      );

      if (!debitedCustomer) {
        return res.status(400).json({
          message: `Insufficient Sahulat Wallet balance. Required: PKR ${booking.amount.toLocaleString()}.`,
        });
      }

      updatedBalance = debitedCustomer.walletBalance;
      const receiptNumber = await generateReceiptNumber();

      try {
        debitTx = await WalletTransaction.create({
          user: req.user._id,
          booking: booking._id,
          amount: booking.amount,
          type: 'Debit',
          category: 'payment',
          idempotencyKey,
          receiptNumber,
          description: `Payment for ${booking.trackingNumber} (${booking.service?.name || 'Service'})`,
        });
      } catch (err) {
        await User.findByIdAndUpdate(req.user._id, {
          $inc: { walletBalance: booking.amount },
        });
        if (err.code === 11000) {
          const raceTx = await WalletTransaction.findOne({ idempotencyKey }).populate('booking');
          const currentUser = await User.findById(req.user._id).select('walletBalance');
          return res.status(200).json({
            idempotentReplay: true,
            message: 'Concurrent duplicate request handled safely without double deduction.',
            transaction: raceTx,
            booking: raceTx?.booking,
            walletBalance: currentUser?.walletBalance ?? req.user.walletBalance,
          });
        }
        throw err;
      }

      const paidUpdate = await Booking.updateOne(
        { _id: booking._id, paymentStatus: 'Unpaid' },
        { $set: { paymentStatus: 'Paid' } }
      );

      if (paidUpdate.modifiedCount === 0) {
        // Another request with a different key already marked this booking Paid
        await User.findByIdAndUpdate(req.user._id, {
          $inc: { walletBalance: booking.amount },
        });
        await WalletTransaction.deleteOne({ _id: debitTx._id });
        return res.status(409).json({ message: 'This booking has already been paid.' });
      }
    }

    const populatedBooking = await Booking.findById(booking._id)
      .populate('customer', 'name email area phone')
      .populate('provider', 'name email area phone isVerified verificationStatus category')
      .populate('service', 'name title category minPrice maxPrice durationMinutes');

    // Credit provider earnings ONLY when booking is already Completed (otherwise credited upon completion)
    if (populatedBooking.status === 'Completed') {
      await creditProviderOnCompletion(populatedBooking);
    }

    emitToUser(req.user._id, 'booking:statusUpdated', { booking: populatedBooking });
    if (populatedBooking.provider) {
      const providerId = populatedBooking.provider._id || populatedBooking.provider;
      emitToUser(providerId, 'booking:statusUpdated', { booking: populatedBooking });
      await createAndEmitNotification({
        recipientId: providerId,
        title: `Booking Paid (${populatedBooking.trackingNumber})`,
        message: `Customer paid PKR ${populatedBooking.amount.toLocaleString()} for "${populatedBooking.service?.name || 'Service'}". Payout releases on completion.`,
        type: 'payment',
        bookingId: populatedBooking._id,
        trackingNumber: populatedBooking.trackingNumber,
      });
    }

    return res.status(200).json({
      idempotentReplay: false,
      message: 'Payment processed successfully via Sahulat Wallet.',
      transaction: debitTx,
      booking: populatedBooking,
      walletBalance: updatedBalance,
    });
  } catch (error) {
    next(error);
  }
}

export async function getBookingReceipt(req, res, next) {
  try {
    const booking = req.booking;
    const transaction = await WalletTransaction.findOne({
      booking: booking._id,
      type: 'Debit',
      category: 'payment',
    });

    const refundTransaction = await WalletTransaction.findOne({
      booking: booking._id,
      type: 'Credit',
      category: 'refund',
    });

    return res.status(200).json({
      booking,
      transaction,
      refundTransaction,
    });
  } catch (error) {
    next(error);
  }
}
