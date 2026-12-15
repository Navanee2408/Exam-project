import { io } from 'socket.io-client';

export const SOCKET_URL = import.meta.env?.VITE_SOCKET_URL || 'http://localhost:5000';

class SocketBridge {
  constructor() {
    this.socket = null;
    this.listeners = new Map();
  }

  connect(token) {
    if (!token) return null;
    if (this.socket) {
      if (this.socket.auth?.token === token && this.socket.connected) {
        return this.socket;
      }
      this.socket.disconnect();
      this.socket = null;
    }

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1500,
    });

    // Attach already-registered listeners
    this.listeners.forEach((handlers, event) => {
      handlers.forEach((handler) => {
        socket.on(event, handler);
      });
    });

    this.socket = socket;
    return socket;
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  on(event, handler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(handler);

    if (this.socket) {
      this.socket.on(event, handler);
    }

    return () => {
      this.listeners.get(event)?.delete(handler);
      if (this.socket) {
        this.socket.off(event, handler);
      }
    };
  }

  emit(event, payload) {
    if (this.socket && this.socket.connected) {
      this.socket.emit(event, payload);
    }
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.forEach((fn) => fn(payload));
    }
  }
}

export const socketService = new SocketBridge();
