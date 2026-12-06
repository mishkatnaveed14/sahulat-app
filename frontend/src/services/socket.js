import { io } from 'socket.io-client';

export function createSocketConnection(token) {
  const socketUrl =
    import.meta.env.VITE_SOCKET_URL && String(import.meta.env.VITE_SOCKET_URL).trim()
      ? String(import.meta.env.VITE_SOCKET_URL).trim()
      : window.location.origin;

  return io(socketUrl, {
    auth: { token },
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 5,
    reconnectionDelay: 1200,
  });
}
