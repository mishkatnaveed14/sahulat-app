import mongoose from 'mongoose';
import Booking from '../model/Booking.js';
import Service from '../model/Service.js';
import ProviderService from '../model/ProviderService.js';
import Review from '../model/Review.js';
import User from '../model/User.js';
import { generateTrackingNumber } from '../utils/generateTrackingNumber.js';
import {
  createAndEmitNotification,
  emitToAdmins,
  emitToCategoryProviders,
  emitToUser,
} from '../utils/socketEmitter.js';
import {
  ALLOWED_TRANSITIONS,
  appendBookingStatusHistory,
  calculateCancellationFee,
  creditProviderOnCompletion,
  hasProviderSlotConflict,
  processCancellationRefund,
} from '../utils/bookingService.js';
import { parsePagination } from '../middleware/validateMiddleware.js';

function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function createBooking(req, res, next) {
  try {
    const { providerServiceId, serviceId, scheduledAt, area, address, notes } = req.body;

    const parsedDate = new Date(scheduledAt);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
      return res.status(422).json({
        message: 'Scheduled date and time must be in the future.',
      });
    }

    let resolvedService = null;
    let resolvedProviderService = null;
    let resolvedProvider = null;
    let resolvedArea = typeof area === 'string' ? area.trim() : '';
    let serverAmount = 0;
    let durationMinutes = 60;
    let isOpenRequest = false;

    if (providerServiceId) {
      if (!mongoose.isValidObjectId(providerServiceId)) {
        return res.status(400).json({ message: 'Invalid providerServiceId.' });
      }
      const offering = await ProviderService.findOne({
        _id: providerServiceId,
        isActive: true,
      })
        .populate('service')
        .populate(
          'provider',
          'name email area areasServed isVerified verificationStatus isBlocked category availability'
        );

      if (!offering || !offering.service || !offering.service.isActive) {
        return res.status(404).json({ message: 'Selected provider service is unavailable.' });
      }
      if (
        !offering.provider ||
        offering.provider.isBlocked ||
        !offering.provider.isVerified ||
        offering.provider.verificationStatus !== 'Approved'
      ) {
        return res.status(400).json({
          message: 'Only Approved and unblocked providers can receive bookings.',
        });
      }

      const avail = offering.provider.availability;
      if (avail && avail.isAcceptingBookings === false) {
        return res.status(409).json({
          message: 'Selected provider is currently paused and not accepting new bookings.',
        });
      }
      if (avail) {
        const dayOfWeek = parsedDate.getDay();
        if (Array.isArray(avail.workingDays) && avail.workingDays.length > 0 && !avail.workingDays.includes(dayOfWeek)) {
          return res.status(422).json({
            message: 'Selected provider does not work on this day of the week.',
          });
        }
        if (avail.startTime && avail.endTime) {
          const [sh, sm] = avail.startTime.split(':').map(Number);
          const [eh, em] = avail.endTime.split(':').map(Number);
          const reqMins = parsedDate.getHours() * 60 + parsedDate.getMinutes();
          if (reqMins < sh * 60 + sm || reqMins > eh * 60 + em) {
            return res.status(422).json({
              message: `Selected provider is available between ${avail.startTime} and ${avail.endTime}.`,
            });
          }
        }
      }

      if (!resolvedArea) {
        resolvedArea = offering.areasServed[0] || offering.provider.area;
      } else if (
        !offering.areasServed.some(
          (a) => a.toLowerCase() === resolvedArea.toLowerCase()
        )
      ) {
        return res.status(422).json({
          message: `Selected provider does not serve "${resolvedArea}". Available areas: ${offering.areasServed.join(', ')}.`,
        });
      }

      durationMinutes = offering.durationMinutes || offering.service.durationMinutes || 60;
      const conflict = await hasProviderSlotConflict(
        offering.provider._id,
        parsedDate,
        durationMinutes
      );
      if (conflict) {
        return res.status(409).json({
          message: 'Selected provider already has a booking in this time slot. Please choose another time.',
        });
      }

      resolvedService = offering.service;
      resolvedProviderService = offering._id;
      resolvedProvider = offering.provider._id;
      serverAmount = offering.price;
    } else if (serviceId) {
      if (!mongoose.isValidObjectId(serviceId)) {
        return res.status(400).json({ message: 'Invalid serviceId.' });
      }
      const catalogueService = await Service.findOne({ _id: serviceId, isActive: true });
      if (!catalogueService) {
        return res.status(404).json({ message: 'Catalogue service is unavailable.' });
      }
      if (!resolvedArea) {
        resolvedArea = req.user.area || '';
      }
      if (!resolvedArea) {
        return res.status(422).json({ message: 'Service area is required for open requests.' });
      }
      resolvedService = catalogueService;
      durationMinutes = catalogueService.durationMinutes || 60;
      serverAmount = catalogueService.minPrice;
      isOpenRequest = true;
    } else {
      return res.status(422).json({
        message: 'Either providerServiceId or serviceId is required.',
      });
    }

    const trackingNumber = await generateTrackingNumber();

    const booking = await Booking.create({
      trackingNumber,
      customer: req.user._id,
      provider: resolvedProvider,
      service: resolvedService._id,
      providerService: resolvedProviderService,
      category: resolvedService.category,
      isOpenRequest,
      area: resolvedArea,
      address: address.trim(),
      notes: typeof notes === 'string' ? notes.trim() : '',
      scheduledAt: parsedDate,
      durationMinutes,
      amount: serverAmount,
      paymentStatus: 'Unpaid',
      status: 'Requested',
      statusHistory: [
        {
          status: 'Requested',
          changedBy: req.user._id,
          changedByRole: 'Customer',
          timestamp: new Date(),
          note: 'Booking created by customer.',
        },
      ],
    });

    const populated = await Booking.findById(booking._id)
      .populate('customer', 'name email area phone')
      .populate('provider', 'name email area phone isVerified verificationStatus category')
      .populate('service', 'name title category minPrice maxPrice durationMinutes');

    if (resolvedProvider) {
      emitToUser(resolvedProvider, 'booking:new', { booking: populated });
      await createAndEmitNotification({
        recipientId: resolvedProvider,
        title: `New Job Alert (${trackingNumber})`,
        message: `${req.user.name} booked "${resolvedService.name}" in ${resolvedArea}.`,
        type: 'booking_new',
        bookingId: booking._id,
        trackingNumber,
      });
    } else {
      emitToCategoryProviders(resolvedService.category, 'booking:new', {
        booking: populated,
      });
    }
    emitToAdmins('booking:new', { booking: populated });

    return res.status(201).json({ booking: populated });
  } catch (error) {
    next(error);
  }
}

