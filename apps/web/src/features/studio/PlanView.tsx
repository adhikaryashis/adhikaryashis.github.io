'use client';

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { furniture } from './logic/catalog';
import { pieceShape } from './logic/geometry';
import { projectOntoEdge, sampleEdge, type Edge, type Vec2 } from './logic/polygon';
import {
  cornerName,
  openingName,
  openingSpan,
  roomBounds,
  roomEdges,
  roomOutline,
  wallName,
  type WallOpening,
} from './logic/room';
import type { StudioAction, StudioDesign, StudioItem } from './logic/state';
import type { StudioMaterial } from './types';
import styles from './studio.module.css';

interface PlanViewProps {
  design: StudioDesign;
  selected: string | null;
  materials: ReadonlyMap<string, StudioMaterial>;
  dispatch: Dispatch<StudioAction>;
  onItemKeyDown(event: KeyboardEvent, item: StudioItem): void;
  /** Shows corner, curve and opening handles instead of editable furniture. */
  editRoom: boolean;
  selectedOpening: string | null;
  onSelectOpening(id: string | null): void;
  announce(message: string): void;
}

const SNAP = 0.05;
const FINE = 0.01;
const MARGIN = 0.8;

const snapTo = (value: number, step: number) => Math.round(value / step) * step;
const fmt = (value: number) => `${value < 0 ? '−' : ''}${Math.abs(value).toFixed(2)} m`;
const polyline = (points: readonly Vec2[]) =>
  points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(4)} ${p.z.toFixed(4)}`).join('');

type Handle = `v${number}` | `e${number}` | `o${string}`;

/** Points along an opening's stretch of wall, pushed out to the wall's centre line. */
function openingPoints(edge: Edge, opening: WallOpening, offset: number): Vec2[] {
  const { start, end } = openingSpan(edge, opening);
  const steps = edge.curved ? Math.max(2, Math.ceil((end - start) / 0.1)) : 1;
  return Array.from({ length: steps + 1 }, (_, k) => {
    const { p, n } = edge.at((start + ((end - start) * k) / steps) / edge.length);
    return { x: p.x + n.x * offset, z: p.z + n.z * offset };
  });
}

function describe(design: StudioDesign, handle: Handle, edges: readonly Edge[]): string {
  const { room } = design;
  const n = room.vertices.length;
  if (handle.startsWith('v')) {
    const index = Number(handle.slice(1));
    const vertex = room.vertices[index];
    if (!vertex) return '';
    const before = edges[(index - 1 + n) % n];
    const after = edges[index];
    return `${cornerName(index)} of ${n}: x ${fmt(vertex.x)}, z ${fmt(vertex.z)}. ${wallName((index - 1 + n) % n)} ${fmt(before?.length ?? 0)}, ${wallName(index)} ${fmt(after?.length ?? 0)}.`;
  }
  if (handle.startsWith('e')) {
    const index = Number(handle.slice(1));
    const edge = edges[index];
    if (!edge) return '';
    return `${wallName(index)} of ${n}: ${fmt(edge.length)} long, ${
      edge.curved
        ? `curved ${Math.abs(edge.bulge).toFixed(2)} m ${edge.bulge > 0 ? 'outward' : 'inward'}`
        : 'straight'
    }.`;
  }
  const opening = room.openings.find((candidate) => `o${candidate.id}` === handle);
  const edge = opening && edges[opening.edge];
  if (!opening || !edge) return '';
  const { start } = openingSpan(edge, opening);
  return `${openingName(opening)} on ${wallName(opening.edge)}: ${opening.width.toFixed(2)} m wide, ${fmt(start)} from the wall's start, ${fmt(edge.length - start - opening.width)} from its end.`;
}

/**
 * Top-down architectural plan. Always available: the accessible editing
 * surface (every piece and, in room mode, every corner, wall curve and
 * opening is a focusable control) and the no-WebGL fallback. SVG units are
 * metres, so positions map 1:1 to the design.
 */
