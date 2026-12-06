import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import { createSocketConnection } from '../services/socket';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user, token, refreshUser, logout } = useAuth();
  const [connected, setConnected] = useState(false);
  const [polling, setPolling] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [latestBookingUpdate, setLatestBookingUpdate] = useState(null);
  const [latestNewBooking, setLatestNewBooking] = useState(null);
  const [adminEventTick, setAdminEventTick] = useState(0);
  const [toastMessage, setToastMessage] = useState(null);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      return;
    }
  }, [user]);

  useEffect(() => {
    if (!user || !token) {
      setConnected(false);
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    const socket = createSocketConnection(token);

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('notification:new', (payload) => {
      if (!payload?.notification) return;
      setNotifications((prev) => {
        if (prev.some((n) => n._id === payload.notification._id)) return prev;
        return [payload.notification, ...prev];
      });
      setUnreadCount((prev) => prev + 1);
      setToastMessage({
        title: payload.notification.title,
        body: payload.notification.message,
      });
    });

    socket.on('booking:new', (payload) => {
      if (payload?.booking) {
        setLatestNewBooking(payload.booking);
        setAdminEventTick((t) => t + 1);
      }
    });

    socket.on('booking:statusUpdated', (payload) => {
      if (payload?.booking) {
        setLatestBookingUpdate(payload.booking);
        setAdminEventTick((t) => t + 1);
      }
    });

    socket.on('provider:verificationRequested', () => {
      setAdminEventTick((t) => t + 1);
    });

    socket.on('provider:verified', () => {
      refreshUser();
    });

    socket.on('account:statusChanged', (payload) => {
      if (payload?.isBlocked) {
        setToastMessage({
          title: 'Account Suspended',
          body: payload.message || 'Your account was suspended by an administrator.',
        });
        logout();
      } else {
        refreshUser();
      }
    });

    return () => {
      socket.disconnect();
      setConnected(false);
    };
  }, [user, token, fetchNotifications, refreshUser, logout]);

  useEffect(() => {
    if (!user || !token || connected) {
      setPolling(false);
      return undefined;
    }

    let active = true;
    let inFlight = false;
    setPolling(true);

    const poll = async () => {
      if (!active || document.visibilityState !== 'visible' || inFlight) return;
      inFlight = true;
      try {
        await fetchNotifications();
        if (active) setAdminEventTick((tick) => tick + 1);
      } finally {
        inFlight = false;
      }
    };

    poll();
    const intervalId = window.setInterval(poll, 20000);
    document.addEventListener('visibilitychange', poll);
    window.addEventListener('focus', poll);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', poll);
      window.removeEventListener('focus', poll);
    };
  }, [user, token, connected, fetchNotifications]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const markAllRead = async () => {
    const { data } = await api.patch('/notifications/read', { all: true });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(data.unreadCount ?? 0);
  };

  const markOneRead = async (notificationId) => {
    const { data } = await api.patch('/notifications/read', { ids: [notificationId] });
    setNotifications((prev) =>
      prev.map((n) => (n._id === notificationId ? { ...n, isRead: true } : n))
    );
    setUnreadCount(data.unreadCount ?? 0);
  };

  return (
    <SocketContext.Provider
      value={{
        connected,
        polling,
        notifications,
        unreadCount,
        latestBookingUpdate,
        latestNewBooking,
        adminEventTick,
        toastMessage,
        dismissToast: () => setToastMessage(null),
        fetchNotifications,
        markAllRead,
        markOneRead,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket must be used within SocketProvider');
  }
  return ctx;
}