export async function listBookings(req, res, next) {
  try {
    const { status, category, area, search } = req.query;
    const { page, limit, skip } = parsePagination(req.query);

    const filter = {};
    if (req.user.role === 'Customer') {
      filter.customer = req.user._id;
    } else if (req.user.role === 'Provider') {
      const providerAreas = req.user.areasServed?.length
        ? req.user.areasServed
        : req.user.area
        ? [req.user.area]
        : [];

      if (
        req.user.verificationStatus === 'Approved' &&
        req.user.isVerified &&
        req.user.category &&
        providerAreas.length > 0
      ) {
        const areaRegexes = providerAreas.map(
          (a) => new RegExp(`^${escapeRegex(a.trim())}$`, 'i')
        );
        filter.$or = [
          { provider: req.user._id },
          {
            isOpenRequest: true,
            provider: null,
            status: 'Requested',
            category: req.user.category,
            area: { $in: areaRegexes },
          },
        ];
      } else {
        filter.provider = req.user._id;
      }
    }

    if (typeof status === 'string' && status && status !== 'All') {
      filter.status = status;
    }
    if (typeof category === 'string' && category && category !== 'All') {
      filter.category = category;
    }
    if (typeof area === 'string' && area && area !== 'All') {
      filter.area = { $regex: escapeRegex(area.trim()), $options: 'i' };
    }
    if (typeof search === 'string' && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      const searchCond = [{ trackingNumber: rx }, { area: rx }, { address: rx }];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchCond }];
        delete filter.$or;
      } else {
        filter.$or = searchCond;
      }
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

export async function getBookingById(req, res) {
  return res.status(200).json({ booking: req.booking });
}

export async function getBookingByTrackingNumber(req, res, next) {
  try {
    const trackingNumber = String(req.params.trackingNumber || '').trim().toUpperCase();
    const booking = await Booking.findOne({ trackingNumber })
      .populate('customer', 'name email area phone')
      .populate('provider', 'name email area phone isVerified verificationStatus category')
      .populate('service', 'name title category durationMinutes')
      .lean();

    if (!booking) {
      return res.status(404).json({ message: 'Booking not found.' });
    }

    const userId = String(req.user._id);
    const hasAccess =
      req.user.role === 'Admin' ||
      String(booking.customer?._id) === userId ||
      (booking.provider && String(booking.provider._id) === userId);

    if (!hasAccess) {
      return res.status(403).json({
        message: 'You do not have permission to view this booking.',
      });
    }

    return res.status(200).json({ booking });
  } catch (error) {
    next(error);
  }
}

