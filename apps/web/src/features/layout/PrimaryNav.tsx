'use client';

import { IntentLink } from '@/design-system/components/IntentLink';
import { usePathname } from 'next/navigation';
import { isActivePath, primaryNavigation } from '@/content/navigation';
import styles from './site.module.css';

export function PrimaryNav() {
  const pathname = usePathname() ?? '/';
  return (
    <nav aria-label="Primary" className={styles.primaryNav}>
      <ul role="list" className={styles.primaryList}>
        {primaryNavigation.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <li key={item.href}>
              <IntentLink
                href={item.href}
                className={styles.primaryLink}
                aria-current={active ? 'page' : undefined}
              >
                {item.label}
              </IntentLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
