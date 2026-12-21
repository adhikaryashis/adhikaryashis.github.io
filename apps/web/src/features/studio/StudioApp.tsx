'use client';

import {
  getInitialQualityTier,
  probeWebGL2,
  readDeviceSignals,
  type QualityTier,
} from '@studio/three-engine/capabilities';
import type { Route } from 'next';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from 'react';
import { Icon, type IconName } from '@/design-system/icons/Icon';
import type { StoredModel } from './custom/store';
import { CustomFileError } from './custom/textures';
import { useCustomLibrary, type TextureEntry } from './custom/useCustomLibrary';
import { furniture, type MaterialFamily } from './logic/catalog';
import { modelDimensions, type LengthUnit } from './logic/custom';
import { pieceShape } from './logic/geometry';
import { STUDIO_ENQUIRY_KEY, STUDIO_STORAGE_KEY } from './logic/keys';
import {
  designFromHash,
  decodeDesign,
  encodeDesign,
  referencedModels,
  referencedTextureIds,
  SHARE_HASH_KEY,
} from './logic/serialize';
import {
  createInitialState,
  createStudioReducer,
  EMPTY_DESIGN,
  type StudioItem,
} from './logic/state';
import { summarizeDesign } from './logic/summary';
import { STUDIO_TEMPLATES, studioTemplate } from './logic/templates';
import { PlanView } from './PlanView';
import {
  Catalog,
  EmptySelection,
  Inspector,
  OWN_FILES_NOTE,
  RoomPanel,
  WallsPanel,
  type OwnModelsProps,
  type OwnTexturesProps,
} from './StudioPanels';
import type { SceneTexture, StudioSceneHandle } from './three/StudioScene';
import type { StudioMaterial } from './types';
import styles from './studio.module.css';

const StudioScene = dynamic(() => import('./three/StudioScene'), { ssr: false });

type View = '3d' | 'plan';
type Tab = 'add' | 'selected' | 'room' | 'walls' | 'share';

const TAB_LABELS: Record<Tab, string> = {
  add: 'Add',
  selected: 'Selected',
  room: 'Room',
  walls: 'Walls',
  share: 'Share',
};

const WIDE_QUERY = '(width >= 80rem)';

function useWide(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(WIDE_QUERY);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    () => window.matchMedia(WIDE_QUERY).matches,
    () => false,
  );
}

/**
 * WebGL2 support and a quality tier from device signals (no network). Phones,
 * low-tier and Save-Data visits open on the plan: building the 3D room blocks
 * the main thread there, so it waits until asked for.
 */
function probeCapabilities(): { available: boolean; tier: QualityTier; autoStart: boolean } {
  const maxTexture = probeWebGL2();
  const signals = readDeviceSignals(maxTexture);
  const tier = getInitialQualityTier(signals);
  const available = maxTexture !== null;
  return {
    available,
    tier,
    autoStart: available && !signals.isMobile && !signals.saveData && tier !== 'low',
  };
}

function initialDesign(index: ReadonlyMap<string, MaterialFamily>) {
  const fallback = studioTemplate('living') ?? EMPTY_DESIGN;
  if (typeof window === 'undefined') return { design: fallback, source: 'template' as const };
  const fromHash = designFromHash(window.location.hash, index, EMPTY_DESIGN);
  if (fromHash) return { design: fromHash, source: 'link' as const };
  try {
    const saved = window.localStorage.getItem(STUDIO_STORAGE_KEY);
    const restored = saved ? decodeDesign(saved, index, EMPTY_DESIGN) : null;
    if (restored) return { design: restored, source: 'saved' as const };
  } catch {
    /* storage unavailable — start from the template */
  }
  return { design: fallback, source: 'template' as const };
}

const fileMessage = (error: unknown, fallback: string) =>
  error instanceof CustomFileError ? error.message : fallback;

