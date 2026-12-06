import express from 'express';
import {
  getMyNotifications,
  markNotificationsRead,
} from '../controller/notificationController.js';
import { authorize, protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { markNotificationsSchema } from '../utils/validationSchemas.js';

const router = express.Router();

router.use(protect, authorize('Customer', 'Provider', 'Admin'));

router.get('/', getMyNotifications);
router.patch('/read', validate(markNotificationsSchema), markNotificationsRead);

export default router;
