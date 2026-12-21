'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { Icon } from '@/design-system/icons/Icon';
import { ctaNavigation, isActivePath, primaryNavigation } from '@/content/navigation';
import { ThemeSwitch } from '@/features/preferences/ThemeSwitch';
import styles from './site.module.css';

/**
 * Full-screen menu built on the native <dialog> element: showModal() gives a
 * real focus trap, inert background, Escape-to-close and top-layer stacking
 * without a library.
 */
export function MobileMenu({ contactLine }: { contactLine: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname() ?? '/';

  // Close whenever navigation completes.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
  }, [pathname]);

  function open() {
    dialogRef.current?.showModal();
    triggerRef.current?.setAttribute('aria-expanded', 'true');
  }

  function close() {
    dialogRef.current?.close();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={styles.menuTrigger}
        aria-haspopup="dialog"
        aria-expanded="false"
        aria-controls="site-menu"
        onClick={open}
      >
        <span>Menu</span>
        <Icon name="menu" size={18} />
      </button>
      <dialog
        ref={dialogRef}
        id="site-menu"
        aria-label="Site menu"
        className={styles.menuDialog}
        onClose={() => {
          triggerRef.current?.setAttribute('aria-expanded', 'false');
          triggerRef.current?.focus();
        }}
      >
        <div className={styles.menuInner}>
          <div className={styles.menuTop}>
            <span className={styles.menuLabel}>Index</span>
            <button
              type="button"
              className={styles.menuClose}
              onClick={close}
              aria-label="Close menu"
            >
              <Icon name="close" size={20} />
            </button>
          </div>
          <nav aria-label="Site">
            <ol role="list" className={styles.menuList}>
              {[...primaryNavigation, ctaNavigation].map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    // No prefetch: opening the menu would preload every route's CSS unused.
                    prefetch={false}
                    className={styles.menuLink}
                    aria-current={isActivePath(pathname, item.href) ? 'page' : undefined}
                    onClick={close}
                  >
                    <span className={styles.menuIndex}>{item.index}</span>
                    <span className={styles.menuText}>{item.label}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </nav>
          <div className={styles.menuFooter}>
            <p className={styles.menuContact}>{contactLine}</p>
            <ThemeSwitch />
          </div>
        </div>
      </dialog>
    </>
  );
}
