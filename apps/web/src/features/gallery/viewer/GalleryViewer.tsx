'use client';

import {
  getInitialQualityTier,
  MODEL_TIERS,
  pickModelTier,
  probeWebGL2,
  readDeviceSignals,
  resolveModelTier,
  type ModelTier,
  type QualityTier,
} from '@studio/three-engine/capabilities';
import { runtimeLighting } from '@studio/three-engine/lighting';
import type { LightingPresetId } from '@studio/asset-schema/lighting-ids';
import {
  type ComponentType,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Icon } from '@/design-system/icons/Icon';
import { useReducedMotion } from '@/motion/MotionProvider';
import type { GallerySceneHandle, GallerySceneProps } from './GalleryScene';
import type { ViewerEnvironment, ViewerHotspot, ViewerSelection } from './types';
import styles from './viewer.module.css';

/**
 * Gallery environment viewer: the existing poster image stays the preview
 * until the visitor presses "Load 3D". Only then is the 3D chunk fetched
 * (and, for published environments, the GLB for this device's tier), with
 * a staged progress bar. Nothing 3D is downloaded otherwise.
 */

type Phase = 'idle' | 'loading' | 'ready' | 'error' | 'unsupported';

interface Props {
  environment: ViewerEnvironment;
  /** Server-rendered poster (the LCP image), shown until 3D is ready. */
  children: ReactNode;
}

function initialMaterials(environment: ViewerEnvironment): Record<string, string> {
  return Object.fromEntries(environment.materialSlots.map((slot) => [slot.id, slot.default]));
}

