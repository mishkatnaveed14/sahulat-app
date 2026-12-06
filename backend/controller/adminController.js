import mongoose from 'mongoose';
import Booking from '../model/Booking.js';
import Service from '../model/Service.js';
import User from '../model/User.js';
import { parsePagination } from '../middleware/validateMiddleware.js';
import { createAndEmitNotification, emitToUser, getIO } from '../utils/socketEmitter.js';
import { serializeUser } from './authController.js';

function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function getAdminStats(_req, res, next) {
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [
      statusAgg,
      categoryAgg,
      areaAgg,
      revenueAgg,
      trendAgg,
      totalBookings,
      activeBookings,
      pendingProvidersCount,
      verifiedProvidersCount,
      totalCustomersCount,
      totalProvidersCount,
    ] = await Promise.all([
      Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Booking.aggregate([
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Booking.aggregate([
        { $group: { _id: '$area', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      // Simulated revenue: strictly sum of Paid AND Completed bookings
      Booking.aggregate([
        { $match: { paymentStatus: 'Paid', status: 'Completed' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      Booking.aggregate([
        { $match: { createdAt: { $gte: thirtyDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            bookings: { $sum: 1 },
            revenue: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$paymentStatus', 'Paid'] },
                      { $eq: ['$status', 'Completed'] },
                    ],
                  },
                  '$amount',
                  0,
                ],
              },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Booking.countDocuments({}),
      Booking.countDocuments({ status: { $nin: ['Completed', 'Cancelled'] } }),
      User.countDocuments({ role: 'Provider', verificationStatus: 'Pending' }),
      User.countDocuments({ role: 'Provider', isVerified: true }),
      User.countDocuments({ role: 'Customer' }),
      User.countDocuments({ role: 'Provider' }),
    ]);

    const statusOrder = [
      'Requested',
      'Accepted',
      'On the way',
      'In Progress',
      'Completed',
      'Cancelled',
    ];
    const statusMap = Object.fromEntries(statusAgg.map((r) => [r._id, r.count]));
    const byStatus = statusOrder.map((status) => ({
      status,
      count: statusMap[status] || 0,
    }));

    const byCategory = categoryAgg.map((r) => ({
      category: r._id || 'Uncategorized',
      count: r.count,
    }));

    const byArea = areaAgg.map((r) => ({
      area: r._id || 'Other',
      count: r.count,
    }));

    const totalSimulatedRevenue = revenueAgg[0]?.total || 0;

    return res.status(200).json({
      kpis: {
        totalSimulatedRevenue,
        totalBookings,
        activeBookings,
        completedBookings: statusMap.Completed || 0,
        pendingProvidersCount,
        verifiedProvidersCount,
        totalCustomersCount,
        totalProvidersCount,
      },
      breakdowns: {
        byStatus,
        byCategory,
        byArea,
      },
      last30DaysTrend: trendAgg.map((d) => ({
        date: d._id,
        bookings: d.bookings,
        revenue: d.revenue,
      })),
    });
  } catch (error) {
    next(error);
  }
}

export async function listAdminBookings(req, res, next) {
  try {
    const {
      search,
      status,
      category,
      area,
      provider,
      customer,
      paymentStatus,
      from,
      to,
    } = req.query;
    const { page, limit, skip } = parsePagination(req.query);

    const filter = {};
    if (typeof status === 'string' && status && status !== 'All') {
      filter.status = status;
    }
    if (typeof category === 'string' && category && category !== 'All') {
      filter.category = category;
    }
    if (typeof area === 'string' && area && area !== 'All') {
      filter.area = { $regex: escapeRegex(area.trim()), $options: 'i' };
    }
    if (typeof paymentStatus === 'string' && paymentStatus && paymentStatus !== 'All') {
      filter.paymentStatus = paymentStatus;
    }
    if (typeof provider === 'string' && mongoose.isValidObjectId(provider)) {
      filter.provider = provider;
    }
    if (typeof customer === 'string' && mongoose.isValidObjectId(customer)) {
      filter.customer = customer;
    }
    if (from || to) {
      filter.scheduledAt = {};
      if (from && !Number.isNaN(new Date(from).getTime())) {
        filter.scheduledAt.$gte = new Date(from);
      }
      if (to && !Number.isNaN(new Date(to).getTime())) {
        filter.scheduledAt.$lte = new Date(to);
      }
      if (Object.keys(filter.scheduledAt).length === 0) {
        delete filter.scheduledAt;
      }
    }
    if (typeof search === 'string' && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      const matchedUsers = await User.find({ $or: [{ name: rx }, { email: rx }] })
        .select('_id')
        .lean();
      const userIds = matchedUsers.map((u) => u._id);
      filter.$or = [
        { trackingNumber: rx },
        { area: rx },
        { address: rx },
        { category: rx },
        ...(userIds.length > 0
          ? [{ customer: { $in: userIds } }, { provider: { $in: userIds } }]
          : []),
      ];
    }

    const [total, bookings] = await Promise.all([
      Booking.countDocuments(filter),
      Booking.find(filter)
        .populate('customer', 'name email area phone')
        .populate('provider', 'name email area phone isVerified verificationStatus category')
        .populate('service', 'name title category minPrice maxPrice durationMinutes')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return res.status(200).json({
      bookings,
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

export async function listUsersForAdmin(req, res, next) {
  try {
    const { role, search, isBlocked } = req.query;
    const { page, limit, skip } = parsePagination(req.query);

    const filter = {};
    if (typeof role === 'string' && ['Customer', 'Provider', 'Admin'].includes(role)) {
      filter.role = role;
    }
    if (isBlocked === 'true') filter.isBlocked = true;
    if (isBlocked === 'false') filter.isBlocked = false;

    if (typeof search === 'string' && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { area: rx }];
    }

    const [total, users] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .select('-password')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return res.status(200).json({
      users,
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

export async function setUserBlockStatus(req, res, next) {
  try {
    const { isBlocked, reason } = req.body;
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ message: 'Admins cannot block their own account.' });
    }

    const target = await User.findByIdAndUpdate(
      req.params.id,
      { $set: { isBlocked: Boolean(isBlocked) } },
      { returnDocument: 'after' }
    ).select('-password');

    if (!target) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const statusText = target.isBlocked ? 'blocked' : 'unblocked';
    const note =
      typeof reason === 'string' && reason.trim()
        ? reason.trim()
        : `Your account was ${statusText} by an administrator.`;

    emitToUser(target._id, 'account:statusChanged', {
      isBlocked: target.isBlocked,
      message: note,
    });

    await createAndEmitNotification({
      recipientId: target._id,
      title: target.isBlocked ? 'Account Suspended' : 'Account Restored',
      message: note,
      type: 'account',
    });

    return res.status(200).json({
      message: `User ${statusText} successfully.`,
      user: serializeUser(target),
    });
  } catch (error) {
    next(error);
  }
}

export async function listProvidersForAdmin(req, res, next) {
  try {
    const { verificationStatus, search, category } = req.query;
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { role: 'Provider' };
    if (
      typeof verificationStatus === 'string' &&
      ['Pending', 'Approved', 'Rejected'].includes(verificationStatus)
    ) {
      filter.verificationStatus = verificationStatus;
    }
    if (typeof category === 'string' && category.trim() && category !== 'All') {
      filter.category = category.trim();
    }
    if (typeof search === 'string' && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { area: rx }, { category: rx }];
    }

    const [total, providers] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .select('-password')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
    ]);

    return res.status(200).json({
      providers,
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

export async function verifyProviderDecision(req, res, next) {
  try {
    const { decision, note } = req.body;
    const provider = await User.findOne({ _id: req.params.id, role: 'Provider' }).select(
      '-password'
    );
    if (!provider) {
      return res.status(404).json({ message: 'Provider not found.' });
    }

    provider.verificationStatus = decision;
    provider.isVerified = decision === 'Approved';
    provider.verificationNote =
      typeof note === 'string' && note.trim()
        ? note.trim()
        : decision === 'Approved'
        ? 'Your documents passed Sahulat Admin verification.'
        : 'Documents rejected. Please re-upload clear CNIC and certificate files.';

    await provider.save();

    const io = getIO();
    if (io && provider.category) {
      const userRoom = `user:${String(provider._id)}`;
      const catRoom = `providers:${provider.category}`;
      if (provider.isVerified && provider.verificationStatus === 'Approved') {
        io.in(userRoom).socketsJoin(catRoom);
      } else {
        io.in(userRoom).socketsLeave(catRoom);
      }
    }

    emitToUser(provider._id, 'provider:verified', {
      isVerified: provider.isVerified,
      verificationStatus: provider.verificationStatus,
      verificationNote: provider.verificationNote,
    });

    await createAndEmitNotification({
      recipientId: provider._id,
      title:
        decision === 'Approved'
          ? 'Verification Approved'
          : 'Verification Needs Attention',
      message: provider.verificationNote,
      type: 'verification',
    });

    return res.status(200).json({
      message: `Provider ${decision.toLowerCase()} successfully.`,
      provider: serializeUser(provider),
    });
  } catch (error) {
    next(error);
  }
}

// Dynamic Admin Service Catalogue CRUD
export async function listAdminServices(req, res, next) {
  try {
    const { category, search, isActive } = req.query;
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (typeof category === 'string' && category.trim() && category !== 'All') {
      filter.category = category.trim();
    }
    if (isActive === 'true') filter.isActive = true;
    if (isActive === 'false') filter.isActive = false;
    if (typeof search === 'string' && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ name: rx }, { title: rx }, { category: rx }, { description: rx }];
    }

    const [total, services] = await Promise.all([
      Service.countDocuments(filter),
      Service.find(filter)
        .sort({ category: 1, name: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);
    return res.status(200).json({
      services,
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

export async function createAdminService(req, res, next) {
  try {
    const { name, category, description, minPrice, maxPrice, durationMinutes } = req.body;
    const service = await Service.create({
      name: name.trim(),
      title: name.trim(),
      category: category.trim(),
      description: description.trim(),
      minPrice,
      maxPrice,
      durationMinutes: durationMinutes || 60,
      isActive: true,
      createdBy: req.user._id,
    });
    return res.status(201).json({ service });
  } catch (error) {
    next(error);
  }
}

export async function updateAdminService(req, res, next) {
  try {
    const service = await Service.findById(req.params.id);
    if (!service) {
      return res.status(404).json({ message: 'Catalogue service not found.' });
    }

    const { name, category, description, minPrice, maxPrice, durationMinutes, isActive } =
      req.body;

    if (typeof name === 'string' && name.trim()) {
      service.name = name.trim();
      service.title = name.trim();
    }
    if (typeof category === 'string' && category.trim()) {
      service.category = category.trim();
    }
    if (typeof description === 'string' && description.trim()) {
      service.description = description.trim();
    }
    if (minPrice !== undefined) service.minPrice = Number(minPrice);
    if (maxPrice !== undefined) service.maxPrice = Number(maxPrice);
    if (durationMinutes !== undefined) service.durationMinutes = Number(durationMinutes);
    if (typeof isActive === 'boolean') service.isActive = isActive;

    await service.save();
    return res.status(200).json({ service });
  } catch (error) {
    next(error);
  }
}
