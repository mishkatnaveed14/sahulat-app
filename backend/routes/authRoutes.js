import express from 'express';
import {
  getMe,
  loginUser,
  logoutUser,
  registerAdmin,
  registerCustomer,
  registerProvider,
  updateMyProfile,
} from '../controller/authController.js';
import { authorize, protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  loginSchema,
  profileUpdateSchema,
  registerAdminSchema,
  registerCustomerSchema,
  registerProviderSchema,
} from '../utils/validationSchemas.js';

const router = express.Router();

router.post('/register', validate(registerCustomerSchema), registerCustomer);
router.post('/register-provider', validate(registerProviderSchema), registerProvider);
router.post('/register-admin', validate(registerAdminSchema), registerAdmin);
router.post('/login', validate(loginSchema), loginUser);
router.post('/logout', protect, authorize('Customer', 'Provider', 'Admin'), logoutUser);
router.get('/me', protect, authorize('Customer', 'Provider', 'Admin'), getMe);
router.patch(
  '/profile',
  protect,
  authorize('Customer', 'Provider', 'Admin'),
  validate(profileUpdateSchema),
  updateMyProfile
);

export default router;
