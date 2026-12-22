// A page has one session. The first 401, or signing out, closes it for good:
// signing in loads the page again.
let closed = false;
const listeners = new Set<() => void>();

export const isSessionClosed = () => closed;

export function closeSession() {
  if (closed) return;
  closed = true;
  listeners.forEach((listener) => listener());
}

export function subscribeToSession(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
