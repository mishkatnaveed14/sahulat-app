import mongoose from 'mongoose';
import Notification from '../model/Notification.js';
import { parsePagination } from '../middleware/validateMiddleware.js';

export async function getMyNotifications(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { recipient: req.user._id };

    const [total, notifications, unreadCount] = await Promise.all([
      Notification.countDocuments(filter),
      Notification.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Notification.countDocuments({ recipient: req.user._id, isRead: false }),
    ]);

    return res.status(200).json({
      notifications,
      unreadCount,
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

export async function markNotificationsRead(req, res, next) {
  try {
    const { ids, all, notificationId } = req.body || {};

    if (all === true) {
      await Notification.updateMany(
        { recipient: req.user._id, isRead: false },
        { $set: { isRead: true } }
      );
    } else if (Array.isArray(ids) && ids.length > 0) {
      const validIds = ids.filter((id) => mongoose.isValidObjectId(id));
      if (validIds.length > 0) {
        await Notification.updateMany(
          { _id: { $in: validIds }, recipient: req.user._id },
          { $set: { isRead: true } }
        );
      }
    } else if (typeof notificationId === 'string' && mongoose.isValidObjectId(notificationId)) {
      await Notification.findOneAndUpdate(
        { _id: notificationId, recipient: req.user._id },
        { $set: { isRead: true } }
      );
    } else {
      await Notification.updateMany(
        { recipient: req.user._id, isRead: false },
        { $set: { isRead: true } }
      );
    }

    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false,
    });

    return res.status(200).json({
      message: 'Notifications marked as read.',
      unreadCount,
    });
  } catch (error) {
    next(error);
  }
}