export default function StudioApp({ materials }: { materials: readonly StudioMaterial[] }) {
  const materialIndex = useMemo(
    () => new Map(materials.map((material) => [material.id, material.category])),
    [materials],
  );
  const materialMap = useMemo(
    () => new Map(materials.map((material) => [material.id, material])),
    [materials],
  );
  const reducer = useMemo(() => createStudioReducer(materialIndex), [materialIndex]);
  const start = useMemo(() => initialDesign(materialIndex), [materialIndex]);
  const [state, dispatch] = useReducer(reducer, start.design, createInitialState);
  const { design, selected } = state;
  const selectedItem = design.items.find((item) => item.uid === selected) ?? null;

  const wide = useWide();
  const [webgl] = useState(probeCapabilities);
  const [view, setView] = useState<View>(() => (webgl.autoStart ? '3d' : 'plan'));
  const [tabChoice, setTab] = useState<Tab>('room');
  const [ready, setReady] = useState(false);
  const [announcement, setAnnouncement] = useState(
    start.source === 'link'
      ? 'Shared design loaded.'
      : start.source === 'saved'
        ? 'Your saved design was restored.'
        : '',
  );
  const [toast, setToast] = useState<string | null>(null);
  const [selectedOpening, setSelectedOpening] = useState<string | null>(null);
  const [modelFiles, setModelFiles] = useState<{ busy: boolean; message: string | null }>({
    busy: false,
    message: null,
  });
  const [textureFiles, setTextureFiles] = useState<{ busy: boolean; message: string | null }>({
    busy: false,
    message: null,
  });
  const library = useCustomLibrary();
  const sceneHandle = useRef<StudioSceneHandle | null>(null);
  const planWrap = useRef<HTMLDivElement>(null);
  const label = useCallback((id: string) => materialMap.get(id)?.label ?? id, [materialMap]);
  const announce = useCallback((message: string) => setAnnouncement(message), []);

  // Selecting a piece brings its controls forward (state adjusted while rendering).
  const [seenSelection, setSeenSelection] = useState(selected);
  if (selected !== seenSelection) {
    setSeenSelection(selected);
    if (selected) setTab('selected');
  }
  // Refused or adjusted edits are announced and shown briefly.
  const [seenNotice, setSeenNotice] = useState(state.notice?.id ?? 0);
  if (state.notice && state.notice.id !== seenNotice) {
    setSeenNotice(state.notice.id);
    setAnnouncement(state.notice.message);
    setToast(state.notice.message);
  }
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const tab: Tab = wide && tabChoice === 'add' ? 'room' : tabChoice;
  const planVisible = view === 'plan' || !webgl.available;
  const editRoom = tab === 'walls' && planVisible;

  // A shared link was opened: keep it as the working copy, then drop the hash so
  // later edits are not overwritten by the link on reload.
  useEffect(() => {
    if (start.source === 'link')
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }, [start.source]);

  // Autosave (local only; never sent anywhere). Own files are referenced by id.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STUDIO_STORAGE_KEY, encodeDesign(design));
      } catch {
        /* quota or privacy mode — autosave is best-effort */
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [design]);

  /* ── The visitor's own files ─────────────────────────────────────────── */

  const sceneTextures = useMemo(
    () =>
      new Map<string, SceneTexture>(
        library.textures.map((texture) => [
          texture.id,
          { tileSize: texture.tileSize, roughness: texture.roughness, blob: texture.blob },
        ]),
      ),
    [library.textures],
  );
  const sceneModels = useMemo(
    () => new Set(library.models.map((model) => model.id)),
    [library.models],
  );
  const ownTextures = useMemo(
    () =>
      library.textures.map((texture) => ({ id: texture.id, name: texture.name, url: texture.url })),
    [library.textures],
  );
  const missing = useMemo(() => {
    if (library.status === 'loading') return [];
    const textures = referencedTextureIds(design)
      .filter((id) => !sceneTextures.has(id))
      .map((id) => design.textureNames[id] ?? 'an image texture');
    const models = referencedModels(design)
      .filter((model) => !sceneModels.has(model.id))
      .map((model) => model.name);
    return [...textures, ...models];
  }, [library.status, design, sceneTextures, sceneModels]);

  const placeModel = (model: StoredModel) => {
    dispatch({
      type: 'add-custom',
      model: { id: model.id, name: model.name, ...modelDimensions(model.size, model.unit) },
    });
    announce(`${model.name} added. Drag it, or use the arrow keys to move it.`);
  };

  const ownModels: OwnModelsProps = {
    models: library.models,
    used: library.used,
    available: library.status !== 'unavailable',
    busy: modelFiles.busy || library.status === 'loading',
    message: modelFiles.message,
    onImport: (file) => {
      setModelFiles({ busy: true, message: null });
      announce(`Reading ${file.name}…`);
      library.addModel(file).then(
        (model) => {
          setModelFiles({ busy: false, message: null });
          placeModel(model);
        },
        (error: unknown) => {
          const message = fileMessage(error, 'That file couldn’t be imported.');
          setModelFiles({ busy: false, message });
          announce(message);
        },
      );
    },
    onAdd: placeModel,
    onUnit: (model, unit: LengthUnit) => {
      library.updateModel(model.id, { unit }).then(
        (next) => {
          if (!next) return;
          setModelFiles({ busy: false, message: null });
          const size = modelDimensions(next.size, next.unit);
          dispatch({ type: 'custom-model-size', id: next.id, ...size });
          announce(
            `${next.name} is now ${size.width.toFixed(2)} by ${size.depth.toFixed(2)} by ${size.height.toFixed(2)} metres.`,
          );
        },
        (error: unknown) => {
          const message = fileMessage(error, 'That unit can’t be used.');
          setModelFiles({ busy: false, message });
          announce(message);
        },
      );
    },
    onRename: (model, name) => {
      void library.updateModel(model.id, { name }).then((next) => {
        if (next) dispatch({ type: 'rename-custom', id: next.id, name: next.name });
      });
    },
    onDelete: (model) => {
      dispatch({ type: 'forget-model', id: model.id });
      void library.removeModel(model.id);
      announce(`${model.name} deleted from this browser and removed from the room.`);
    },
  };

  const ownTextureProps: OwnTexturesProps = {
    textures: library.textures,
    used: library.used,
    available: library.status !== 'unavailable',
    busy: textureFiles.busy || library.status === 'loading',
    message: textureFiles.message,
    onUpload: (file) => {
      setTextureFiles({ busy: true, message: null });
      library.addTexture(file).then(
        (texture) => {
          setTextureFiles({ busy: false, message: null });
          announce(
            `${texture.name} added. It appears at the end of every finish list, for the floor, the walls and every piece.`,
          );
        },
        (error: unknown) => {
          const message = fileMessage(error, 'That image couldn’t be added.');
          setTextureFiles({ busy: false, message });
          announce(message);
        },
      );
    },
    onUpdate: (texture: TextureEntry, patch) => {
      void library.updateTexture(texture.id, patch);
      if (patch.name !== undefined && patch.name.trim())
        dispatch({ type: 'rename-custom', id: texture.id, name: patch.name.trim() });
    },
    onDelete: (texture) => {
      dispatch({ type: 'forget-texture', id: texture.id });
      void library.removeTexture(texture.id);
      announce(`${texture.name} deleted. Surfaces that used it are back to their default finish.`);
    },
  };

  /* ── Editing ─────────────────────────────────────────────────────────── */

  const add = (type: string) => {
    const definition = furniture(type);
    dispatch({ type: 'add', furniture: type });
    if (definition)
      announce(`${definition.label} added. Drag it, or use the arrow keys to move it.`);
  };

  const itemKeys = (event: KeyboardEvent, item: StudioItem) => {
    const name = item.custom?.name ?? pieceShape(item)?.label ?? 'Piece';
    const step = event.shiftKey ? 0.5 : 0.1;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      dispatch({ type: 'nudge', uid: item.uid, dx: move[0], dz: move[1] });
      return;
    }
    switch (event.key.toLowerCase()) {
      case 'r':
        event.preventDefault();
        dispatch({ type: 'rotate', uid: item.uid, delta: event.shiftKey ? -15 : 15 });
        announce(`${name} rotated.`);
        return;
      case 'delete':
      case 'backspace':
        event.preventDefault();
        dispatch({ type: 'remove', uid: item.uid });
        announce(`${name} removed. Press Control Z to undo.`);
        return;
      case 'd':
        if (event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        dispatch({ type: 'duplicate', uid: item.uid });
        announce(`${name} duplicated.`);
        return;
      case 'escape':
        dispatch({ type: 'select', uid: null });
        return;
      default:
    }
  };

  const onRootKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const typing = target.closest('input, select, textarea');
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !typing) {
      event.preventDefault();
      dispatch({ type: event.shiftKey ? 'redo' : 'undo' });
      announce(event.shiftKey ? 'Redone.' : 'Undone.');
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y' && !typing) {
      event.preventDefault();
      dispatch({ type: 'redo' });
      announce('Redone.');
      return;
    }
    // Item shortcuts from the 3D viewport (plan items handle their own).
    if (selectedItem && target.dataset.studioViewport !== undefined) itemKeys(event, selectedItem);
  };

  const shareUrl = () =>
    `${window.location.origin}${window.location.pathname}#${SHARE_HASH_KEY}=${encodeDesign(design)}`;

  const [shareState, setShareState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl());
      setShareState('copied');
      announce('Share link copied.');
    } catch {
      setShareState('failed');
    }
  };

  const download = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportImage = async () => {
    if (view === '3d' && sceneHandle.current) {
      const blob = await sceneHandle.current.capture();
      if (blob) download(blob, 'custom-studio-room.png');
      return;
    }
    const svg = planWrap.current?.querySelector('svg');
    if (svg)
      download(
        new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }),
        'custom-studio-plan.svg',
      );
  };

  const prepareEnquiry = () => {
    try {
      window.sessionStorage.setItem(STUDIO_ENQUIRY_KEY, summarizeDesign(design, label, shareUrl()));
    } catch {
      /* the contact page still works without the attachment */
    }
  };

  const openTab = (id: Tab) => {
    setTab(id);
    if (id === 'walls' && webgl.available && view !== 'plan') {
      setView('plan');
      announce('Plan view: Tab to a corner, wall midpoint or opening to edit the room shape.');
    }
  };

  const tabs: Tab[] = wide
    ? ['selected', 'room', 'walls', 'share']
    : ['add', 'selected', 'room', 'walls', 'share'];
  const tabsId = useId();
  const showLoader = view === '3d' && webgl.available && !ready;
  const missingNote =
    missing.length > 0 ? (
      <p className={styles.notice}>
        This design uses {missing.length === 1 ? 'a file' : `${missing.length} files`} of the
        designer&rsquo;s own that {missing.length === 1 ? 'isn’t' : 'aren’t'} in this browser (
        {missing.join(', ')}). Default finishes and same-size boxes stand in for them.
      </p>
    ) : null;

  return (
    <div className={styles.app} onKeyDown={onRootKeyDown}>
      <div className={styles.toolbar} role="toolbar" aria-label="Studio tools">
        <div className={styles.segmented} role="group" aria-label="View">
          <button
            type="button"
            aria-pressed={view === '3d'}
            onClick={() => setView('3d')}
            disabled={!webgl.available}
          >
            <Icon name="cube" size={16} /> 3D
          </button>
          <button type="button" aria-pressed={view === 'plan'} onClick={() => setView('plan')}>
            <Icon name="blueprint" size={16} /> Plan
          </button>
        </div>
        <div className={styles.toolGroup}>
          <ToolButton
            icon="undo"
            label="Undo (Ctrl+Z)"
            disabled={state.past.length === 0}
            onClick={() => dispatch({ type: 'undo' })}
          />
          <ToolButton
            icon="redo"
            label="Redo (Ctrl+Shift+Z)"
            disabled={state.future.length === 0}
            onClick={() => dispatch({ type: 'redo' })}
          />
          {view === '3d' ? (
            <ToolButton
              icon="reset"
              label="Reset camera"
              onClick={() => sceneHandle.current?.resetView()}
            />
          ) : null}
          <ToolButton
            icon="download"
            label={view === '3d' ? 'Download image (PNG)' : 'Download plan (SVG)'}
            onClick={exportImage}
          />
        </div>
        <label className={styles.templatePicker}>
          <span className="visually-hidden">Start from a template</span>
          <select
            value=""
            onChange={(event) => {
              const template = studioTemplate(event.target.value);
              if (!template) return;
              dispatch({ type: 'load', design: template });
              announce('Template loaded. Undo to go back to your previous room.');
            }}
          >
            <option value="" disabled>
              Templates…
            </option>
            {STUDIO_TEMPLATES.map((template) => (
              <option key={template.id} value={template.id}>
                {template.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {wide ? (
        <aside className={styles.catalog} aria-label="Add furniture">
          <Catalog onAdd={add} own={ownModels} />
        </aside>
      ) : null}

      <div
        className={styles.viewport}
        data-studio-viewport=""
        tabIndex={view === '3d' ? 0 : -1}
        aria-label={
          view === '3d'
            ? 'Room in 3D. Drag to orbit, pinch or scroll to zoom. With a piece selected: arrow keys move, R rotates, Delete removes.'
            : undefined
        }
      >
        {view === '3d' && webgl.available ? (
          <StudioScene
            design={design}
            selected={selected}
            materials={materials}
            tier={webgl.tier}
            dispatch={dispatch}
            handleRef={sceneHandle}
            onReady={() => setReady(true)}
            customTextures={sceneTextures}
            customModels={sceneModels}
          />
        ) : null}
        {planVisible ? (
          <div ref={planWrap} className={styles.planWrap}>
            {!webgl.available ? (
              <p className={styles.notice}>
                3D isn&rsquo;t available in this browser, so you&rsquo;re editing the floor plan.
                Everything else works the same.
              </p>
            ) : null}
            <PlanView
              design={design}
              selected={selected}
              materials={materialMap}
              dispatch={dispatch}
              onItemKeyDown={itemKeys}
              editRoom={editRoom}
              selectedOpening={selectedOpening}
              onSelectOpening={setSelectedOpening}
              announce={announce}
            />
          </div>
        ) : null}
        {view === 'plan' && !editRoom && webgl.available && !webgl.autoStart ? (
          <button type="button" className={styles.open3d} onClick={() => setView('3d')}>
            <Icon name="cube" size={16} /> View in 3D
          </button>
        ) : null}
        {showLoader ? (
          <div className={styles.sceneLoader} role="status">
            <span className={styles.sceneLoaderBar} />
            <span>Building your room in 3D…</span>
          </div>
        ) : null}
        {toast ? (
          <p className={styles.toast} aria-hidden="true">
            <Icon name="info" size={16} /> {toast}
          </p>
        ) : null}
        <p className={styles.hint} aria-hidden="true">
          {view === '3d'
            ? 'Drag pieces to move · drag space to orbit · scroll or pinch to zoom'
            : editRoom
              ? 'Drag ● corners · drag ◆ to curve a wall · double-click ◆ to add a corner'
              : 'Drag pieces to move · Tab to a piece and use arrow keys'}
        </p>
      </div>

      <div className={styles.panels}>
        <div role="tablist" aria-label="Studio panels" className={styles.tabs}>
          {tabs.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`${tabsId}-${id}-tab`}
              aria-selected={tab === id}
              aria-controls={`${tabsId}-${id}`}
              tabIndex={tab === id ? 0 : -1}
              onClick={() => openTab(id)}
              onKeyDown={(event) => {
                const index = tabs.indexOf(id);
                const next =
                  event.key === 'ArrowRight'
                    ? tabs[(index + 1) % tabs.length]
                    : event.key === 'ArrowLeft'
                      ? tabs[(index - 1 + tabs.length) % tabs.length]
                      : null;
                if (next) {
                  event.preventDefault();
                  openTab(next);
                  document.getElementById(`${tabsId}-${next}-tab`)?.focus();
                }
              }}
            >
              {TAB_LABELS[id]}
              {id === 'selected' && selectedItem ? (
                <span className={styles.tabDot} aria-hidden="true" />
              ) : null}
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          id={`${tabsId}-${tab}`}
          aria-labelledby={`${tabsId}-${tab}-tab`}
          className={styles.panel}
          tabIndex={0}
        >
          {tab !== 'share' ? missingNote : null}
          {tab === 'add' ? <Catalog onAdd={add} own={ownModels} /> : null}
          {tab === 'selected' ? (
            selectedItem ? (
              <Inspector
                item={selectedItem}
                materials={materials}
                ownTextures={ownTextures}
                textureNames={design.textureNames}
                modelAvailable={Boolean(
                  selectedItem.custom && sceneModels.has(selectedItem.custom.id),
                )}
                onRotate={(delta) => dispatch({ type: 'rotate', uid: selectedItem.uid, delta })}
                onDuplicate={() => dispatch({ type: 'duplicate', uid: selectedItem.uid })}
                onRemove={() => {
                  dispatch({ type: 'remove', uid: selectedItem.uid });
                  announce('Piece removed. Undo to restore it.');
                }}
                onMaterial={(slot, material, materialLabel) =>
                  dispatch({
                    type: 'set-material',
                    uid: selectedItem.uid,
                    slot,
                    material,
                    label: materialLabel,
                  })
                }
              />
            ) : (
              <EmptySelection
                items={design.items}
                onSelect={(uid) => dispatch({ type: 'select', uid })}
              />
            )
          ) : null}
          {tab === 'room' ? (
            <RoomPanel
              design={design}
              materials={materials}
              ownTextures={ownTextures}
              own={ownTextureProps}
              onResize={(dimension, value) => dispatch({ type: 'resize', [dimension]: value })}
              onSurface={(surface, material, materialLabel) =>
                dispatch({ type: 'set-surface', surface, material, label: materialLabel })
              }
              onLighting={(lighting) => dispatch({ type: 'set-lighting', lighting })}
            />
          ) : null}
          {tab === 'walls' ? (
            <WallsPanel
              design={design}
              planActive={planVisible}
              selectedOpening={selectedOpening}
              onShowPlan={() => setView('plan')}
              onPreset={(preset) => dispatch({ type: 'shape-preset', preset })}
              onBulge={(edge, bulge) => dispatch({ type: 'set-bulge', edge, bulge })}
              onSplit={(edge) => dispatch({ type: 'insert-vertex', edge })}
              onAddOpening={(edge, kind) => {
                dispatch({ type: 'add-opening', edge, kind });
                announce(`${kind === 'door' ? 'Door' : 'Window'} added to wall ${edge + 1}.`);
              }}
              onUpdateOpening={(id, patch) => dispatch({ type: 'update-opening', id, patch })}
              onRemoveOpening={(id) => {
                if (selectedOpening === id) setSelectedOpening(null);
                dispatch({ type: 'remove-opening', id });
              }}
            />
          ) : null}
          {tab === 'share' ? (
            <div className={styles.stack}>
              <h3 className={styles.panelHeading}>Send it to us</h3>
              <p className={styles.panelText}>
                Happy with the layout? Attach it to a project enquiry: we&rsquo;ll see the room
                shape, its walls, windows and doors, every piece and every finish you chose.
              </p>
              <Link
                href={'/contact?from=studio' as Route}
                className={styles.primaryAction}
                onClick={prepareEnquiry}
              >
                <Icon name="mail" size={16} /> Send this design with an enquiry
              </Link>
              <p className={styles.panelNote}>
                Pieces and finishes here are illustrative. Our full library is far larger —
                we&rsquo;ll confirm what&rsquo;s available for your project when we reply.
              </p>
              <h3 className={styles.panelHeading}>Keep or share</h3>
              <div className={styles.actionRow}>
                <button type="button" className={styles.secondaryAction} onClick={copyLink}>
                  <Icon name={shareState === 'copied' ? 'check' : 'share'} size={16} />
                  {shareState === 'copied' ? 'Link copied' : 'Copy share link'}
                </button>
                <button type="button" className={styles.secondaryAction} onClick={exportImage}>
                  <Icon name="download" size={16} />{' '}
                  {view === '3d' ? 'Download image' : 'Download plan'}
                </button>
              </div>
              {shareState === 'failed' ? (
                <p className={styles.panelNote}>
                  Copying was blocked by the browser. The link is the page address after you press
                  Copy again.
                </p>
              ) : null}
              <p className={styles.panelNote}>
                Your design is saved in this browser only. The share link carries the whole design
                in the address itself — nothing is uploaded.
              </p>
              <p className={styles.panelNote}>
                {OWN_FILES_NOTE} Anyone opening your link sees default finishes and same-size boxes
                in their place.
              </p>
              {missingNote}
              <button
                type="button"
                className={styles.textAction}
                onClick={() => {
                  dispatch({ type: 'load', design: EMPTY_DESIGN });
                  announce('Room cleared. Undo to restore it.');
                }}
              >
                Start over with an empty room
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}

function ToolButton({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon: IconName;
  label: string;
  onClick(): void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={styles.toolButton}
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon name={icon} size={18} />
    </button>
  );
}
