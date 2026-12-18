/**
 * Visitor preferences: colour theme and motion. Stored in localStorage only
 * (they are preferences, not personal data). Pure helpers — unit-tested.
 */

export const THEME_STORAGE_KEY = 'studio-theme';
export const MOTION_STORAGE_KEY = 'studio-motion';
/** Window event dispatched when the site-level motion preference changes. */
export const MOTION_CHANGE_EVENT = 'studio:motion-change';

export type ThemePreference = 'system' | 'light' | 'dark';
export type MotionPreference = 'system' | 'reduced';

/** data-theme values used by the design tokens. */
export type ThemeAttribute = 'stone' | 'graphite' | null;

export function parseThemePreference(value: string | null | undefined): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function parseMotionPreference(value: string | null | undefined): MotionPreference {
  return value === 'reduced' ? 'reduced' : 'system';
}

export function themeAttributeFor(preference: ThemePreference): ThemeAttribute {
  if (preference === 'light') return 'stone';
  if (preference === 'dark') return 'graphite';
  return null;
}

/** Inverse of themeAttributeFor: the preference currently applied to <html data-theme>. */
export function themePreferenceFromAttribute(
  attribute: string | null | undefined,
): ThemePreference {
  if (attribute === 'stone') return 'light';
  if (attribute === 'graphite') return 'dark';
  return 'system';
}

export function resolveColorScheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): 'light' | 'dark' {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light';
  return preference;
}

export function shouldReduceMotion(
  preference: MotionPreference,
  systemPrefersReduced: boolean,
): boolean {
  return preference === 'reduced' || systemPrefersReduced;
}

export function applyTheme(root: HTMLElement, preference: ThemePreference): void {
  const attribute = themeAttributeFor(preference);
  if (attribute) root.dataset.theme = attribute;
  else delete root.dataset.theme;
}

export function applyMotion(root: HTMLElement, preference: MotionPreference): void {
  if (preference === 'reduced') root.dataset.motion = 'reduced';
  else delete root.dataset.motion;
}

/**
 * Inline <head> script: runs before first paint so the stored theme never
 * flashes. Kept as a static string — its SHA-256 is added to the CSP at build.
 * Also marks <html class="js"> so progressive enhancements can opt in.
 */
export const PREFERENCES_BOOTSTRAP_SCRIPT = `(function(){var d=document.documentElement;d.classList.add('js');try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='light')d.dataset.theme='stone';else if(t==='dark')d.dataset.theme='graphite';if(localStorage.getItem('${MOTION_STORAGE_KEY}')==='reduced')d.dataset.motion='reduced';}catch(e){}})();`;
