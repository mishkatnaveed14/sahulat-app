import express from 'express';
import {
  getBookingReceipt,
  getWalletSummary,
  payBookingWithWallet,
  topUpSimulatedWallet,
} from '../controller/walletController.js';
import { authorize, ownsBooking, protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { topUpSchema, walletPaySchema } from '../utils/validationSchemas.js';

const router = express.Router();

router.use(protect);

router.get('/', authorize('Customer', 'Provider'), getWalletSummary);
router.post('/topup', authorize('Customer'), validate(topUpSchema), topUpSimulatedWallet);
router.post('/pay', authorize('Customer'), validate(walletPaySchema), payBookingWithWallet);
router.get(
  '/receipt/:bookingId',
  authorize('Customer', 'Provider', 'Admin'),
  ownsBooking,
  getBookingReceipt
);

export default router;
