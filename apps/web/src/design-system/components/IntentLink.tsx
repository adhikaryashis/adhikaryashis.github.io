'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, type ComponentProps } from 'react';

type IntentLinkProps = Omit<ComponentProps<typeof Link>, 'href' | 'prefetch'> & { href: Route };

/**
 * Link for dense grids: no viewport prefetching (avoids bulk payload fetches),
 * but prefetches once on hover, touch or keyboard focus — a clear navigation intent.
 */
export function IntentLink({
  href,
  onPointerEnter,
  onFocus,
  onTouchStart,
  ...rest
}: IntentLinkProps) {
  const router = useRouter();
  const done = useRef(false);
  const prefetch = useCallback(() => {
    if (done.current) return;
    done.current = true;
    router.prefetch(href);
  }, [href, router]);

  return (
    <Link
      {...rest}
      href={href}
      prefetch={false}
      onPointerEnter={(event) => {
        prefetch();
        onPointerEnter?.(event);
      }}
      onFocus={(event) => {
        prefetch();
        onFocus?.(event);
      }}
      onTouchStart={(event) => {
        prefetch();
        onTouchStart?.(event);
      }}
    />
  );
}
