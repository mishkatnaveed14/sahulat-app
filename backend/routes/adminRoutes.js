import express from 'express';
import {
  createAdminService,
  getAdminStats,
  listAdminBookings,
  listAdminServices,
  listProvidersForAdmin,
  listUsersForAdmin,
  setUserBlockStatus,
  updateAdminService,
  verifyProviderDecision,
} from '../controller/adminController.js';
import { authorize, protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  adminCreateServiceSchema,
  adminUpdateServiceSchema,
  blockUserSchema,
  verifyProviderSchema,
} from '../utils/validationSchemas.js';

const router = express.Router();

router.use(protect, authorize('Admin'));

router.get('/stats', getAdminStats);
router.get('/dashboard', getAdminStats);
router.get('/bookings', listAdminBookings);
router.get('/users', listUsersForAdmin);
router.patch('/users/:id/block', validate(blockUserSchema), setUserBlockStatus);
router.get('/providers', listProvidersForAdmin);
router.patch('/providers/:id/verify', validate(verifyProviderSchema), verifyProviderDecision);
router.get('/services', listAdminServices);
router.post('/services', validate(adminCreateServiceSchema), createAdminService);
router.patch('/services/:id', validate(adminUpdateServiceSchema), updateAdminService);

export default router;
