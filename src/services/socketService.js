/**
 * Socket.IO client integration blueprint for real-time multi-student monitoring.
 *
 * In the full-stack deployment:
 * - Connect using `io(VITE_SOCKET_URL, { auth: { token } })`
 * - Student client emits: `exam:join`, `exam:activity_event`, `exam:heartbeat`, `exam:submit`
 * - Admin dashboard listens: `monitoring:student_update`, `monitoring:alert`
 * - All event counts and timestamps are validated and persisted by the Node.js server.
 */

export const SOCKET_URL = import.meta.env?.VITE_SOCKET_URL || 'http://localhost:5000';

class PrototypeSocketBridge {
  constructor() {
    this.listeners = new Map();
  }

  on(event, handler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(handler);
    return () => {
      this.listeners.get(event)?.delete(handler);
    };
  }

  emit(event, payload) {
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.forEach((fn) => fn(payload));
    }
  }
}

export const socketService = new PrototypeSocketBridge();
