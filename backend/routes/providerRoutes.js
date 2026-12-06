import express from 'express';
import {
  createProviderService,
  getMyServices,
  getProviderBusySlots,
  getProviderEarnings,
  getProviderReviews,
  listCatalogueServices,
  listMarketplaceServices,
  toggleProviderService,
  updateProviderAvailability,
  updateProviderProfile,
  uploadProviderDocuments,
} from '../controller/providerController.js';
import { authorize, protect } from '../middleware/authMiddleware.js';
import { uploadProviderDocs } from '../middleware/uploadMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  providerAvailabilitySchema,
  providerProfileUpdateSchema,
  providerServiceSchema,
  providerServiceToggleSchema,
} from '../utils/validationSchemas.js';

const router = express.Router();

router.get(
  '/services',
  protect,
  authorize('Customer', 'Provider', 'Admin'),
  listMarketplaceServices
);
router.get(
  '/catalogue',
  protect,
  authorize('Provider', 'Admin'),
  listCatalogueServices
);
router.get('/me/services', protect, authorize('Provider'), getMyServices);
router.post(
  '/services',
  protect,
  authorize('Provider'),
  validate(providerServiceSchema),
  createProviderService
);
router.patch(
  '/services/:id',
  protect,
  authorize('Provider'),
  validate(providerServiceToggleSchema),
  toggleProviderService
);
router.patch(
  '/me/profile',
  protect,
  authorize('Provider'),
  validate(providerProfileUpdateSchema),
  updateProviderProfile
);
router.patch(
  '/me/availability',
  protect,
  authorize('Provider'),
  validate(providerAvailabilitySchema),
  updateProviderAvailability
);
router.post(
  '/documents',
  protect,
  authorize('Provider'),
  uploadProviderDocs.array('documents', 5),
  uploadProviderDocuments
);
router.get('/me/earnings', protect, authorize('Provider'), getProviderEarnings);
router.get(
  '/:providerId/busy-slots',
  protect,
  authorize('Customer', 'Provider', 'Admin'),
  getProviderBusySlots
);
router.get(
  '/:providerId/reviews',
  protect,
  authorize('Customer', 'Provider', 'Admin'),
  getProviderReviews
);

export default router;
