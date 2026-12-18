'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { isProjectCategory, type ProjectCategory } from '@/content/project-categories';
import styles from './projects.module.css';

export interface FilterOption {
  value: ProjectCategory | null;
  label: string;
  count: number;
}

interface ProjectFilterProps {
  /** id of the server-rendered grid whose `data-filter` this island controls. */
  gridId: string;
  options: FilterOption[];
  total: number;
}

function hrefFor(pathname: string, value: ProjectCategory | null): Route {
  return (value ? `${pathname}?category=${value}` : pathname) as Route;
}

/**
 * Category filter island. The grid is server-rendered with every project (works
 * without JS, fully crawlable); this island only sets `data-filter` on it so CSS
 * hides non-matching cards. URL state (`?category=`) makes filters shareable.
 */
export function ProjectFilter({ gridId, options, total }: ProjectFilterProps) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const raw = params.get('category');
  const active = isProjectCategory(raw) ? raw : null;
  const visible = options.find((option) => option.value === active)?.count ?? total;

  useEffect(() => {
    const grid = document.getElementById(gridId);
    if (!grid) return;
    if (active) grid.dataset.filter = active;
    else delete grid.dataset.filter;
  }, [active, gridId]);

  useEffect(() => {
    // Normalise unknown categories in the URL back to "all".
    if (raw !== null && !active) router.replace(hrefFor(pathname, null), { scroll: false });
  }, [raw, active, pathname, router]);

  return (
    <div className={styles.filterBar}>
      <ul className={styles.filterList} aria-label="Filter projects by category">
        {options.map((option) => {
          const isActive = option.value === active;
          return (
            <li key={option.label}>
              <Link
                href={hrefFor(pathname, option.value)}
                scroll={false}
                replace
                prefetch={false}
                className={styles.filterChip}
                aria-current={isActive ? 'true' : undefined}
              >
                {option.label}
                <span className={styles.filterCount} aria-hidden="true">
                  {String(option.count).padStart(2, '0')}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className={styles.filterStatus} role="status" aria-live="polite">
        Showing {visible} of {total} projects
      </p>
    </div>
  );
}

/** Rendered while search params resolve (and as the static HTML): the "All" state. */
export function ProjectFilterFallback({ options, total }: Omit<ProjectFilterProps, 'gridId'>) {
  return (
    <div className={styles.filterBar}>
      <ul className={styles.filterList} aria-label="Filter projects by category">
        {options.map((option) => (
          <li key={option.label}>
            <a
              href={option.value ? `?category=${option.value}` : '?'}
              className={styles.filterChip}
              aria-current={option.value === null ? 'true' : undefined}
            >
              {option.label}
              <span className={styles.filterCount} aria-hidden="true">
                {String(option.count).padStart(2, '0')}
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className={styles.filterStatus}>
        Showing {total} of {total} projects
      </p>
    </div>
  );
}
