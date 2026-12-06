import axios from 'axios';

let inMemoryToken = null;

export function setApiToken(token) {
  inMemoryToken = token || null;
}

export function getApiToken() {
  return inMemoryToken;
}

const baseURL =
  import.meta.env.VITE_API_URL && String(import.meta.env.VITE_API_URL).trim()
    ? String(import.meta.env.VITE_API_URL).trim()
    : '/api';

export const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'X-Requested-With': 'XMLHttpRequest',
  },
});

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  config.headers['X-Requested-With'] = 'XMLHttpRequest';
  return config;
});

export function extractErrorMessage(error, fallback = 'Request failed.') {
  if (axios.isAxiosError(error)) {
    const msg = error.response?.data?.message;
    if (typeof msg === 'string' && msg.trim()) {
      return msg;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
