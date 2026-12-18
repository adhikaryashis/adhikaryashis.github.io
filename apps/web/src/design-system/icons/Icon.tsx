import type { SVGProps } from 'react';

/**
 * Stroke icon set on a 24-unit grid, 1.25px hairline strokes to match the
 * architectural drawing language. Decorative by default (aria-hidden);
 * pass `title` to make an icon meaningful on its own.
 */
const PATHS = {
  arrowRight: 'M4 12h15M13 6l6 6-6 6',
  arrowUpRight: 'M7 17 17 7M8 7h9v9',
  arrowLeft: 'M20 12H5M11 6l-6 6 6 6',
  arrowDown: 'M12 4v15M6 13l6 6 6-6',
  plus: 'M12 4v16M4 12h16',
  minus: 'M4 12h16',
  close: 'M5 5l14 14M19 5 5 19',
  menu: 'M3 8h18M3 16h18',
  sun: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9ZM12 2v2.5M12 19.5V22M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8 6 18M18 6l1.8-1.8',
  moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z',
  monitor: 'M3 4.5h18v12H3zM9 20.5h6M12 16.5v4',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  collapse: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  layers: 'm12 3 9 5-9 5-9-5 9-5ZM3 13l9 5 9-5M3 17.5l9 5 9-5',
  light:
    'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z',
  material: 'M4 4h16v16H4zM4 12h16M12 4v16M4 4l16 16',
  camera: 'M4 7h3l2-2.5h6L17 7h3v12H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 11v6M12 7.5v.5',
  reset: 'M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5',
  blueprint: 'M3 3h18v18H3zM3 9h6v12M9 9h12M15 9v6h6',
  cube: 'm12 2.5 8.5 4.8v9.4L12 21.5l-8.5-4.8V7.3L12 2.5ZM12 12l8.5-4.7M12 12v9.5M12 12 3.5 7.3',
  door: 'M5 21V3h11v18M5 21h14M13 12h.5',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  mail: 'M3 5.5h18v13H3zM3 6l9 7 9-7',
  phone:
    'M5 3.5h3.5l1.8 4.6-2.2 1.4a12 12 0 0 0 6.4 6.4l1.4-2.2 4.6 1.8V19a1.5 1.5 0 0 1-1.6 1.5A16.5 16.5 0 0 1 3.5 5.1 1.5 1.5 0 0 1 5 3.5Z',
  check: 'm4.5 12.5 5 5 10-11',
  alert: 'M12 3 2.5 20h19L12 3ZM12 10v5M12 17.5v.5',
  play: 'M7 4.5v15l12-7.5-12-7.5Z',
  pause: 'M7 4.5h3.5v15H7zM13.5 4.5H17v15h-3.5z',
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  rotate: 'M20 12a8 8 0 1 1-2.4-5.7M20 4v4.5h-4.5',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  upload: 'M12 20V9M7 14l5-5 5 5M5 4h14',
  share: 'm16 7-4-4-4 4M12 3v12M7 10H4v10h16V10h-3',
} as const;

export type IconName = keyof typeof PATHS;

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: number;
  title?: string;
  strokeWidth?: number;
}

export function Icon({ name, size = 20, title, strokeWidth = 1.25, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      focusable="false"
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      <path d={PATHS[name]} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
