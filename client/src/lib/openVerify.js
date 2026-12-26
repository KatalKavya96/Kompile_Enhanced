// Lets the Verify card on the home page open the dialog of VerifyReminder, which
// stays loaded on every page so that a check that is running keeps running.
const listeners = new Set();

export const openVerify = () => listeners.forEach((listener) => listener());
export function onOpenVerify(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