export async function updateBookingStatus(req, res, next) {
  try {
    const { status: nextStatus, note } = req.body;
    const booking = req.booking;
    const currentStatus = booking.status;
    const userId = String(req.user._id);

    const allowedNext = ALLOWED_TRANSITIONS[currentStatus] || [];
    if (!allowedNext.includes(nextStatus)) {
      return res.status(409).json({
        message: `Invalid status transition from "${currentStatus}" to "${nextStatus}".`,
      });
    }

    const assignedProviderId = booking.provider
      ? String(booking.provider._id || booking.provider)
      : null;

    if (req.user.role === 'Provider') {
      if (req.user.verificationStatus !== 'Approved' || !req.user.isVerified) {
        return res.status(403).json({
          message: 'Providers must be Admin-approved before accepting or updating jobs.',
        });
      }

      if (nextStatus === 'Accepted') {
        if (assignedProviderId && assignedProviderId !== userId) {
          return res.status(403).json({
            message: 'This booking is assigned to a different provider.',
          });
        }
        if (!assignedProviderId) {
          const conflict = await hasProviderSlotConflict(
            req.user._id,
            booking.scheduledAt,
            booking.durationMinutes,
            booking._id
          );
          if (conflict) {
            return res.status(409).json({
              message: 'You already have another booking scheduled in this time slot.',
            });
          }
        }
      } else {
        if (assignedProviderId !== userId) {
          return res.status(403).json({
            message: 'Only the assigned provider can perform this transition.',
          });
        }
        if (nextStatus === 'Cancelled') {
          if (!['Requested', 'Accepted', 'On the way'].includes(currentStatus)) {
            return res.status(409).json({
              message: 'Providers can only cancel before work is In Progress.',
            });
          }
          if (!note || note.trim().length < 3) {
            return res.status(422).json({
              message: 'Providers must provide a cancellation reason.',
            });
          }
        }
      }
    } else if (req.user.role === 'Customer') {
      if (nextStatus !== 'Cancelled') {
        return res.status(403).json({
          message: 'Customers can only cancel a booking.',
        });
      }
      if (!['Requested', 'Accepted'].includes(currentStatus)) {
        return res.status(409).json({
          message: `Customers cannot cancel while booking status is "${currentStatus}".`,
        });
      }
    } else if (req.user.role === 'Admin') {
      if (nextStatus !== 'Cancelled') {
        return res.status(403).json({
          message: 'Admins can only transition bookings to Cancelled.',
        });
      }
    }

    const extraCondition = {};
    const extraSet = {};

    if (nextStatus === 'Accepted' && !assignedProviderId) {
      extraCondition.provider = null;
      extraSet.provider = req.user._id;
      extraSet.isOpenRequest = false;
    }

    let fee = 0;
    if (nextStatus === 'Cancelled') {
      fee = calculateCancellationFee(booking);
      extraSet.cancellationFee = fee;
      extraSet.cancellationReason = note?.trim() || `Cancelled by ${req.user.role}`;
    }

    const cleanNote =
      typeof note === 'string' && note.trim()
        ? note.trim()
        : `Status updated to ${nextStatus} by ${req.user.role}.`;

    const updated = await appendBookingStatusHistory({
      bookingId: booking._id,
      expectedCurrentStatus: currentStatus,
      nextStatus,
      changedBy: req.user._id,
      changedByRole: req.user.role,
      note: cleanNote,
      extraCondition,
      extraSet,
    });

    if (!updated) {
      return res.status(409).json({
        message: 'Booking status changed concurrently by another action. Please refresh.',
      });
    }

    let refundResult = { refunded: 0, transaction: null };
    if (nextStatus === 'Cancelled' && booking.paymentStatus === 'Paid') {
      refundResult = await processCancellationRefund(updated, fee);
      updated.paymentStatus = fee > 0 ? 'Partially Refunded' : 'Refunded';
      updated.refundAmount = refundResult.refunded;
    }

    if (nextStatus === 'Completed' && updated.paymentStatus === 'Paid') {
      await creditProviderOnCompletion(updated);
    }

    const customerId = updated.customer._id || updated.customer;
    const providerId = updated.provider?._id || updated.provider;

    emitToUser(customerId, 'booking:statusUpdated', { booking: updated });
    if (providerId) {
      emitToUser(providerId, 'booking:statusUpdated', { booking: updated });
    }
    emitToAdmins('booking:statusUpdated', { booking: updated });

    const notifyTargets = [];
    if (req.user.role !== 'Customer') notifyTargets.push(customerId);
    if (req.user.role !== 'Provider' && providerId) notifyTargets.push(providerId);

    await Promise.all(
      notifyTargets.map((recipientId) =>
        createAndEmitNotification({
          recipientId,
          title: `Booking ${updated.trackingNumber} ${nextStatus}`,
          message: `Status changed to ${nextStatus} (${updated.service?.name || updated.service?.title || 'Service'}).`,
          type: 'booking_status',
          bookingId: updated._id,
          trackingNumber: updated.trackingNumber,
        })
      )
    );

    return res.status(200).json({
      booking: updated,
      cancellationFee: fee,
      refundAmount: refundResult.refunded,
    });
  } catch (error) {
    next(error);
  }
}

