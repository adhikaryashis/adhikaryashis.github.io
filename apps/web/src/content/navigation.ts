import type { Route } from 'next';

export interface NavItem {
  href: Route;
  label: string;
  /** Architectural index shown beside the label in large menus. */
  index: string;
  description: string;
}

export const primaryNavigation: NavItem[] = [
  {
    href: '/about',
    label: 'Approach',
    index: '01',
    description: 'How we think: architecture, AI exploration and human judgment.',
  },
  {
    href: '/services',
    label: 'Services',
    index: '02',
    description: 'From interior architecture to turnkey execution.',
  },
  {
    href: '/projects',
    label: 'Projects',
    index: '03',
    description: 'Sample concept studies and design narratives.',
  },
  {
    href: '/materials',
    label: 'Materials',
    index: '04',
    description: 'Textures and finishes from our library.',
  },
  {
    href: '/gallery',
    label: '3D Gallery',
    index: '05',
    description: 'Walk through our featured interiors in real time.',
  },
  {
    href: '/studio',
    label: 'Custom Studio',
    index: '06',
    description: 'Plan your own room in 3D and send it to us.',
  },
];

export const ctaNavigation: NavItem = {
  href: '/contact',
  label: 'Start a project',
  index: '07',
  description: 'Prepare a project enquiry.',
};

export const legalNavigation: Array<{ href: Route; label: string }> = [
  { href: '/privacy', label: 'Privacy' },
];

/** True when `pathname` is the item route or one of its children. */
export function isActivePath(pathname: string, href: string): boolean {
  const clean = (value: string) => (value.length > 1 ? value.replace(/\/+$/, '') : value);
  const current = clean(pathname);
  const target = clean(href);
  if (target === '/') return current === '/';
  return current === target || current.startsWith(`${target}/`);
}
