import express from 'express';
import {
  getDynamicAreas,
  getDynamicCategories,
  getMarketplacePreview,
} from '../controller/metaController.js';

const router = express.Router();

router.get('/categories', getDynamicCategories);
router.get('/areas', getDynamicAreas);
router.get('/marketplace-preview', getMarketplacePreview);

export default router;