export function PlanView({
  design,
  selected,
  materials,
  dispatch,
  onItemKeyDown,
  editRoom,
  selectedOpening,
  onSelectOpening,
  announce,
}: PlanViewProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<
    | { kind: 'item'; uid: string; dx: number; dz: number; moved: boolean; pointerId: number }
    | { kind: 'handle'; handle: Handle; moved: boolean; pointerId: number }
    | null
  >(null);
  const pendingFocus = useRef<Handle | null>(null);
  const [focused, setFocused] = useState<Handle | null>(null);
  const [pxPerMetre, setPxPerMetre] = useState(60);
  const { room } = design;
  const edges = useMemo(() => roomEdges(room), [room]);
  const outline = useMemo(() => roomOutline(room), [room]);
  const bounds = useMemo(() => roomBounds(room), [room]);
  const floor = materials.get(design.floor);
  const outlinePath = `${polyline(outline)}Z`;

  // Handle sizes follow the zoom level so touch targets stay usable.
  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const measure = () => {
      const scale = svg.getScreenCTM()?.a;
      if (scale && Number.isFinite(scale)) setPxPerMetre(scale);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [bounds.width, bounds.depth]);

  const readout = focused && editRoom ? describe(design, focused, edges) : '';
  useEffect(() => {
    if (readout) announce(readout);
  }, [readout, announce]);

  // Keep keyboard focus on the right handle after corners are added or removed.
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    svgRef.current?.querySelector<SVGElement>(`[data-handle="${target}"]`)?.focus();
  }, [room]);

  const radius = Math.max(0.05, 8 / pxPerMetre);
  const hit = Math.max(radius, 22 / pxPerMetre);
  const fontSize = Math.max(0.14, 11 / pxPerMetre);

  const toPlan = (event: PointerEvent) => {
    const matrix = svgRef.current?.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: point.x, z: point.y };
  };

  /* ── Furniture ─────────────────────────────────────────────────────────── */

  const onItemPointerDown = (event: PointerEvent<SVGGElement>, item: StudioItem) => {
    event.stopPropagation();
    dispatch({ type: 'select', uid: item.uid });
    const point = toPlan(event);
    if (!point || event.button !== 0) return;
    drag.current = {
      kind: 'item',
      uid: item.uid,
      dx: item.x - point.x,
      dz: item.z - point.z,
      moved: false,
      pointerId: event.pointerId,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  /* ── Room handles ──────────────────────────────────────────────────────── */

  const moveHandle = (handle: Handle, point: Vec2, record: boolean) => {
    if (handle.startsWith('v')) {
      dispatch({
        type: 'move-vertex',
        index: Number(handle.slice(1)),
        x: snapTo(point.x, SNAP),
        z: snapTo(point.z, SNAP),
        record,
      });
    } else if (handle.startsWith('e')) {
      const index = Number(handle.slice(1));
      const edge = edges[index];
      if (!edge) return;
      const dx = edge.b.x - edge.a.x;
      const dz = edge.b.z - edge.a.z;
      const n = { x: dz / edge.chord, z: -dx / edge.chord };
      const mid = { x: (edge.a.x + edge.b.x) / 2, z: (edge.a.z + edge.b.z) / 2 };
      const bulge = (point.x - mid.x) * n.x + (point.z - mid.z) * n.z;
      dispatch({ type: 'set-bulge', edge: index, bulge: snapTo(bulge, SNAP), record });
    } else {
      const opening = room.openings.find((candidate) => `o${candidate.id}` === handle);
      const edge = opening && edges[opening.edge];
      if (!opening || !edge) return;
      const s = snapTo(projectOntoEdge(edge, point), SNAP);
      dispatch({ type: 'update-opening', id: opening.id, patch: { t: s / edge.length }, record });
    }
  };

  const onHandlePointerDown = (event: PointerEvent<SVGGElement>, handle: Handle) => {
    event.stopPropagation();
    if (event.button !== 0) return;
    if (handle.startsWith('o')) onSelectOpening(handle.slice(1));
    drag.current = { kind: 'handle', handle, moved: false, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
  };

  const onPointerMove = (event: PointerEvent<SVGGElement>) => {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const point = toPlan(event);
    if (!point) return;
    if (!state.moved) {
      state.moved = true;
      dispatch({ type: 'checkpoint' });
    }
    if (state.kind === 'item') {
      dispatch({
        type: 'move',
        uid: state.uid,
        x: snapTo(point.x + state.dx, SNAP),
        z: snapTo(point.z + state.dz, SNAP),
        record: false,
      });
    } else moveHandle(state.handle, point, false);
  };

  const endDrag = () => {
    drag.current = null;
  };

  const onHandleKeyDown = (event: KeyboardEvent<SVGGElement>, handle: Handle) => {
    const step = event.shiftKey ? FINE : SNAP;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const arrow = arrows[event.key];
    const remove = event.key === 'Delete' || event.key === 'Backspace';
    if (handle.startsWith('v')) {
      const index = Number(handle.slice(1));
      const vertex = room.vertices[index];
      if (!vertex) return;
      if (arrow) {
        event.preventDefault();
        dispatch({
          type: 'move-vertex',
          index,
          x: Math.round((vertex.x + arrow[0] * step) * 100) / 100,
          z: Math.round((vertex.z + arrow[1] * step) * 100) / 100,
        });
      } else if (remove) {
        event.preventDefault();
        pendingFocus.current = `v${Math.min(index, room.vertices.length - 2)}`;
        dispatch({ type: 'delete-vertex', index });
      }
      return;
    }
    if (handle.startsWith('e')) {
      const index = Number(handle.slice(1));
      const bulge = room.bulges[index] ?? 0;
      if (arrow) {
        event.preventDefault();
        // Up / right push the wall out of the room, down / left pull it in.
        const direction = arrow[0] + -arrow[1];
        dispatch({
          type: 'set-bulge',
          edge: index,
          bulge: Math.round((bulge + direction * step) * 100) / 100,
        });
      } else if (event.key === 'Enter' || event.key === '+' || event.key === 'Insert') {
        event.preventDefault();
        pendingFocus.current = `v${index + 1}`;
        dispatch({ type: 'insert-vertex', edge: index });
      } else if (remove || event.key === '0') {
        event.preventDefault();
        dispatch({ type: 'set-bulge', edge: index, bulge: 0 });
      }
      return;
    }
    const opening = room.openings.find((candidate) => `o${candidate.id}` === handle);
    const edge = opening && edges[opening.edge];
    if (!opening || !edge) return;
    if (arrow) {
      event.preventDefault();
      const direction = arrow[0] + -arrow[1];
      dispatch({
        type: 'update-opening',
        id: opening.id,
        patch: { t: opening.t + (direction * step) / edge.length },
      });
    } else if (remove) {
      event.preventDefault();
      onSelectOpening(null);
      dispatch({ type: 'remove-opening', id: opening.id });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      onSelectOpening(opening.id);
    }
  };

  const handleProps = (handle: Handle, label: string) => ({
    'data-handle': handle,
    tabIndex: 0,
    role: 'button',
    'aria-label': label,
    className: styles.planHandle,
    onPointerDown: (event: PointerEvent<SVGGElement>) => onHandlePointerDown(event, handle),
    onPointerMove,
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onFocus: () => setFocused(handle),
    onBlur: () => setFocused((current) => (current === handle ? null : current)),
    onKeyDown: (event: KeyboardEvent<SVGGElement>) => onHandleKeyDown(event, handle),
  });

  // Floor pieces (rugs) first so furniture draws on top.
  const ordered = [...design.items].sort(
    (a, b) => Number(pieceShape(a)?.layer === 'object') - Number(pieceShape(b)?.layer === 'object'),
  );

  const viewBox = `${bounds.minX - MARGIN} ${bounds.minZ - MARGIN} ${bounds.width + MARGIN * 2} ${bounds.depth + MARGIN * 2}`;

  return (
    <div className={styles.planFrame}>
      <svg
        ref={svgRef}
        className={styles.plan}
        viewBox={viewBox}
        role="group"
        aria-label={`Floor plan with ${room.vertices.length} walls, about ${bounds.width.toFixed(1)} by ${bounds.depth.toFixed(1)} metres. ${design.items.length} pieces.${
          editRoom
            ? ' Room shape editing: Tab to a corner, wall midpoint or opening and use the arrow keys.'
            : ''
        }`}
        onPointerDown={() => {
          if (!editRoom) dispatch({ type: 'select', uid: null });
        }}
      >
        <defs>
          <pattern
            id="plan-grid"
            width="0.5"
            height="0.5"
            patternUnits="userSpaceOnUse"
            x={0}
            y={0}
          >
            <path d="M0.5 0H0V0.5" fill="none" className={styles.planGrid} />
          </pattern>
          <clipPath id="plan-floor">
            <path d={outlinePath} />
          </clipPath>
        </defs>
        {/* Walls: a double-width stroke whose inner half the floor covers. */}
        <path d={outlinePath} className={styles.planWalls} strokeLinejoin="miter" />
        <path d={outlinePath} fill={floor?.swatch ?? '#d8cfc2'} />
        <rect
          x={bounds.minX}
          y={bounds.minZ}
          width={bounds.width}
          height={bounds.depth}
          fill="url(#plan-grid)"
          clipPath="url(#plan-floor)"
        />

        {room.openings.map((opening) => {
          const edge = edges[opening.edge];
          if (!edge) return null;
          const centre = openingPoints(edge, opening, 0.06);
          const { start, end } = openingSpan(edge, opening);
          let swing: string | null = null;
          if (opening.kind === 'door') {
            const hinge = edge.at(start / edge.length);
            const latch = edge.at(end / edge.length).p;
            const leaf = {
              x: hinge.p.x - hinge.n.x * opening.width,
              z: hinge.p.z - hinge.n.z * opening.width,
            };
            const u = { x: leaf.x - hinge.p.x, z: leaf.z - hinge.p.z };
            const v = { x: latch.x - hinge.p.x, z: latch.z - hinge.p.z };
            const sweep = u.x * v.z - u.z * v.x > 0 ? 1 : 0;
            swing = `M${hinge.p.x} ${hinge.p.z}L${leaf.x} ${leaf.z}A${opening.width} ${opening.width} 0 0 ${sweep} ${latch.x} ${latch.z}`;
          }
          return (
            <g key={opening.id} aria-hidden="true">
              <path d={polyline(centre)} className={styles.planOpening} />
              {opening.kind === 'window' ? (
                <path d={polyline(centre)} className={styles.planGlass} />
              ) : (
                <path d={swing ?? ''} className={styles.planSwing} />
              )}
            </g>
          );
        })}

        {edges.map((edge, index) => {
          const { p, n } = edge.at(0.5);
          const offset = 0.3 + fontSize;
          const x = p.x + n.x * offset;
          const y = p.z + n.z * offset;
          // Read along the wall (never upside down), so side walls fit the margin.
          const along = (Math.atan2(n.x, -n.z) * 180) / Math.PI;
          const angle = along > 90 ? along - 180 : along < -90 ? along + 180 : along;
          return (
            <text
              key={index}
              x={x}
              y={y}
              transform={`rotate(${angle} ${x} ${y})`}
              className={styles.planDim}
              fontSize={fontSize}
              textAnchor="middle"
              dominantBaseline="middle"
              aria-hidden="true"
            >
              {edge.length.toFixed(2)} m
            </text>
          );
        })}

        {ordered.map((item) => {
          const shape = pieceShape(item);
          if (!shape) return null;
          const definition = furniture(item.type);
          const primary = definition
            ? materials.get(item.materials[definition.slots[0]?.id ?? ''] ?? '')
            : undefined;
          const isSelected = item.uid === selected && !editRoom;
          const fromLeft = (item.x - bounds.minX).toFixed(1);
          const fromBack = (item.z - bounds.minZ).toFixed(1);
          const round =
            item.type === 'side-table' || item.type === 'plant' || item.type === 'floor-lamp';
          const name = item.custom ? item.custom.name : shape.label;
          return (
            <g
              key={item.uid}
              transform={`translate(${item.x} ${item.z}) rotate(${item.rotation})`}
              className={editRoom ? styles.planItemMuted : styles.planItem}
              data-selected={isSelected || undefined}
              data-custom={item.custom ? '' : undefined}
              tabIndex={editRoom ? -1 : 0}
              role={editRoom ? undefined : 'button'}
              aria-hidden={editRoom || undefined}
              aria-pressed={editRoom ? undefined : isSelected}
              aria-label={
                editRoom
                  ? undefined
                  : `${name}${item.custom ? ' (your model)' : ''}, ${fromLeft} m from the left, ${fromBack} m from the back, rotated ${item.rotation} degrees`
              }
              onPointerDown={editRoom ? undefined : (event) => onItemPointerDown(event, item)}
              onPointerMove={editRoom ? undefined : onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onFocus={editRoom ? undefined : () => dispatch({ type: 'select', uid: item.uid })}
              onKeyDown={editRoom ? undefined : (event) => onItemKeyDown(event, item)}
            >
              <rect
                x={-shape.width / 2}
                y={-shape.depth / 2}
                width={shape.width}
                height={shape.depth}
                fill={primary?.swatch ?? '#c9c2b8'}
                className={styles.planShape}
                rx={round ? shape.width / 2 : 0.02}
              />
              <line
                x1={-shape.width / 2 + 0.05}
                x2={shape.width / 2 - 0.05}
                y1={shape.depth / 2 - 0.04}
                y2={shape.depth / 2 - 0.04}
                className={styles.planFront}
              />
              <text
                className={styles.planLabel}
                textAnchor="middle"
                dominantBaseline="middle"
                transform={`rotate(${-item.rotation})`}
              >
                {name.length > 18 ? `${name.slice(0, 17)}…` : name}
              </text>
            </g>
          );
        })}

        {editRoom ? (
          <g>
            {edges.map((edge, index) =>
              edge.curved ? (
                <path
                  key={`guide${index}`}
                  d={polyline(sampleEdge(edge))}
                  className={styles.planGuide}
                  aria-hidden="true"
                />
              ) : null,
            )}
            {room.openings.map((opening) => {
              const edge = edges[opening.edge];
              if (!edge) return null;
              const { p } = edge.at(opening.t);
              const handle: Handle = `o${opening.id}`;
              return (
                <g
                  key={handle}
                  {...handleProps(
                    handle,
                    `${openingName(opening)} on ${wallName(opening.edge)}, ${opening.width.toFixed(2)} m wide. Arrow keys slide it along the wall, Delete removes it.`,
                  )}
                  data-selected={selectedOpening === opening.id || undefined}
                >
                  <circle cx={p.x} cy={p.z} r={hit} className={styles.planHit} />
                  <rect
                    x={p.x - radius * 1.1}
                    y={p.z - radius * 1.1}
                    width={radius * 2.2}
                    height={radius * 2.2}
                    rx={radius * 0.3}
                    className={
                      opening.kind === 'door' ? styles.planHandleDoor : styles.planHandleWindow
                    }
                  />
                </g>
              );
            })}
            {edges.map((edge, index) => {
              const { p } = edge.at(0.5);
              const handle: Handle = `e${index}`;
              const r = radius * 1.15;
              return (
                <g
                  key={handle}
                  {...handleProps(
                    handle,
                    `${wallName(index)} midpoint, ${edge.length.toFixed(2)} m, ${edge.curved ? 'curved' : 'straight'}. Up or right curves it outward, down or left inward, Enter adds a corner here, Delete straightens it.`,
                  )}
                  onDoubleClick={() => {
                    pendingFocus.current = `v${index + 1}`;
                    dispatch({ type: 'insert-vertex', edge: index });
                  }}
                >
                  <circle cx={p.x} cy={p.z} r={hit} className={styles.planHit} />
                  <path
                    d={`M${p.x} ${p.z - r}L${p.x + r} ${p.z}L${p.x} ${p.z + r}L${p.x - r} ${p.z}Z`}
                    className={styles.planHandleEdge}
                  />
                </g>
              );
            })}
            {room.vertices.map((vertex, index) => {
              const handle: Handle = `v${index}`;
              return (
                <g
                  key={handle}
                  {...handleProps(
                    handle,
                    `${cornerName(index)} of ${room.vertices.length}. Arrow keys move it by 5 cm, with Shift by 1 cm. Delete removes it.`,
                  )}
                >
                  <circle cx={vertex.x} cy={vertex.z} r={hit} className={styles.planHit} />
                  <circle
                    cx={vertex.x}
                    cy={vertex.z}
                    r={radius}
                    className={styles.planHandleVertex}
                  />
                </g>
              );
            })}
          </g>
        ) : null}
      </svg>
      {readout ? (
        <p className={styles.planReadout} aria-hidden="true">
          {readout}
        </p>
      ) : null}
    </div>
  );
}
