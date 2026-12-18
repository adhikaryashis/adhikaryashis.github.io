import type { EnvironmentDefinition, LightingPresetId } from '@studio/asset-schema';
import { LIGHTING_LABELS } from '@/content/environments';
import { materialById } from '@/content/materials';
import { Body, Heading } from '@/design-system/primitives/Typography';
import { ArchitecturalPlate } from '@/design-system/visuals/ArchitecturalPlate';
import { MaterialSwatch } from '@/design-system/visuals/MaterialSwatch';
import styles from './gallery.module.css';

/* ── Lighting studies ─────────────────────────────────────────────────── */

export function LightingStudies({
  environment,
  palette,
}: {
  environment: EnvironmentDefinition;
  palette: string[];
}) {
  return (
    <ul className={styles.lightingGrid}>
      {environment.lighting.presets.map((preset: LightingPresetId) => (
        <li key={preset} className={styles.lightingItem}>
          <div className={styles.lightingFrame} data-preset={preset}>
            <ArchitecturalPlate
              seed={`${environment.id}/poster`}
              palette={palette}
              ratio="4/5"
              alt={`${environment.title} in ${LIGHTING_LABELS[preset].label.toLowerCase()} light (generated study)`}
            />
          </div>
          <p className={styles.lightingLabel}>
            <span>{LIGHTING_LABELS[preset].label}</span>
            <span className={styles.lightingTime}>{LIGHTING_LABELS[preset].time}</span>
          </p>
        </li>
      ))}
    </ul>
  );
}

/* ── Material slots ───────────────────────────────────────────────────── */

export function MaterialOptions({ environment }: { environment: EnvironmentDefinition }) {
  return (
    <dl className={styles.slots}>
      {environment.materialSlots.map((slot) => (
        <div key={slot.id} className={styles.slot}>
          <dt className={styles.slotLabel}>{slot.label}</dt>
          <dd className={styles.slotOptions}>
            <ul>
              {slot.options.map((option) => {
                const material = materialById(option);
                if (!material) return null;
                const isDefault = option === slot.default;
                return (
                  <li key={option} className={styles.slotOption}>
                    <span className={styles.slotSwatch} data-default={isDefault || undefined}>
                      <MaterialSwatch material={material} decorative />
                    </span>
                    <span>
                      {material.label}
                      {isDefault ? <span className={styles.slotDefault}> · shown</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ── Design notes (hotspots) ──────────────────────────────────────────── */

export function DesignNotes({ environment }: { environment: EnvironmentDefinition }) {
  return (
    <ol className={styles.notes}>
      {environment.hotspots.map((hotspot, i) => (
        <li key={hotspot.id} className={styles.note}>
          <span className={styles.noteIndex} aria-hidden="true">
            {String(i + 1).padStart(2, '0')}
          </span>
          <div>
            <Heading level={3} size="h5">
              {hotspot.title}
            </Heading>
            <Body>{hotspot.description}</Body>
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ── Anatomy (layers) ─────────────────────────────────────────────────── */

export function RoomAnatomy({ environment }: { environment: EnvironmentDefinition }) {
  const layers = [...environment.layers].sort((a, b) => b.order - a.order);
  return (
    <ol className={styles.anatomy} aria-label={`Layers of the ${environment.title}, top to bottom`}>
      {layers.map((layer, i) => (
        <li
          key={layer.id}
          className={styles.anatomyLayer}
          style={{ '--layer-i': i } as React.CSSProperties}
        >
          <span className={styles.anatomyPlane} aria-hidden="true" />
          <span className={styles.anatomyLabel}>
            <span className={styles.noteIndex}>{`L${String(layer.order).padStart(2, '0')}`}</span>
            {layer.label}
          </span>
        </li>
      ))}
    </ol>
  );
}
