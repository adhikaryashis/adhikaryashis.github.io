import { IntentLink } from '@/design-system/components/IntentLink';
import { brand } from '@/brand';
import { ctaNavigation } from '@/content/navigation';
import { LinkButton } from '@/design-system/primitives/Button';
import { ThemeSwitch } from '@/features/preferences/ThemeSwitch';
import { MobileMenu } from './MobileMenu';
import { PrimaryNav } from './PrimaryNav';
import { Wordmark } from './Wordmark';
import styles from './site.module.css';

export function SiteHeader() {
  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <IntentLink href="/" className={styles.brandLink} aria-label={brand.logo.alt}>
          <Wordmark />
        </IntentLink>
        <PrimaryNav />
        <div className={styles.headerActions}>
          <div className={styles.headerTheme}>
            <ThemeSwitch compact />
          </div>
          <div className={styles.headerCta}>
            <LinkButton href={ctaNavigation.href} size="small" prefetch={false}>
              {ctaNavigation.label}
            </LinkButton>
          </div>
          <MobileMenu contactLine={`${brand.contact.email} · ${brand.contact.phone}`} />
        </div>
      </div>
    </header>
  );
}

export function SkipLink() {
  return (
    <a href="#main" className={styles.skipLink}>
      Skip to content
    </a>
  );
}
