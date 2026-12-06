import mongoose from 'mongoose';

export const BOOKING_STATUSES = [
  'Requested',
  'Accepted',
  'On the way',
  'In Progress',
  'Completed',
  'Cancelled',
];

const statusHistoryItemSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      required: true,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    changedByRole: {
      type: String,
      enum: ['Customer', 'Provider', 'Admin'],
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      required: true,
    },
    note: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { _id: true }
);

const bookingSchema = new mongoose.Schema(
  {
    externalId: {
      type: String,
      trim: true,
      index: true,
      sparse: true,
    },
    trackingNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    providerService: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProviderService',
      default: null,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    isOpenRequest: {
      type: Boolean,
      default: false,
    },
    area: {
      type: String,
      required: true,
      trim: true,
    },
    address: {
      type: String,
      required: [true, 'Service address is required'],
      trim: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    scheduledAt: {
      type: Date,
      required: [true, 'Scheduled date/time is required'],
    },
    durationMinutes: {
      type: Number,
      default: 60,
      min: 15,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentStatus: {
      type: String,
      enum: ['Unpaid', 'Paid', 'Refunded', 'Partially Refunded'],
      default: 'Unpaid',
    },
    cancellationFee: {
      type: Number,
      default: 0,
      min: 0,
    },
    refundAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    cancellationReason: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      default: 'Requested',
    },
    statusHistory: {
      type: [statusHistoryItemSchema],
      default: [],
    },
    hasReview: {
      type: Boolean,
      default: false,
    },
    reviewRating: {
      type: Number,
      default: null,
      min: 1,
      max: 5,
    },
  },
  { timestamps: true }
);

// Snapshot original statusHistory on document load to enforce strict append-only immutability
bookingSchema.post('init', function captureOriginalHistory(doc) {
  doc._originalStatusHistory = doc.statusHistory.map((item) => ({
    status: item.status,
    changedBy: String(item.changedBy),
    changedByRole: item.changedByRole,
    timestamp: item.timestamp ? new Date(item.timestamp).getTime() : 0,
    note: item.note || '',
  }));
});

bookingSchema.pre('save', async function enforceAppendOnlyHistory() {
  if (this.isNew) {
    return;
  }

  const original = this._originalStatusHistory || [];
  if (this.statusHistory.length < original.length) {
    throw new Error(
      'statusHistory is strictly immutable: historical entries cannot be deleted.'
    );
  }

  for (let i = 0; i < original.length; i += 1) {
    const prev = original[i];
    const curr = this.statusHistory[i];
    if (
      !curr ||
      curr.status !== prev.status ||
      String(curr.changedBy) !== prev.changedBy ||
      curr.changedByRole !== prev.changedByRole ||
      new Date(curr.timestamp).getTime() !== prev.timestamp ||
      (curr.note || '') !== prev.note
    ) {
      throw new Error(
        'statusHistory is strictly immutable: historical entries cannot be edited.'
      );
    }
  }
});

async function blockDirectHistoryMutation() {
  const update = this.getUpdate() || {};
  const blockedOps = ['$unset', '$pull', '$pullAll', '$pop'];
  for (const op of blockedOps) {
    if (
      update[op] &&
      ('statusHistory' in update[op] ||
        Object.keys(update[op]).some((k) => k.startsWith('statusHistory.')))
    ) {
      throw new Error(
        'statusHistory is strictly append-only: destructive updates are forbidden.'
      );
    }
  }
  const setFields = { ...(update.$set || {}), ...update };
  if (
    Object.keys(setFields).some(
      (k) => k === 'statusHistory' || k.startsWith('statusHistory.')
    )
  ) {
    throw new Error(
      'statusHistory is strictly append-only: overwriting history entries is forbidden.'
    );
  }

  if (update.$push && !this.getOptions()?.allowHistoryPush) {
    if (
      'statusHistory' in update.$push ||
      Object.keys(update.$push).some((k) => k.startsWith('statusHistory'))
    ) {
      throw new Error(
        'statusHistory may only be appended through the authorized booking service.'
      );
    }
  }
}

async function blockBookingDeletion() {
  throw new Error('Bookings are audit records and can never be deleted.');
}

bookingSchema.pre('findOneAndUpdate', blockDirectHistoryMutation);
bookingSchema.pre('updateOne', blockDirectHistoryMutation);
bookingSchema.pre('updateMany', blockDirectHistoryMutation);
bookingSchema.pre('deleteOne', { document: false, query: true }, blockBookingDeletion);
bookingSchema.pre('deleteOne', { document: true, query: false }, blockBookingDeletion);
bookingSchema.pre('deleteMany', blockBookingDeletion);
bookingSchema.pre('findOneAndDelete', blockBookingDeletion);

bookingSchema.index({ customer: 1, createdAt: -1 });
bookingSchema.index({ provider: 1, scheduledAt: 1 });
bookingSchema.index({ status: 1, category: 1, area: 1 });
bookingSchema.index({ createdAt: -1 });
bookingSchema.index({ paymentStatus: 1, status: 1 });

const Booking = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
export default Booking;
