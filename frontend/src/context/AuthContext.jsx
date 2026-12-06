import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setApiToken } from '../services/api';

const AuthContext = createContext(null);

function isValidUser(value) {
  if (!value || typeof value !== 'object') return false;
  return typeof value.role === 'string' && value.role.length > 0;
}

function parseAuthResponse(data, actionLabel) {
  if (!data || typeof data !== 'object') {
    throw new Error(`Unexpected response during ${actionLabel}. Please refresh and try again.`);
  }
  if (!isValidUser(data.user)) {
    const serverMessage =
      typeof data.message === 'string' && data.message.trim()
        ? data.message
        : `Server returned an incomplete profile during ${actionLabel}.`;
    throw new Error(serverMessage);
  }
  return {
    token: typeof data.token === 'string' && data.token.trim() ? data.token : null,
    user: data.user,
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const applySession = useCallback((nextToken, nextUser) => {
    const safeUser = isValidUser(nextUser) ? nextUser : null;
    const safeToken =
      safeUser && typeof nextToken === 'string' && nextToken.trim() ? nextToken : null;
    setApiToken(safeToken);
    setToken(safeToken);
    setUser(safeUser);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      if (data && typeof data === 'object' && isValidUser(data.user)) {
        const parsed = parseAuthResponse(data, 'session refresh');
        applySession(parsed.token, parsed.user);
      } else {
        applySession(null, null);
      }
    } catch {
      applySession(null, null);
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    const parsed = parseAuthResponse(data, 'sign in');
    applySession(parsed.token, parsed.user);
    return parsed.user;
  };

  const register = async (payload) => {
    let endpoint = '/auth/register';
    let body = {
      name: payload.name,
      email: payload.email,
      password: payload.password,
      area: payload.area,
      phone: payload.phone,
    };

    if (payload.role === 'Provider') {
      endpoint = '/auth/register-provider';
      body = {
        ...body,
        category: payload.category,
        bio: payload.bio,
        areasServed:
          payload.areasServed && payload.areasServed.length > 0
            ? payload.areasServed
            : payload.area
            ? [payload.area]
            : [],
      };
    } else if (payload.role === 'Admin') {
      endpoint = '/auth/register-admin';
      body = {
        ...body,
        adminInviteCode: payload.adminInviteCode,
      };
    }

    const { data } = await api.post(endpoint, body);
    const parsed = parseAuthResponse(data, 'registration');
    applySession(parsed.token, parsed.user);
    return parsed.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      applySession(null, null);
    }
  };

  const updateLocalWallet = useCallback((balance) => {
    setUser((prev) => (prev ? { ...prev, walletBalance: balance } : prev));
  }, []);

  const updateLocalUser = useCallback((nextUser) => {
    if (isValidUser(nextUser)) {
      setUser(nextUser);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        register,
        logout,
        refreshUser,
        updateLocalWallet,
        updateLocalUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
