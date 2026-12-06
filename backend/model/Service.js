import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema(
  {
    externalId: {
      type: String,
      trim: true,
      index: true,
      sparse: true,
    },
    name: {
      type: String,
      required: [true, 'Service name is required'],
      trim: true,
      maxlength: 140,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 140,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      maxlength: 80,
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: 800,
    },
    minPrice: {
      type: Number,
      required: [true, 'Minimum price in PKR is required'],
      min: [50, 'Minimum catalogue price is 50 PKR'],
    },
    maxPrice: {
      type: Number,
      required: [true, 'Maximum price in PKR is required'],
      validate: {
        validator: function validateMaxPrice(val) {
          return val >= this.minPrice;
        },
        message: 'maxPrice must be greater than or equal to minPrice',
      },
    },
    durationMinutes: {
      type: Number,
      default: 60,
      min: 15,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

serviceSchema.pre('validate', function syncNameAndTitle() {
  if (!this.name && this.title) {
    this.name = this.title;
  }
  if (!this.title && this.name) {
    this.title = this.name;
  }
});

serviceSchema.index({ category: 1, isActive: 1 });
serviceSchema.index({ name: 1, category: 1 }, { unique: true });

const Service = mongoose.models.Service || mongoose.model('Service', serviceSchema);
export default Service;