// Public QR code tracking endpoint: strictly returns limited, non-PII fields
export async function getPublicTrackingInfo(req, res, next) {
  try {
    const trackingNumber = String(req.params.trackingNumber || '').trim().toUpperCase();
    const booking = await Booking.findOne({ trackingNumber })
      .populate('provider', 'name isVerified category')
      .populate('service', 'name title category durationMinutes')
      .select('trackingNumber status category area scheduledAt durationMinutes service provider statusHistory')
      .lean();

    if (!booking) {
      return res.status(404).json({ message: 'Tracking ID not found.' });
    }

    return res.status(200).json({
      tracking: {
        trackingNumber: booking.trackingNumber,
        status: booking.status,
        category: booking.service?.category || booking.category,
        area: booking.area,
        scheduledAt: booking.scheduledAt,
        durationMinutes: booking.durationMinutes,
        service: booking.service
          ? {
              name: booking.service.name || booking.service.title,
              category: booking.service.category,
              durationMinutes: booking.service.durationMinutes,
            }
          : null,
        provider: booking.provider
          ? {
              name: booking.provider.name,
              isVerified: Boolean(booking.provider.isVerified),
              category: booking.provider.category,
            }
          : null,
        statusHistory: (booking.statusHistory || []).map((entry) => ({
          _id: entry._id,
          status: entry.status,
          changedByRole: entry.changedByRole,
          timestamp: entry.timestamp,
          note: entry.note,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function submitBookingReview(req, res, next) {
  try {
    const booking = req.booking;
    if (booking.status !== 'Completed') {
      return res.status(409).json({
        message: 'Reviews can only be submitted after a booking is Completed.',
      });
    }

    const providerId = booking.provider?._id || booking.provider;
    if (!providerId) {
      return res.status(400).json({ message: 'This booking has no assigned provider to review.' });
    }

    const existing = await Review.findOne({ booking: booking._id });
    if (existing || booking.hasReview) {
      return res.status(409).json({ message: 'You have already reviewed this booking.' });
    }

    const rating = Number(req.body.rating);
    const comment = typeof req.body.comment === 'string' ? req.body.comment.trim() : '';

    const review = await Review.create({
      booking: booking._id,
      customer: req.user._id,
      provider: providerId,
      service: booking.service?._id || booking.service,
      rating,
      comment,
    });

    await Booking.updateOne(
      { _id: booking._id },
      { $set: { hasReview: true, reviewRating: rating } }
    );

    // Aggregate dynamic ratingAverage and ratingCount on Provider
    const agg = await Review.aggregate([
      { $match: { provider: new mongoose.Types.ObjectId(String(providerId)) } },
      {
        $group: {
          _id: '$provider',
          avg: { $avg: '$rating' },
          count: { $sum: 1 },
        },
      },
    ]);

    const ratingAverage = agg[0] ? Math.round(agg[0].avg * 10) / 10 : rating;
    const ratingCount = agg[0]?.count || 1;

    await User.findByIdAndUpdate(providerId, {
      $set: { ratingAverage, ratingCount },
    });

    await createAndEmitNotification({
      recipientId: providerId,
      title: `New ${rating}★ Review (${booking.trackingNumber})`,
      message: comment
        ? `${req.user.name} rated your service ${rating}/5: "${comment}"`
        : `${req.user.name} rated your service ${rating}/5 stars.`,
      type: 'system',
      bookingId: booking._id,
      trackingNumber: booking.trackingNumber,
    });

    return res.status(201).json({
      review,
      ratingAverage,
      ratingCount,
      bookingHasReview: true,
      reviewRating: rating,
    });
  } catch (error) {
    next(error);
  }
}
