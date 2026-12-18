import { describe, expect, it } from 'vitest';
import {
  parseThemePreference,
  themeAttributeFor,
  themePreferenceFromAttribute,
  type ThemePreference,
} from '../../../apps/web/src/features/preferences/logic/preferences.ts';

describe('themePreferenceFromAttribute', () => {
  it('maps the data-theme values back to the visitor preference', () => {
    expect(themePreferenceFromAttribute('stone')).toBe('light');
    expect(themePreferenceFromAttribute('graphite')).toBe('dark');
  });

  it('treats a missing or unknown attribute as the system preference', () => {
    expect(themePreferenceFromAttribute(undefined)).toBe('system');
    expect(themePreferenceFromAttribute(null)).toBe('system');
    expect(themePreferenceFromAttribute('neon')).toBe('system');
  });

  it('round-trips every preference through the attribute', () => {
    const all: ThemePreference[] = ['system', 'light', 'dark'];
    for (const preference of all) {
      expect(themePreferenceFromAttribute(themeAttributeFor(preference))).toBe(preference);
      expect(parseThemePreference(preference)).toBe(preference);
    }
  });
});
