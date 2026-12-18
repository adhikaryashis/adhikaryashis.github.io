'use client';

import { useId } from 'react';
import { Icon, type IconName } from '@/design-system/icons/Icon';
import {
  THEME_STORAGE_KEY,
  applyTheme,
  themePreferenceFromAttribute,
  type ThemePreference,
} from './logic/preferences';
import { useRootDataset } from './useRootDataset';
import styles from './preferences.module.css';

const readTheme = (dataset: DOMStringMap) => themePreferenceFromAttribute(dataset.theme);

const OPTIONS: Array<{ value: ThemePreference; label: string; icon: IconName }> = [
  { value: 'system', label: 'System', icon: 'monitor' },
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
];

/** Three-way theme control (radio group: arrow keys move between options). */
export function ThemeSwitch({ compact = false }: { compact?: boolean }) {
  const name = useId();
  const preference = useRootDataset<ThemePreference>(readTheme, 'system');

  function choose(next: ThemePreference) {
    applyTheme(document.documentElement, next);
    try {
      if (next === 'system') localStorage.removeItem(THEME_STORAGE_KEY);
      else localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Preference still applies for this page view.
    }
  }

  return (
    <fieldset className={compact ? styles.fieldsetCompact : styles.fieldset}>
      <legend className={compact ? 'visually-hidden' : styles.legend}>Colour theme</legend>
      <div className={styles.options}>
        {OPTIONS.map((option) => (
          <label key={option.value} className={styles.option} title={`${option.label} theme`}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={preference === option.value}
              onChange={() => choose(option.value)}
              className={styles.radio}
            />
            <Icon name={option.icon} size={16} />
            <span className={compact ? 'visually-hidden' : styles.optionLabel}>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
