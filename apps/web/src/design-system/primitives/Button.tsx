import Link from 'next/link';
import type { Route } from 'next';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from '../icons/Icon';
import styles from './button.module.css';
import { cx } from './Layout';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet';

interface CommonProps {
  variant?: ButtonVariant;
  size?: 'default' | 'small';
  icon?: IconName | null;
  children: ReactNode;
  className?: string;
}

function classes(variant: ButtonVariant, size: 'default' | 'small', className?: string) {
  return cx(
    styles.button,
    variant === 'secondary' && styles.secondary,
    variant === 'quiet' && styles.quiet,
    size === 'small' && styles.small,
    className,
  );
}

export function Button({
  variant = 'primary',
  size = 'default',
  icon = null,
  children,
  className,
  type = 'button',
  ...rest
}: CommonProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={classes(variant, size, className)} {...rest}>
      <span>{children}</span>
      {icon ? <Icon name={icon} size={16} className={styles.icon} /> : null}
    </button>
  );
}

interface LinkButtonProps extends CommonProps {
  href: Route;
  prefetch?: boolean;
  'aria-label'?: string;
}

/** Internal navigation styled as a button. */
export function LinkButton({
  href,
  variant = 'primary',
  size = 'default',
  icon = 'arrowRight',
  children,
  className,
  prefetch,
  ...rest
}: LinkButtonProps) {
  return (
    <Link href={href} prefetch={prefetch} className={classes(variant, size, className)} {...rest}>
      <span>{children}</span>
      {icon ? <Icon name={icon} size={16} className={styles.icon} /> : null}
    </Link>
  );
}

interface AnchorButtonProps
  extends CommonProps, Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'children'> {
  href: string;
}

/** Non-route links (mailto:, tel:, external) styled as buttons. */
export function AnchorButton({
  href,
  variant = 'primary',
  size = 'default',
  icon = 'arrowRight',
  children,
  className,
  ...rest
}: AnchorButtonProps) {
  const external = /^https?:\/\//.test(href);
  return (
    <a
      href={href}
      className={classes(variant, size, className)}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      {...rest}
    >
      <span>{children}</span>
      {icon ? <Icon name={icon} size={16} className={styles.icon} /> : null}
    </a>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  label: string;
}

export function IconButton({ icon, label, className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cx(styles.iconButton, className)}
      {...rest}
    >
      <Icon name={icon} size={18} />
    </button>
  );
}
