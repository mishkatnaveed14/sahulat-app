import express from 'express';
import {
  createBooking,
  getBookingById,
  getBookingByTrackingNumber,
  getPublicTrackingInfo,
  listBookings,
  submitBookingReview,
  updateBookingStatus,
} from '../controller/bookingController.js';
import { authorize, ownsBooking, protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createBookingSchema,
  createReviewSchema,
  updateBookingStatusSchema,
} from '../utils/validationSchemas.js';

const router = express.Router();

// Public QR receipt tracking route (strictly non-PII limited fields)
router.get('/public-track/:trackingNumber', getPublicTrackingInfo);

router.use(protect);

router.post('/', authorize('Customer'), validate(createBookingSchema), createBooking);
router.get('/', authorize('Customer', 'Provider', 'Admin'), listBookings);
router.get(
  '/track/:trackingNumber',
  authorize('Customer', 'Provider', 'Admin'),
  getBookingByTrackingNumber
);
router.get(
  '/:id',
  authorize('Customer', 'Provider', 'Admin'),
  ownsBooking,
  getBookingById
);
router.patch(
  '/:id/status',
  authorize('Customer', 'Provider', 'Admin'),
  ownsBooking,
  validate(updateBookingStatusSchema),
  updateBookingStatus
);
router.post(
  '/:id/review',
  authorize('Customer'),
  ownsBooking,
  validate(createReviewSchema),
  submitBookingReview
);

export default router;