function megabytes(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

const TIER_LABELS: Record<ModelTier, string> = {
  light: 'Light',
  balanced: 'Balanced',
  high: 'High',
  ultra: 'Ultra',
};

export function GalleryViewer({ environment, children }: Props) {
  const reducedMotion = useReducedMotion();
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState({ value: 0, stage: '' });
  const [error, setError] = useState('');
  const [tier, setTier] = useState<QualityTier>('medium');
  /** Detected model tier, and the visitor's override ('auto' follows detection). */
  const [detected, setDetected] = useState<ModelTier>('balanced');
  const [quality, setQuality] = useState<ModelTier | 'auto'>('auto');
  const [source, setSource] = useState<'published' | 'preview' | null>(null);
  const [Scene, setScene] = useState<ComponentType<GallerySceneProps> | null>(null);
  const [selection, setSelection] = useState<ViewerSelection>(() => ({
    lighting: environment.lighting.default,
    materials: initialMaterials(environment),
    explode: 0,
  }));
  const [scheme, setScheme] = useState<string | null>(environment.alternatives[0]?.id ?? null);
  const [viewpoint, setViewpoint] = useState({ id: environment.defaultViewpoint, nonce: 0 });
  const [activeHotspot, setActiveHotspot] = useState<ViewerHotspot | null>(null);
  const [immersive, setImmersive] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const stageRef = useRef<HTMLDivElement>(null);
  const hotspotRefs = useRef(new Map<string, HTMLElement>());
  const handleRef = useRef<GallerySceneHandle | null>(null);
  const slotSelectRefs = useRef(new Map<string, HTMLSelectElement>());
  const ids = useId();

  const materialLabels = useMemo(
    () => new Map(environment.materials.map((material) => [material.id, material.label])),
    [environment.materials],
  );

  const load = useCallback(() => {
    const maxTexture = probeWebGL2();
    if (maxTexture === null) {
      setPhase('unsupported');
      return;
    }
    const signals = readDeviceSignals(maxTexture);
    setTier(getInitialQualityTier(signals));
    setDetected(pickModelTier(signals));
    setError('');
    setPhase('loading');
    setProgress({ value: 0.05, stage: 'Loading the 3D engine' });
    import('./GalleryScene')
      .then((module) => {
        setScene(() => module.default);
        setProgress((current) => ({ value: Math.max(current.value, 0.2), stage: current.stage }));
      })
      .catch(() => {
        setError('The 3D engine could not be downloaded. Check your connection and try again.');
        setPhase('error');
      });
  }, []);

  const onProgress = useCallback((value: number, stage: string) => {
    setProgress((current) => ({ value: Math.max(current.value, value), stage }));
  }, []);
  const onReady = useCallback(
    (loadedSource: 'published' | 'preview') => {
      setSource(loadedSource);
      setProgress({ value: 1, stage: 'Ready' });
      setPhase('ready');
      setAnnouncement(`3D view of the ${environment.title} is ready.`);
    },
    [environment.title],
  );
  const onError = useCallback((message: string) => {
    setError(message);
    setPhase('error');
    setScene(null);
  }, []);

  const close = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    setImmersive(false);
    setScene(null);
    setPhase('idle');
    setSource(null);
    setActiveHotspot(null);
    setProgress({ value: 0, stage: '' });
    setAnnouncement('3D view closed.');
  }, []);

  // Full screen: the Fullscreen API where available, a fixed overlay otherwise (iOS).
  const toggleFullscreen = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    if (immersive) {
      setImmersive(false);
      return;
    }
    if (stage.requestFullscreen) {
      stage.requestFullscreen().catch(() => setImmersive(true));
    } else {
      setImmersive(true);
    }
  }, [immersive]);

  useEffect(() => {
    if (!immersive) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setImmersive(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [immersive]);

  const setLighting = (id: LightingPresetId) => {
    setSelection((current) => ({ ...current, lighting: id }));
    setAnnouncement(`Lighting: ${runtimeLighting(id).label}.`);
  };

  const setMaterial = (slot: string, id: string) => {
    setSelection((current) => ({ ...current, materials: { ...current.materials, [slot]: id } }));
    setScheme(null);
    setAnnouncement(
      `${environment.materialSlots.find((s) => s.id === slot)?.label ?? slot}: ${materialLabels.get(id) ?? id}.`,
    );
  };

  const applyScheme = (id: string) => {
    const alternative = environment.alternatives.find((candidate) => candidate.id === id);
    if (!alternative) return;
    setSelection((current) => ({
      ...current,
      materials: { ...initialMaterials(environment), ...alternative.materials },
    }));
    setScheme(id);
    setAnnouncement(`Scheme: ${alternative.label}.`);
  };

  const goTo = (id: string) => setViewpoint((current) => ({ id, nonce: current.nonce + 1 }));

  const openHotspot = (hotspot: ViewerHotspot) => {
    setActiveHotspot(hotspot);
    if (hotspot.viewpoint) goTo(hotspot.viewpoint);
    setAnnouncement(`${hotspot.title}. ${hotspot.description}`);
  };

  const glb = environment.glb;
  const target = glb ? resolveModelTier(glb, quality === 'auto' ? detected : quality) : null;
  const targetFile = glb && target ? glb[target] : undefined;
  // Light tier first for a fast first view, then the chosen tier streams in and swaps.
  const files =
    glb && targetFile
      ? glb.light && target !== 'light' && quality === 'auto'
        ? [glb.light, targetFile]
        : [targetFile]
      : [];
  const availableTiers = glb ? MODEL_TIERS.filter((id) => glb[id]) : [];
  const sizeNote = targetFile
    ? `Photoreal 3D model · ${megabytes(targetFile.bytes)} on this device`
    : 'Real-time 3D · built in your browser, nothing extra to download';
  const percent = Math.round(progress.value * 100);
  const active = phase === 'loading' || phase === 'ready';

  return (
    <div className={styles.viewer}>
      <div
        ref={stageRef}
        className={`${styles.stage} ${immersive ? styles.immersive : ''}`}
        data-phase={phase}
      >
        <div className={styles.poster} aria-hidden={phase === 'ready'}>
          {children}
        </div>

        {Scene && active ? (
          <div className={styles.canvas}>
            <Scene
              environment={environment}
              selection={selection}
              viewpoint={viewpoint}
              tier={tier}
              files={files}
              reducedMotion={reducedMotion}
              hotspotRefs={hotspotRefs}
              handleRef={handleRef}
              onProgress={onProgress}
              onReady={onReady}
              onError={onError}
            />
            {phase === 'ready' ? (
              <div className={styles.hotspots}>
                {environment.hotspots.map((hotspot, index) => (
                  <button
                    key={hotspot.id}
                    type="button"
                    ref={(element) => {
                      if (element) hotspotRefs.current.set(hotspot.id, element);
                      else hotspotRefs.current.delete(hotspot.id);
                    }}
                    className={styles.hotspot}
                    data-visible="false"
                    aria-pressed={activeHotspot?.id === hotspot.id}
                    onClick={() => openHotspot(hotspot)}
                  >
                    <span className={styles.hotspotIndex} aria-hidden="true">
                      {index + 1}
                    </span>
                    <span className={styles.hotspotLabel}>{hotspot.title}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {phase === 'idle' ? (
          <div className={styles.loadOverlay}>
            <button type="button" className={styles.loadButton} onClick={load}>
              <Icon name="cube" size={20} />
              <span>Load 3D</span>
            </button>
            <p className={styles.loadNote}>{sizeNote}</p>
          </div>
        ) : null}

        {phase === 'loading' ? (
          <div className={styles.progress}>
            <div
              className={styles.progressTrack}
              role="progressbar"
              aria-label={`Loading the 3D view of the ${environment.title}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              aria-valuetext={`${progress.stage}: ${percent}%`}
            >
              <span
                className={styles.progressBar}
                style={{ transform: `scaleX(${progress.value})` }}
              />
            </div>
            <p className={styles.progressText}>
              <span>{progress.stage}</span>
              <span className={styles.progressPct}>{percent}%</span>
            </p>
            {targetFile ? (
              <p className={styles.progressFile}>{megabytes(targetFile.bytes)} for this device</p>
            ) : null}
          </div>
        ) : null}

        {phase === 'error' || phase === 'unsupported' ? (
          <div className={styles.loadOverlay} role="alert">
            <p className={styles.errorText}>
              {phase === 'unsupported'
                ? 'This browser or device cannot show 3D (WebGL 2 is unavailable). The lighting studies, finishes and notes below show the same environment.'
                : error}
            </p>
            {phase === 'error' ? (
              <button type="button" className={styles.loadButton} onClick={load}>
                <Icon name="rotate" size={20} />
                <span>Try again</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {phase === 'ready' ? (
          <div className={styles.stageActions}>
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => handleRef.current?.resetView()}
            >
              <Icon name="rotate" size={18} />
              <span>Reset view</span>
            </button>
            <button type="button" className={styles.iconButton} onClick={toggleFullscreen}>
              <Icon name="expand" size={18} />
              <span>Full screen</span>
            </button>
            <button type="button" className={styles.iconButton} onClick={close}>
              <Icon name="close" size={18} />
              <span>Close 3D</span>
            </button>
          </div>
        ) : null}
      </div>

      <p className={styles.srOnly} aria-live="polite">
        {announcement}
      </p>

      {phase === 'ready' ? (
        <div className={styles.panel}>
          <p className={styles.source}>
            <Icon name="info" size={16} />
            <span>
              {source === 'published'
                ? 'Published 3D model, exported from the approved Blender scene.'
                : 'Real-time preview generated from the same layout as the Blender scene. The rendered studies below show the finished lighting.'}
            </span>
          </p>

          <fieldset className={styles.group}>
            <legend className={styles.legend}>Views</legend>
            <div className={styles.chips}>
              {environment.viewpoints.map((view) => (
                <button
                  key={view.id}
                  type="button"
                  className={styles.chip}
                  aria-pressed={viewpoint.id === view.id}
                  onClick={() => goTo(view.id)}
                >
                  {view.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className={styles.group}>
            <legend className={styles.legend}>Light</legend>
            <div className={styles.chips} role="radiogroup" aria-label="Time of day">
              {environment.lighting.presets.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selection.lighting === id}
                  className={styles.chip}
                  onClick={() => setLighting(id)}
                >
                  {runtimeLighting(id).label}
                </button>
              ))}
            </div>
          </fieldset>

          {availableTiers.length > 1 ? (
            <fieldset className={styles.group}>
              <legend className={styles.legend}>Quality</legend>
              <div className={styles.chips} role="radiogroup" aria-label="Model quality">
                {(['auto', ...availableTiers] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={quality === id}
                    className={styles.chip}
                    onClick={() => setQuality(id)}
                  >
                    {id === 'auto' ? `Auto (${TIER_LABELS[detected]})` : TIER_LABELS[id]}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}

          {environment.alternatives.length ? (
            <fieldset className={styles.group}>
              <legend className={styles.legend}>Schemes</legend>
              <div className={styles.chips} role="radiogroup" aria-label="Design scheme">
                {environment.alternatives.map((alternative) => (
                  <button
                    key={alternative.id}
                    type="button"
                    role="radio"
                    aria-checked={scheme === alternative.id}
                    className={styles.chip}
                    title={alternative.description}
                    onClick={() => applyScheme(alternative.id)}
                  >
                    {alternative.label}
                  </button>
                ))}
              </div>
            </fieldset>
          ) : null}

          <fieldset className={styles.group}>
            <legend className={styles.legend}>Finishes</legend>
            <div className={styles.finishes}>
              {environment.materialSlots.map((slot) => (
                <label key={slot.id} className={styles.finish}>
                  <span>{slot.label}</span>
                  <select
                    ref={(element) => {
                      if (element) slotSelectRefs.current.set(slot.id, element);
                      else slotSelectRefs.current.delete(slot.id);
                    }}
                    value={selection.materials[slot.id] ?? slot.default}
                    onChange={(event) => setMaterial(slot.id, event.target.value)}
                  >
                    {slot.options.map((option) => (
                      <option key={option} value={option}>
                        {materialLabels.get(option) ?? option}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className={styles.group}>
            <legend className={styles.legend}>Anatomy</legend>
            <label className={styles.range} htmlFor={`${ids}-explode`}>
              <span>Separate the layers</span>
              <input
                id={`${ids}-explode`}
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(selection.explode * 100)}
                onChange={(event) =>
                  setSelection((current) => ({
                    ...current,
                    explode: Number(event.target.value) / 100,
                  }))
                }
                aria-valuetext={`${Math.round(selection.explode * 100)}% separated`}
              />
            </label>
          </fieldset>

          <fieldset className={styles.group}>
            <legend className={styles.legend}>Points of interest</legend>
            <ol className={styles.hotspotList}>
              {environment.hotspots.map((hotspot) => (
                <li key={hotspot.id}>
                  <button
                    type="button"
                    className={`${styles.chip} ${styles.hotspotItem}`}
                    aria-pressed={activeHotspot?.id === hotspot.id}
                    onClick={() => openHotspot(hotspot)}
                  >
                    {hotspot.title}
                  </button>
                </li>
              ))}
            </ol>
            {activeHotspot ? (
              <div className={styles.hotspotCard}>
                <h3 className={styles.hotspotTitle}>{activeHotspot.title}</h3>
                <p>{activeHotspot.description}</p>
                {activeHotspot.materialSlot ? (
                  <button
                    type="button"
                    className={styles.chip}
                    onClick={() =>
                      slotSelectRefs.current.get(activeHotspot.materialSlot ?? '')?.focus()
                    }
                  >
                    Change this finish
                  </button>
                ) : null}
              </div>
            ) : null}
          </fieldset>
        </div>
      ) : null}
    </div>
  );
}
