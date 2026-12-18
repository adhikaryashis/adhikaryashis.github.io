import { buildPortal } from '@/design-system/visuals/portal';
import styles from './home.module.css';

/**
 * Hero poster: the architectural portal as server-rendered SVG. LCP element,
 * zero network requests, crisp at every DPR. The 3D portal (when published and
 * the device qualifies) mounts over it after idle.
 */
export function PortalPoster() {
  const portal = buildPortal();
  return (
    <svg
      className={styles.portal}
      viewBox={portal.viewBox}
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="A sequence of travertine archways receding toward a softly lit opening."
    >
      <defs>
        <linearGradient id="portal-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={portal.sky.from} />
          <stop offset="1" stopColor={portal.sky.to} />
        </linearGradient>
        <linearGradient id="portal-light" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffaf0" stopOpacity="0.85" />
          <stop offset="1" stopColor="#fffaf0" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width={portal.width} height={portal.height} fill="url(#portal-sky)" />
      <rect
        y={portal.height * 0.56}
        width={portal.width}
        height={portal.height * 0.44}
        fill={portal.floor}
      />
      <path d={portal.joints} stroke="#000" strokeOpacity="0.07" strokeWidth="1.5" fill="none" />
      <path d={portal.lightPath} fill="url(#portal-light)" />
      {portal.frames.map((frame, i) => (
        <g key={i}>
          {frame.reveals.map((reveal, j) => (
            <path key={j} d={reveal.d} fill={reveal.fill} />
          ))}
          <path d={frame.d} fill={frame.fill} fillRule="evenodd" />
        </g>
      ))}
    </svg>
  );
}
