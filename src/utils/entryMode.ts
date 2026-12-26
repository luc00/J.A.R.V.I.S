export interface EntryModeInput {
  onboardingComplete: boolean;
  search: string;
  isStandalone: boolean;
}

/**
 * Determines whether the app should bypass the marketing Landing Page
 * and open directly inside the J.A.R.V.I.S Access / Setup workspace.
 * Installed desktop icons launch with ?entry=app and/or display-mode: standalone.
 */
export function shouldBypassLanding(input: EntryModeInput): boolean {
  if (input.onboardingComplete) return true;
  if (input.isStandalone) return true;
  try {
    const params = new URLSearchParams(input.search.startsWith('?') ? input.search : `?${input.search}`);
    if (params.get('entry') === 'app') return true;
  } catch {
    // Ignore malformed query string
  }
  return false;
}

export function detectIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return Boolean(mediaStandalone || iosStandalone);
}
