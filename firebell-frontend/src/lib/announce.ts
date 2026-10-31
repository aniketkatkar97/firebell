// One polite live region for real-time changes, e.g. "New SEV1 incident: Checkout error rate > 5%".
let region: HTMLElement | null = null;

export function announce(message: string) {
  if (!region) {
    region = document.createElement('div');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('role', 'status');
    region.className = 'sr-only';
    document.body.append(region);
  }
  region.textContent = message;
}
