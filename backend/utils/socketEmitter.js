import Notification from '../model/Notification.js';

let ioInstance = null;

export function setIO(io) {
  ioInstance = io;
}

export function getIO() {
  return ioInstance;
}

export async function createAndEmitNotification({
  recipientId,
  title,
  message,
  type = 'system',
  bookingId = null,
  trackingNumber = '',
}) {
  const notification = await Notification.create({
    recipient: recipientId,
    title,
    message,
    type,
    bookingId,
    trackingNumber,
    isRead: false,
  });

  if (ioInstance) {
    ioInstance.to(`user:${String(recipientId)}`).emit('notification:new', {
      notification,
    });
  }

  return notification;
}

export function emitToUser(userId, eventName, payload) {
  if (ioInstance && userId) {
    ioInstance.to(`user:${String(userId)}`).emit(eventName, payload);
  }
}

export function emitToCategoryProviders(category, eventName, payload) {
  if (ioInstance && category) {
    ioInstance.to(`providers:${String(category)}`).emit(eventName, payload);
  }
}

export function emitToAdmins(eventName, payload) {
  if (ioInstance) {
    ioInstance.to('admins').emit(eventName, payload);
  }
}
