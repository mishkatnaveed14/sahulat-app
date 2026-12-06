import mongoose from 'mongoose';

const providerServiceSchema = new mongoose.Schema(
  {
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    price: {
      type: Number,
      required: [true, 'Service offering price in PKR is required'],
      min: [50, 'Price must be at least 50 PKR'],
    },
    areasServed: {
      type: [String],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one served area is required.',
      },
    },
    durationMinutes: {
      type: Number,
      default: 60,
      min: 15,
    },
    customDescription: {
      type: String,
      trim: true,
      default: '',
      maxlength: 600,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

providerServiceSchema.index({ provider: 1, service: 1 }, { unique: true });
providerServiceSchema.index({ service: 1, isActive: 1, price: 1 });
providerServiceSchema.index({ areasServed: 1, isActive: 1 });

const ProviderService =
  mongoose.models.ProviderService ||
  mongoose.model('ProviderService', providerServiceSchema);

export default ProviderService;
