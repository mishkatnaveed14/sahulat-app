import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const documentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    mimeType: { type: String, default: 'application/octet-stream' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const userSchema = new mongoose.Schema(
  {
    externalId: {
      type: String,
      trim: true,
      index: true,
      sparse: true,
    },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 8,
      select: false,
    },
    role: {
      type: String,
      enum: ['Customer', 'Provider', 'Admin'],
      default: 'Customer',
      immutable: true,
    },
    area: {
      type: String,
      trim: true,
      default: '',
    },
    areasServed: {
      type: [String],
      default: [],
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    walletBalance: {
      type: Number,
      default: 10000,
      min: 0,
    },
    isBlocked: {
      type: Boolean,
      default: false,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    verificationStatus: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
    },
    verificationNote: {
      type: String,
      trim: true,
      default: '',
    },
    documents: {
      type: [documentSchema],
      default: [],
    },
    category: {
      type: String,
      trim: true,
      default: '',
    },
    bio: {
      type: String,
      trim: true,
      default: '',
    },
    ratingAverage: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    ratingCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    availability: {
      workingDays: {
        type: [Number],
        default: [0, 1, 2, 3, 4, 5, 6],
      },
      startTime: {
        type: String,
        default: '00:00',
        trim: true,
      },
      endTime: {
        type: String,
        default: '23:59',
        trim: true,
      },
      isAcceptingBookings: {
        type: Boolean,
        default: true,
      },
    },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, verificationStatus: 1 });
userSchema.index({ role: 1, category: 1, isVerified: 1 });
userSchema.index({ areasServed: 1 });
userSchema.index({ isBlocked: 1 });

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) {
    return;
  }
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.matchPassword = async function matchPassword(enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.models.User || mongoose.model('User', userSchema);
export default User;
