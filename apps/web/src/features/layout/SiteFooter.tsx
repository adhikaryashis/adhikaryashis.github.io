import Link from 'next/link';
import {
  brand,
  configuredEmail,
  configuredPhone,
  configuredSocialLinks,
  isPlaceholder,
} from '@/brand';
import { ctaNavigation, legalNavigation, primaryNavigation } from '@/content/navigation';
import { Container } from '@/design-system/primitives/Layout';
import { Icon } from '@/design-system/icons/Icon';
import { MotionToggle } from '@/features/preferences/MotionToggle';
import { ThemeSwitch } from '@/features/preferences/ThemeSwitch';
import { Wordmark } from './Wordmark';
import styles from './site.module.css';

export function SiteFooter() {
  const email = configuredEmail();
  const phone = configuredPhone();
  const social = configuredSocialLinks();
  const year = new Date().getFullYear();

  return (
    <footer className={styles.footer}>
      <Container>
        <div className={styles.footerTop}>
          <div className={styles.footerBrand}>
            <Wordmark />
            <p className={styles.footerTagline}>{brand.identity.tagline}</p>
            <p className={styles.footerDescriptor}>{brand.identity.descriptor}</p>
          </div>

          <nav aria-label="Footer" className={styles.footerNav}>
            <h2 className={styles.footerHeading}>Index</h2>
            <ul role="list">
              {[...primaryNavigation, ctaNavigation].map((item) => (
                <li key={item.href}>
                  <Link href={item.href} prefetch={false}>
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className={styles.footerContact}>
            <h2 className={styles.footerHeading}>Studio</h2>
            <address>
              <p>
                {brand.location.city}, {brand.location.region}
                <br />
                {brand.location.country}
              </p>
              <p>
                {email ? (
                  <a href={`mailto:${email}`}>{email}</a>
                ) : (
                  <span>{brand.contact.email}</span>
                )}
                <br />
                {phone ? (
                  <a href={`tel:${phone.replace(/[^+\d]/g, '')}`}>{phone}</a>
                ) : (
                  <span>{brand.contact.phone}</span>
                )}
              </p>
            </address>
            <p className={styles.footerMeta}>{brand.contact.hours}</p>
          </div>

          <div className={styles.footerSocial}>
            <h2 className={styles.footerHeading}>Follow</h2>
            <ul role="list">
              {social.length > 0
                ? social.map((link) => (
                    <li key={link.platform}>
                      <a href={link.url} target="_blank" rel="noopener noreferrer">
                        {link.label} <Icon name="arrowUpRight" size={14} />
                        <span className="visually-hidden"> (opens in a new tab)</span>
                      </a>
                    </li>
                  ))
                : brand.social.map((link) => (
                    <li key={link.platform} className={styles.footerPlaceholder}>
                      {link.label}: {isPlaceholder(link.url) ? link.url : null}
                    </li>
                  ))}
            </ul>
          </div>
        </div>

        <div className={styles.footerPreferences}>
          <ThemeSwitch />
          <MotionToggle />
        </div>

        <div className={styles.footerBottom}>
          <p>
            © {year} {brand.registration.legalName ?? brand.identity.name}
          </p>
          <p className={styles.footerDisclosure}>
            Projects shown are sample concept studies created to illustrate our design approach —
            not completed client work.
          </p>
          <ul role="list" className={styles.footerLegal}>
            {legalNavigation.map((item) => (
              <li key={item.href}>
                <Link href={item.href} prefetch={false}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className={styles.footerCredit}>
            Designed &amp; engineered by{' '}
            <a href={brand.credit.url} target="_blank" rel="author noopener noreferrer">
              {brand.credit.name}
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          </p>
        </div>
      </Container>
    </footer>
  );
}
