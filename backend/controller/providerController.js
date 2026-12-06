import mongoose from 'mongoose';
import Service from '../model/Service.js';
import ProviderService from '../model/ProviderService.js';
import Booking from '../model/Booking.js';
import Review from '../model/Review.js';
import User from '../model/User.js';
import WalletTransaction from '../model/WalletTransaction.js';
import { persistUploadedFile } from '../middleware/uploadMiddleware.js';
import { parsePagination } from '../middleware/validateMiddleware.js';
import { createAndEmitNotification, emitToAdmins } from '../utils/socketEmitter.js';
import { serializeUser } from './authController.js';

function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listMarketplaceServices(req, res, next) {
  try {
    const {
      category,
      service,
      area,
      verifiedOnly,
      minRating,
      search,
      sort = 'newest',
    } = req.query;
    const { page, limit, skip } = parsePagination(req.query);

    // Resolve matching Service catalogue IDs first (no N+1)
    const serviceFilter = { isActive: true };
    if (typeof category === 'string' && category && category !== 'All') {
      serviceFilter.category = category;
    }
    if (typeof service === 'string' && mongoose.isValidObjectId(service)) {
      serviceFilter._id = new mongoose.Types.ObjectId(service);
    }

    const matchingServices = await Service.find(serviceFilter).lean();
    const serviceIds = matchingServices.map((s) => s._id);

    // Resolve matching Provider IDs (non-blocked, verified filter, minRating filter)
    const providerFilter = { role: 'Provider', isBlocked: false };
    if (verifiedOnly === 'true') {
      providerFilter.verificationStatus = 'Approved';
      providerFilter.isVerified = true;
    }
    const minRatingNum = Number(minRating);
    if (Number.isFinite(minRatingNum) && minRatingNum > 0) {
      providerFilter.ratingAverage = { $gte: minRatingNum };
    }

    const matchingProviders = await User.find(providerFilter).select('_id').lean();
    const providerIds = matchingProviders.map((p) => p._id);

    const offeringFilter = {
      isActive: true,
      service: { $in: serviceIds },
      provider: { $in: providerIds },
    };

    if (typeof area === 'string' && area && area !== 'All') {
      offeringFilter.areasServed = { $regex: escapeRegex(area.trim()), $options: 'i' };
    }

    if (typeof search === 'string' && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      const [textServices, textProviders] = await Promise.all([
        Service.find({
          _id: { $in: serviceIds },
          $or: [{ name: rx }, { description: rx }, { category: rx }],
        })
          .select('_id')
          .lean(),
        User.find({
          _id: { $in: providerIds },
          $or: [{ name: rx }, { bio: rx }, { area: rx }],
        })
          .select('_id')
          .lean(),
      ]);

      offeringFilter.$or = [
        { customDescription: rx },
        { areasServed: rx },
        { service: { $in: textServices.map((s) => s._id) } },
        { provider: { $in: textProviders.map((p) => p._id) } },
      ];
    }

    const sortMap = {
      price_asc: { price: 1 },
      price_desc: { price: -1 },
      newest: { createdAt: -1 },
    };
    const mongoSort = sortMap[sort] || { createdAt: -1 };

    const [total, rawOfferings] = await Promise.all([
      ProviderService.countDocuments(offeringFilter),
      ProviderService.find(offeringFilter)
        .populate('service', 'name title category description minPrice maxPrice durationMinutes')
        .populate(
          'provider',
          'name email area areasServed phone isVerified verificationStatus category bio ratingAverage ratingCount availability'
        )
        .sort(mongoSort)
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    let offerings = rawOfferings.map((off) => ({
      _id: off._id,
      providerServiceId: off._id,
      serviceId: off.service?._id,
      title: off.service?.name || off.service?.title || 'Service',
      name: off.service?.name || off.service?.title || 'Service',
      category: off.service?.category || off.provider?.category || '',
      description: off.customDescription || off.service?.description || '',
      price: off.price,
      minPrice: off.service?.minPrice,
      maxPrice: off.service?.maxPrice,
      durationMinutes: off.durationMinutes || off.service?.durationMinutes || 60,
      area: off.areasServed?.[0] || off.provider?.area || '',
      areasServed: off.areasServed || [],
      provider: off.provider,
      isActive: off.isActive,
      createdAt: off.createdAt,
    }));

    if (sort === 'rating_desc') {
      offerings = offerings.sort(
        (a, b) => (b.provider?.ratingAverage || 0) - (a.provider?.ratingAverage || 0)
      );
    }

    return res.status(200).json({
      services: offerings,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function listCatalogueServices(req, res, next) {
  try {
    const { category } = req.query;
    const filter = { isActive: true };
    if (typeof category === 'string' && category && category !== 'All') {
      filter.category = category;
    }
    const catalogue = await Service.find(filter).sort({ category: 1, name: 1 }).lean();
    return res.status(200).json({ catalogue });
  } catch (error) {
    next(error);
  }
}

export async function getMyServices(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const [total, raw] = await Promise.all([
      ProviderService.countDocuments({ provider: req.user._id }),
      ProviderService.find({ provider: req.user._id })
        .populate('service', 'name title category description minPrice maxPrice durationMinutes isActive')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const services = raw.map((off) => ({
      _id: off._id,
      serviceId: off.service?._id,
      title: off.service?.name || off.service?.title,
      category: off.service?.category,
      description: off.customDescription || off.service?.description,
      price: off.price,
      minPrice: off.service?.minPrice,
      maxPrice: off.service?.maxPrice,
      durationMinutes: off.durationMinutes,
      area: off.areasServed?.[0] || req.user.area,
      areasServed: off.areasServed,
      isActive: off.isActive,
      createdAt: off.createdAt,
    }));

    return res.status(200).json({
      services,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    next(error);
  }
}

export async function createProviderService(req, res, next) {
  try {
    const { serviceId, price, areasServed, durationMinutes, customDescription } = req.body;

    if (!mongoose.isValidObjectId(serviceId)) {
      return res.status(400).json({ message: 'Valid catalogue serviceId is required.' });
    }

    const catalogueService = await Service.findOne({ _id: serviceId, isActive: true });
    if (!catalogueService) {
      return res.status(404).json({ message: 'Catalogue service not found or inactive.' });
    }

    const numericPrice = Math.round(Number(price));
    if (
      !Number.isFinite(numericPrice) ||
      numericPrice < catalogueService.minPrice ||
      numericPrice > catalogueService.maxPrice
    ) {
      return res.status(422).json({
        message: `Price must be between PKR ${catalogueService.minPrice.toLocaleString()} and PKR ${catalogueService.maxPrice.toLocaleString()} for "${catalogueService.name}".`,
      });
    }

    const resolvedAreas =
      Array.isArray(areasServed) && areasServed.length > 0
        ? areasServed.map((a) => String(a).trim()).filter(Boolean)
        : req.user.areasServed?.length
        ? req.user.areasServed
        : req.user.area
        ? [req.user.area]
        : [];

    if (resolvedAreas.length === 0) {
      return res.status(422).json({
        message: 'At least one served area is required.',
      });
    }

    const offering = await ProviderService.findOneAndUpdate(
      { provider: req.user._id, service: catalogueService._id },
      {
        $set: {
          price: numericPrice,
          areasServed: resolvedAreas,
          durationMinutes:
            Number(durationMinutes) >= 15
              ? Number(durationMinutes)
              : catalogueService.durationMinutes,
          customDescription: customDescription?.trim() || '',
          isActive: true,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    ).populate('service', 'name title category description minPrice maxPrice durationMinutes');

    return res.status(201).json({
      service: {
        _id: offering._id,
        serviceId: offering.service._id,
        title: offering.service.name,
        category: offering.service.category,
        description: offering.customDescription || offering.service.description,
        price: offering.price,
        minPrice: offering.service.minPrice,
        maxPrice: offering.service.maxPrice,
        durationMinutes: offering.durationMinutes,
        area: offering.areasServed[0],
        areasServed: offering.areasServed,
        isActive: offering.isActive,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProviderProfile(req, res, next) {
  try {
    const { name, phone, area, areasServed, category, bio } = req.body;
    const updates = {};
    if (typeof name === 'string' && name.trim()) updates.name = name.trim();
    if (typeof phone === 'string') updates.phone = phone.trim();
    if (typeof area === 'string' && area.trim()) updates.area = area.trim();
    if (Array.isArray(areasServed)) {
      updates.areasServed = areasServed.map((a) => String(a).trim()).filter(Boolean);
    }
    if (typeof category === 'string' && category.trim()) updates.category = category.trim();
    if (typeof bio === 'string') updates.bio = bio.trim();

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    ).select('-password');

    return res.status(200).json({ user: serializeUser(updated) });
  } catch (error) {
    next(error);
  }
}

export async function uploadProviderDocuments(req, res, next) {
  try {
    const files = req.files || [];
    if (!files.length) {
      return res.status(400).json({
        message: 'Please attach at least one CNIC or certificate file.',
      });
    }

    const uploadedDocs = [];
    for (const file of files) {
      const saved = await persistUploadedFile(file);
      uploadedDocs.push(saved);
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'Provider account not found.' });
    }

    user.documents.push(...uploadedDocs);
    user.verificationStatus = 'Pending';
    user.isVerified = false;
    user.verificationNote = 'Documents submitted for Admin review.';
    await user.save();

    const admins = await User.find({ role: 'Admin', isBlocked: false }).select('_id');
    await Promise.all(
      admins.map((admin) =>
        createAndEmitNotification({
          recipientId: admin._id,
          title: 'Provider Verification Request',
          message: `${user.name} (${user.category || 'General'}) uploaded ${uploadedDocs.length} verification document(s).`,
          type: 'verification',
        })
      )
    );
    emitToAdmins('provider:verificationRequested', {
      providerId: String(user._id),
      name: user.name,
    });

    return res.status(200).json({
      message: 'Documents uploaded successfully and queued for Admin review.',
      documents: user.documents,
      verificationStatus: user.verificationStatus,
      isVerified: user.isVerified,
    });
  } catch (error) {
    next(error);
  }
}

export async function getProviderEarnings(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const baseFilter = {
      user: req.user._id,
      type: 'Credit',
    };

    const [totalCount, paginatedTx, allCreditTx] = await Promise.all([
      WalletTransaction.countDocuments(baseFilter),
      WalletTransaction.find(baseFilter)
        .populate({
          path: 'booking',
          select: 'trackingNumber scheduledAt area status service',
          populate: { path: 'service', select: 'name title category' },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      WalletTransaction.find(baseFilter)
        .populate({
          path: 'booking',
          select: 'service',
          populate: { path: 'service', select: 'name title category' },
        })
        .lean(),
    ]);

    let totalEarnings = 0;
    let thisMonthEarnings = 0;
    const perServiceMap = {};

    for (const tx of allCreditTx) {
      totalEarnings += tx.amount;
      if (new Date(tx.createdAt) >= startOfMonth) {
        thisMonthEarnings += tx.amount;
      }
      const svcName =
        tx.booking?.service?.name || tx.booking?.service?.title || 'Other Service';
      if (!perServiceMap[svcName]) {
        perServiceMap[svcName] = { service: svcName, totalAmount: 0, count: 0 };
      }
      perServiceMap[svcName].totalAmount += tx.amount;
      perServiceMap[svcName].count += 1;
    }

    return res.status(200).json({
      walletBalance: req.user.walletBalance,
      totalEarnings,
      thisMonthEarnings,
      perService: Object.values(perServiceMap).sort((a, b) => b.totalAmount - a.totalAmount),
      transactions: paginatedTx,
      pagination: {
        page,
        limit,
        total: totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function toggleProviderService(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid offering ID.' });
    }
    const updated = await ProviderService.findOneAndUpdate(
      { _id: id, provider: req.user._id },
      { $set: { isActive: Boolean(req.body.isActive) } },
      { returnDocument: 'after' }
    ).populate('service', 'name title category description minPrice maxPrice durationMinutes');

    if (!updated) {
      return res.status(404).json({ message: 'Service offering not found for your account.' });
    }

    return res.status(200).json({
      service: {
        _id: updated._id,
        serviceId: updated.service?._id,
        title: updated.service?.name || updated.service?.title,
        category: updated.service?.category,
        description: updated.customDescription || updated.service?.description,
        price: updated.price,
        minPrice: updated.service?.minPrice,
        maxPrice: updated.service?.maxPrice,
        durationMinutes: updated.durationMinutes,
        area: updated.areasServed?.[0] || req.user.area,
        areasServed: updated.areasServed,
        isActive: updated.isActive,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProviderAvailability(req, res, next) {
  try {
    const { workingDays, startTime, endTime, isAcceptingBookings } = req.body;
    const [sh, sm] = startTime.split(':').map(Number);
    const [eh, em] = endTime.split(':').map(Number);
    if (sh * 60 + sm >= eh * 60 + em) {
      return res.status(422).json({ message: 'End time must be after start time.' });
    }

    const uniqueDays = Array.from(new Set(workingDays.map(Number))).sort((a, b) => a - b);

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      {
        $set: {
          availability: {
            workingDays: uniqueDays,
            startTime,
            endTime,
            isAcceptingBookings: isAcceptingBookings !== false,
          },
        },
      },
      { returnDocument: 'after', runValidators: true }
    ).select('-password');

    return res.status(200).json({
      message: 'Availability schedule updated.',
      user: serializeUser(updated),
      availability: updated.availability,
    });
  } catch (error) {
    next(error);
  }
}

export async function getProviderBusySlots(req, res, next) {
  try {
    const { providerId } = req.params;
    if (!mongoose.isValidObjectId(providerId)) {
      return res.status(400).json({ message: 'Invalid provider identifier.' });
    }

    const provider = await User.findOne({ _id: providerId, role: 'Provider' })
      .select('name availability isVerified verificationStatus')
      .lean();

    if (!provider) {
      return res.status(404).json({ message: 'Provider not found.' });
    }

    const now = new Date();
    const horizon = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

    const activeBookings = await Booking.find({
      provider: providerId,
      status: { $nin: ['Cancelled', 'Completed'] },
      scheduledAt: { $gte: new Date(now.getTime() - 2 * 60 * 60 * 1000), $lte: horizon },
    })
      .select('scheduledAt durationMinutes status')
      .sort({ scheduledAt: 1 })
      .lean();

    const busySlots = activeBookings.map((b) => {
      const start = new Date(b.scheduledAt);
      const dur = Math.max(15, Number(b.durationMinutes) || 60);
      const end = new Date(start.getTime() + dur * 60 * 1000);
      return {
        start: start.toISOString(),
        end: end.toISOString(),
        durationMinutes: dur,
      };
    });

    return res.status(200).json({
      availability: provider.availability || {
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        startTime: '00:00',
        endTime: '23:59',
        isAcceptingBookings: true,
      },
      busySlots,
    });
  } catch (error) {
    next(error);
  }
}

export async function getProviderReviews(req, res, next) {
  try {
    const { providerId } = req.params;
    if (!mongoose.isValidObjectId(providerId)) {
      return res.status(400).json({ message: 'Invalid provider identifier.' });
    }

    const { page, limit, skip } = parsePagination(req.query);
    const provider = await User.findOne({ _id: providerId, role: 'Provider' })
      .select('name ratingAverage ratingCount')
      .lean();

    if (!provider) {
      return res.status(404).json({ message: 'Provider not found.' });
    }

    const [total, reviews] = await Promise.all([
      Review.countDocuments({ provider: providerId }),
      Review.find({ provider: providerId })
        .populate('customer', 'name area')
        .populate('service', 'name title category')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return res.status(200).json({
      ratingAverage: provider.ratingAverage || 0,
      ratingCount: provider.ratingCount || 0,
      reviews,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    next(error);
  }
}
