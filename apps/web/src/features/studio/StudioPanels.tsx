'use client';

import { RUNTIME_LIGHTING } from '@studio/three-engine/lighting';
import { useId, useState, type ChangeEvent, type ReactNode } from 'react';
import { Icon } from '@/design-system/icons/Icon';
import type { StoredModel } from './custom/store';
import type { TextureEntry } from './custom/useCustomLibrary';
import {
  furniture,
  furnitureByCategory,
  ROOM_SURFACES,
  type MaterialFamily,
} from './logic/catalog';
import {
  CUSTOM_LIMITS,
  customMaterialId,
  customTextureIdOf,
  formatBytes,
  LENGTH_UNITS,
  MODEL_ACCEPT,
  modelDimensions,
  TEXTURE_LIMITS,
  type LengthUnit,
} from './logic/custom';
import { maxBulge } from './logic/polygon';
import {
  OPENING_LIMITS,
  openingName,
  openingSpan,
  rectangleSize,
  roomArea,
  roomBounds,
  roomEdges,
  ROOM_LIMITS,
  SHAPE_LIMITS,
  SHAPE_PRESETS,
  wallName,
  type OpeningKind,
  type OpeningPatch,
  type ShapePresetId,
} from './logic/room';
import type { StudioDesign, StudioItem } from './logic/state';
import type { StudioMaterial } from './types';
import styles from './studio.module.css';

export const OWN_FILES_NOTE =
  'Your own images and models stay in this browser (IndexedDB). They are never uploaded, and share links and enquiries carry only their names and sizes.';

/* ── Small parts ─────────────────────────────────────────────────────────── */

export function RangeField({
  label,
  value,
  limits,
  unit,
  onChange,
  disabled,
  format,
}: {
  label: string;
  value: number;
  limits: { min: number; max: number; step: number };
  unit: string;
  onChange(value: number): void;
  disabled?: boolean;
  format?: (value: number) => string;
}) {
  const id = useId();
  return (
    <div className={styles.range}>
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>
        {format ? format(value) : value.toFixed(2)} {unit}
      </output>
      <input
        id={id}
        type="range"
        min={limits.min}
        max={limits.max}
        step={limits.step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

function FootprintIcon({ width, depth, round }: { width: number; depth: number; round: boolean }) {
  const scale = 26 / Math.max(width, depth, 1);
  const w = Math.max(4, width * scale);
  const d = Math.max(4, depth * scale);
  return (
    <svg viewBox="0 0 30 30" width="30" height="30" aria-hidden="true" className={styles.footprint}>
      <rect x={15 - w / 2} y={15 - d / 2} width={w} height={d} rx={round ? w / 2 : 1} />
    </svg>
  );
}

/** A file picker styled as a button (the input stays focusable and labelled). */
function FilePicker({
  accept,
  label,
  busy,
  onFile,
}: {
  accept: string;
  label: string;
  busy: boolean;
  onFile(file: File): void;
}) {
  const id = useId();
  return (
    <div className={styles.filePicker}>
      <input
        id={id}
        type="file"
        accept={accept}
        className={styles.fileInput}
        disabled={busy}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onFile(file);
        }}
      />
      <label htmlFor={id} className={styles.secondaryAction} data-busy={busy || undefined}>
        <Icon name="upload" size={16} /> {busy ? 'Reading the file…' : label}
      </label>
    </div>
  );
}

function ConfirmDelete({ label, onConfirm }: { label: string; onConfirm(): void }) {
  const [asking, setAsking] = useState(false);
  return asking ? (
    <span className={styles.actionRow}>
      <button type="button" className={styles.dangerAction} onClick={onConfirm}>
        Delete for good
      </button>
      <button type="button" className={styles.secondaryAction} onClick={() => setAsking(false)}>
        Keep
      </button>
    </span>
  ) : (
    <button
      type="button"
      className={styles.iconAction}
      aria-label={label}
      title={label}
      onClick={() => setAsking(true)}
    >
      <Icon name="trash" size={16} />
    </button>
  );
}

function StorageMeter({ used }: { used: number }) {
  return (
    <p className={styles.panelMeta}>
      Using {formatBytes(used)} of {formatBytes(CUSTOM_LIMITS.totalBytes)} in this browser.
    </p>
  );
}

/* ── Add: catalogue and own models ───────────────────────────────────────── */

export interface OwnModelsProps {
  models: readonly StoredModel[];
  used: number;
  available: boolean;
  busy: boolean;
  message: string | null;
  onImport(file: File): void;
  onAdd(model: StoredModel): void;
  onUnit(model: StoredModel, unit: LengthUnit): void;
  onRename(model: StoredModel, name: string): void;
  onDelete(model: StoredModel): void;
}

function OwnModels({
  models,
  used,
  available,
  busy,
  message,
  onImport,
  onAdd,
  onUnit,
  onRename,
  onDelete,
}: OwnModelsProps) {
  return (
    <section aria-labelledby="studio-own-models" className={styles.catalogGroup}>
      <h4 className={styles.groupHeading} id="studio-own-models">
        Your own 3D models
      </h4>
      {available ? (
        <>
          <p className={styles.panelNote}>
            GLB, glTF (embedded), OBJ, FBX, STL or PLY, up to{' '}
            {formatBytes(CUSTOM_LIMITS.modelFileBytes)} and{' '}
            {CUSTOM_LIMITS.triangles.toLocaleString('en')} triangles. {OWN_FILES_NOTE}
          </p>
          <FilePicker
            accept={MODEL_ACCEPT}
            label="Import a 3D file"
            busy={busy}
            onFile={onImport}
          />
          {message ? (
            <p className={styles.fileMessage} role="alert">
              {message}
            </p>
          ) : null}
          {models.length > 0 ? (
            <ul role="list" className={styles.ownList}>
              {models.map((model) => (
                <OwnModelRow
                  key={model.id}
                  model={model}
                  onAdd={onAdd}
                  onUnit={onUnit}
                  onRename={onRename}
                  onDelete={onDelete}
                />
              ))}
            </ul>
          ) : null}
          <StorageMeter used={used} />
        </>
      ) : (
        <p className={styles.panelNote}>
          This browser doesn&rsquo;t allow the planner to store files (private browsing can block
          it), so importing models isn&rsquo;t available here.
        </p>
      )}
    </section>
  );
}

function OwnModelRow({
  model,
  onAdd,
  onUnit,
  onRename,
  onDelete,
}: Pick<OwnModelsProps, 'onAdd' | 'onUnit' | 'onRename' | 'onDelete'> & { model: StoredModel }) {
  const nameId = useId();
  const unitId = useId();
  const size = modelDimensions(model.size, model.unit);
  return (
    <li className={styles.ownItem}>
      <div className={styles.ownFields}>
        <label htmlFor={nameId} className="visually-hidden">
          Model name
        </label>
        <input
          id={nameId}
          className={styles.textInput}
          defaultValue={model.name}
          maxLength={60}
          onBlur={(event) => {
            if (event.target.value.trim() !== model.name) onRename(model, event.target.value);
          }}
        />
        <p className={styles.panelMeta}>
          {size.width.toFixed(2)} × {size.depth.toFixed(2)} × {size.height.toFixed(2)} m ·{' '}
          {model.format.toUpperCase()} · {formatBytes(model.bytes)}
        </p>
        <label htmlFor={unitId} className={styles.inlineField}>
          <span>File units</span>
          <select
            id={unitId}
            value={model.unit}
            onChange={(event) => onUnit(model, event.target.value as LengthUnit)}
          >
            {LENGTH_UNITS.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={styles.actionRow}>
        <button type="button" className={styles.secondaryAction} onClick={() => onAdd(model)}>
          <Icon name="plus" size={16} /> Add to room
        </button>
        <ConfirmDelete
          label={`Delete ${model.name} from this browser`}
          onConfirm={() => onDelete(model)}
        />
      </div>
    </li>
  );
}

export function Catalog({ onAdd, own }: { onAdd(type: string): void; own: OwnModelsProps }) {
  return (
    <div className={styles.stack}>
      <h3 className={styles.panelHeading}>Add furniture</h3>
      {furnitureByCategory().map((group) => (
        <section key={group.category} aria-label={group.label} className={styles.catalogGroup}>
          <h4 className={styles.groupHeading}>{group.label}</h4>
          <ul role="list" className={styles.catalogList}>
            {group.items.map((item) => (
              <li key={item.type}>
                <button
                  type="button"
                  className={styles.catalogItem}
                  onClick={() => onAdd(item.type)}
                >
                  <FootprintIcon
                    width={item.width}
                    depth={item.depth}
                    round={
                      item.type === 'side-table' ||
                      item.type === 'plant' ||
                      item.type === 'floor-lamp'
                    }
                  />
                  <span className={styles.catalogLabel}>
                    <span>{item.label}</span>
                    <span className={styles.catalogDims}>
                      {item.width.toFixed(2)} × {item.depth.toFixed(2)} m
                    </span>
                  </span>
                  <Icon name="plus" size={16} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <OwnModels {...own} />
    </div>
  );
}

/* ── Materials ───────────────────────────────────────────────────────────── */

export interface OwnTextureOption {
  id: string;
  name: string;
  url: string;
}

function MaterialChoice({
  legend,
  families,
  value,
  materials,
  ownTextures,
  missingName,
  onChange,
}: {
  legend: string;
  families: readonly MaterialFamily[];
  value: string;
  materials: readonly StudioMaterial[];
  ownTextures: readonly OwnTextureOption[];
  missingName?: string;
  onChange(id: string, label?: string): void;
}) {
  const name = useId();
  const options = materials.filter((material) => families.includes(material.category));
  const ownId = customTextureIdOf(value);
  const own = ownId ? ownTextures.find((texture) => texture.id === ownId) : undefined;
  const current = own
    ? `${own.name} (your texture)`
    : ownId
      ? `${missingName ?? 'Your texture'} (not in this browser, showing the default)`
      : (options.find((material) => material.id === value)?.label ?? value);
  return (
    <fieldset className={styles.materialChoice}>
      <legend>
        {legend}: <span className={styles.materialCurrent}>{current}</span>
      </legend>
      <div className={styles.swatches}>
        {options.map((material) => (
          <label key={material.id} className={styles.swatchOption} title={material.label}>
            <input
              type="radio"
              name={name}
              value={material.id}
              checked={material.id === value}
              onChange={() => onChange(material.id)}
            />
            <span
              className={styles.swatchChip}
              style={{
                background: `linear-gradient(135deg, ${material.swatch} 55%, ${material.vein})`,
              }}
              aria-hidden="true"
            />
            <span className="visually-hidden">{material.label}</span>
          </label>
        ))}
        {ownTextures.map((texture) => {
          const id = customMaterialId(texture.id);
          return (
            <label
              key={id}
              className={styles.swatchOption}
              title={`${texture.name} (your texture)`}
            >
              <input
                type="radio"
                name={name}
                value={id}
                checked={id === value}
                onChange={() => onChange(id, texture.name)}
              />
              <span
                className={styles.swatchChip}
                style={{ backgroundImage: `url(${texture.url})`, backgroundSize: 'cover' }}
                aria-hidden="true"
                data-own=""
              />
              <span className="visually-hidden">{texture.name} (your texture)</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/* ── Selected piece ──────────────────────────────────────────────────────── */

export function Inspector({
  item,
  materials,
  ownTextures,
  textureNames,
  modelAvailable,
  onRotate,
  onDuplicate,
  onRemove,
  onMaterial,
}: {
  item: StudioItem;
  materials: readonly StudioMaterial[];
  ownTextures: readonly OwnTextureOption[];
  textureNames: Record<string, string>;
  modelAvailable: boolean;
  onRotate(delta: number): void;
  onDuplicate(): void;
  onRemove(): void;
  onMaterial(slot: string, material: string, label?: string): void;
}) {
  const definition = furniture(item.type);
  const custom = item.custom;
  if (!definition && !custom) return null;
  const size = custom ?? definition!;
  return (
    <div className={styles.stack}>
      <div>
        <h3 className={styles.panelHeading}>{custom ? custom.name : definition!.label}</h3>
        <p className={styles.panelMeta}>
          {size.width.toFixed(2)} × {size.depth.toFixed(2)} × {size.height.toFixed(2)} m ·{' '}
          {item.rotation}°{custom ? ' · your own model' : ''}
        </p>
      </div>
      {custom && !modelAvailable ? (
        <p className={styles.notice}>
          This model isn&rsquo;t stored in this browser, so a box of the same size stands in for it.
        </p>
      ) : null}
      <div className={styles.actionRow}>
        <button
          type="button"
          className={styles.secondaryAction}
          onClick={() => onRotate(-15)}
          aria-label="Rotate 15 degrees anticlockwise"
        >
          <Icon name="rotate" size={16} className={styles.flip} /> −15°
        </button>
        <button
          type="button"
          className={styles.secondaryAction}
          onClick={() => onRotate(15)}
          aria-label="Rotate 15 degrees clockwise"
        >
          <Icon name="rotate" size={16} /> +15°
        </button>
        <button
          type="button"
          className={styles.secondaryAction}
          onClick={() => onRotate(90)}
          aria-label="90° — rotate a quarter turn"
        >
          90°
        </button>
      </div>
      {definition?.slots.map((slot) => {
        const value = item.materials[slot.id] ?? slot.default;
        const ownId = customTextureIdOf(value);
        return (
          <MaterialChoice
            key={slot.id}
            legend={slot.label}
            families={slot.families}
            value={value}
            materials={materials}
            ownTextures={ownTextures}
            missingName={ownId ? textureNames[ownId] : undefined}
            onChange={(material, label) => onMaterial(slot.id, material, label)}
          />
        );
      })}
      <div className={styles.actionRow}>
        <button type="button" className={styles.secondaryAction} onClick={onDuplicate}>
          <Icon name="copy" size={16} /> Duplicate
        </button>
        <button type="button" className={styles.dangerAction} onClick={onRemove}>
          <Icon name="trash" size={16} /> Remove
        </button>
      </div>
      <p className={styles.panelNote}>
        Keys: arrows move (Shift for 50 cm) · R rotates · D duplicates · Delete removes.
      </p>
    </div>
  );
}

export function EmptySelection({
  items,
  onSelect,
}: {
  items: readonly StudioItem[];
  onSelect(uid: string): void;
}) {
  return (
    <div className={styles.stack}>
      <h3 className={styles.panelHeading}>Nothing selected</h3>
      <p className={styles.panelText}>
        Tap a piece in the room, or choose one here, to move it, turn it and change its finishes.
      </p>
      {items.length > 0 ? (
        <ul role="list" className={styles.itemList}>
          {items.map((item) => (
            <li key={item.uid}>
              <button
                type="button"
                className={styles.itemButton}
                onClick={() => onSelect(item.uid)}
              >
                {item.custom?.name ?? furniture(item.type)?.label ?? item.type}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/* ── Room: size, surfaces, light and own textures ────────────────────────── */

export interface OwnTexturesProps {
  textures: readonly TextureEntry[];
  used: number;
  available: boolean;
  busy: boolean;
  message: string | null;
  onUpload(file: File): void;
  onUpdate(
    texture: TextureEntry,
    patch: Partial<Pick<TextureEntry, 'name' | 'tileSize' | 'roughness'>>,
  ): void;
  onDelete(texture: TextureEntry): void;
}

function OwnTextures({
  textures,
  used,
  available,
  busy,
  message,
  onUpload,
  onUpdate,
  onDelete,
}: OwnTexturesProps) {
  return (
    <section aria-labelledby="studio-own-textures" className={styles.stack}>
      <h3 className={styles.panelHeading} id="studio-own-textures">
        Your own textures
      </h3>
      {available ? (
        <>
          <p className={styles.panelNote}>
            Use a photo of a tile, fabric or wood on the floor, the walls or any piece. Images are
            scaled down to {CUSTOM_LIMITS.textureMaxSide} px. {OWN_FILES_NOTE}
          </p>
          <FilePicker accept="image/*" label="Add an image texture" busy={busy} onFile={onUpload} />
          {message ? (
            <p className={styles.fileMessage} role="alert">
              {message}
            </p>
          ) : null}
          {textures.length > 0 ? (
            <ul role="list" className={styles.ownList}>
              {textures.map((texture) => (
                <OwnTextureRow
                  key={texture.id}
                  texture={texture}
                  onUpdate={onUpdate}
                  onDelete={onDelete}
                />
              ))}
            </ul>
          ) : null}
          <StorageMeter used={used} />
        </>
      ) : (
        <p className={styles.panelNote}>
          This browser doesn&rsquo;t allow the planner to store files (private browsing can block
          it), so image textures aren&rsquo;t available here.
        </p>
      )}
    </section>
  );
}

function OwnTextureRow({
  texture,
  onUpdate,
  onDelete,
}: Pick<OwnTexturesProps, 'onUpdate' | 'onDelete'> & { texture: TextureEntry }) {
  const nameId = useId();
  return (
    <li className={styles.ownItem}>
      <div className={styles.ownHead}>
        <span
          className={styles.swatchChip}
          style={{ backgroundImage: `url(${texture.url})`, backgroundSize: 'cover' }}
          aria-hidden="true"
        />
        <div className={styles.ownFields}>
          <label htmlFor={nameId} className="visually-hidden">
            Texture name
          </label>
          <input
            id={nameId}
            className={styles.textInput}
            defaultValue={texture.name}
            maxLength={60}
            onBlur={(event) => {
              if (event.target.value.trim() !== texture.name)
                onUpdate(texture, { name: event.target.value });
            }}
          />
          <p className={styles.panelMeta}>
            {texture.width} × {texture.height} px · {formatBytes(texture.bytes)}
          </p>
        </div>
        <ConfirmDelete
          label={`Delete ${texture.name} from this browser`}
          onConfirm={() => onDelete(texture)}
        />
      </div>
      <RangeField
        label="Tile size"
        value={texture.tileSize}
        limits={TEXTURE_LIMITS.tile}
        unit="m"
        onChange={(tileSize) => onUpdate(texture, { tileSize })}
      />
      <RangeField
        label="Roughness"
        value={texture.roughness}
        limits={TEXTURE_LIMITS.roughness}
        unit=""
        onChange={(roughness) => onUpdate(texture, { roughness })}
      />
    </li>
  );
}

export function RoomPanel({
  design,
  materials,
  ownTextures,
  own,
  onResize,
  onSurface,
  onLighting,
}: {
  design: StudioDesign;
  materials: readonly StudioMaterial[];
  ownTextures: readonly OwnTextureOption[];
  own: OwnTexturesProps;
  onResize(dimension: 'width' | 'depth' | 'height', value: number): void;
  onSurface(surface: 'floor' | 'walls', material: string, label?: string): void;
  onLighting(lighting: (typeof RUNTIME_LIGHTING)[number]['id']): void;
}): ReactNode {
  const lightingName = useId();
  const { room } = design;
  const rectangle = rectangleSize(room);
  const bounds = roomBounds(room);
  const width =
    rectangle?.width ??
    Math.min(ROOM_LIMITS.width.max, Math.max(ROOM_LIMITS.width.min, bounds.width));
  const depth =
    rectangle?.depth ??
    Math.min(ROOM_LIMITS.depth.max, Math.max(ROOM_LIMITS.depth.min, bounds.depth));
  return (
    <div className={styles.stack}>
      <h3 className={styles.panelHeading}>Room</h3>
      <p className={styles.panelMeta}>
        {roomArea(room).toFixed(1)} m² floor area ·{' '}
        {rectangle ? 'rectangle' : `${room.vertices.length} walls (shape it in the Walls tab)`}
      </p>
      {rectangle ? null : (
        <p className={styles.panelNote}>
          Width and depth make the room a rectangle again; undo brings your shape back.
        </p>
      )}
      <RangeField
        label="Width"
        value={width}
        limits={ROOM_LIMITS.width}
        unit="m"
        onChange={(value) => onResize('width', value)}
      />
      <RangeField
        label="Depth"
        value={depth}
        limits={ROOM_LIMITS.depth}
        unit="m"
        onChange={(value) => onResize('depth', value)}
      />
      <RangeField
        label="Ceiling height"
        value={room.height}
        limits={ROOM_LIMITS.height}
        unit="m"
        onChange={(value) => onResize('height', value)}
      />
      {ROOM_SURFACES.map((surface) => {
        const ownId = customTextureIdOf(design[surface.id]);
        return (
          <MaterialChoice
            key={surface.id}
            legend={surface.label}
            families={surface.families}
            value={design[surface.id]}
            materials={materials}
            ownTextures={ownTextures}
            missingName={ownId ? design.textureNames[ownId] : undefined}
            onChange={(material, label) => onSurface(surface.id, material, label)}
          />
        );
      })}
      <fieldset className={styles.materialChoice}>
        <legend>Light</legend>
        <div className={styles.lightOptions}>
          {RUNTIME_LIGHTING.map((preset) => (
            <label key={preset.id} className={styles.lightOption}>
              <input
                type="radio"
                name={lightingName}
                value={preset.id}
                checked={design.lighting === preset.id}
                onChange={() => onLighting(preset.id)}
              />
              <span
                className={styles.lightChip}
                style={{
                  background: `linear-gradient(180deg, ${preset.sky.color}, ${preset.background})`,
                }}
                aria-hidden="true"
              />
              <span>{preset.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <OwnTextures {...own} />
    </div>
  );
}

/* ── Walls: shape, curves and openings ───────────────────────────────────── */

export function WallsPanel({
  design,
  planActive,
  selectedOpening,
  onShowPlan,
  onPreset,
  onBulge,
  onSplit,
  onAddOpening,
  onUpdateOpening,
  onRemoveOpening,
}: {
  design: StudioDesign;
  planActive: boolean;
  selectedOpening: string | null;
  onShowPlan(): void;
  onPreset(preset: ShapePresetId): void;
  onBulge(edge: number, bulge: number): void;
  onSplit(edge: number): void;
  onAddOpening(edge: number, kind: OpeningKind): void;
  onUpdateOpening(id: string, patch: OpeningPatch): void;
  onRemoveOpening(id: string): void;
}) {
  const { room } = design;
  const edges = roomEdges(room);
  const presetId = useId();
  const counts = { window: 0, door: 0 };
  const numbered = new Map(
    room.openings.map((opening) => {
      counts[opening.kind] += 1;
      return [opening.id, `${openingName(opening)} ${counts[opening.kind]}`];
    }),
  );
  return (
    <div className={styles.stack}>
      <h3 className={styles.panelHeading}>Walls and openings</h3>
      <p className={styles.panelMeta}>
        {room.vertices.length} walls · {roomArea(room).toFixed(1)} m² · {room.openings.length}{' '}
        opening{room.openings.length === 1 ? '' : 's'}
      </p>
      {planActive ? (
        <p className={styles.panelNote}>
          On the plan: drag a corner (●) to move it, drag a wall&rsquo;s middle (◆) to curve it,
          double-click ◆ to add a corner. With the keyboard, Tab to a handle: arrows move it by 5 cm
          (Shift: 1 cm), Enter on ◆ adds a corner, Delete removes a corner or opening.
        </p>
      ) : (
        <button type="button" className={styles.secondaryAction} onClick={onShowPlan}>
          <Icon name="blueprint" size={16} /> Edit corners on the plan
        </button>
      )}
      <label htmlFor={presetId} className={styles.inlineField}>
        <span>Start from a shape</span>
        <select
          id={presetId}
          value=""
          onChange={(event) => {
            if (event.target.value) onPreset(event.target.value as ShapePresetId);
          }}
        >
          <option value="" disabled>
            Choose…
          </option>
          {SHAPE_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.label}
            </option>
          ))}
        </select>
      </label>
      <ol className={styles.wallList}>
        {edges.map((edge, index) => {
          const limit = Math.floor(maxBulge(edge.chord) * 20) / 20;
          const openings = room.openings.filter((opening) => opening.edge === index);
          return (
            <li key={index} className={styles.wallItem}>
              <h4 className={styles.wallHeading}>
                {wallName(index)} <span>{edge.length.toFixed(2)} m</span>
              </h4>
              <RangeField
                label="Curve (out + / in −)"
                value={room.bulges[index] ?? 0}
                limits={{ min: -limit, max: limit, step: 0.05 }}
                unit="m"
                onChange={(value) => onBulge(index, value)}
              />
              <div className={styles.actionRow}>
                <button
                  type="button"
                  className={styles.smallAction}
                  onClick={() => onAddOpening(index, 'window')}
                >
                  <Icon name="plus" size={14} /> Window
                </button>
                <button
                  type="button"
                  className={styles.smallAction}
                  onClick={() => onAddOpening(index, 'door')}
                >
                  <Icon name="plus" size={14} /> Door
                </button>
                <button
                  type="button"
                  className={styles.smallAction}
                  onClick={() => onSplit(index)}
                  disabled={room.vertices.length >= SHAPE_LIMITS.vertices.max}
                >
                  Split wall
                </button>
              </div>
              {openings.map((opening) => {
                const span = openingSpan(edge, opening);
                const margin = OPENING_LIMITS.endMargin;
                const maxStart = edge.length - margin - opening.width;
                const maxHead = room.height - OPENING_LIMITS.lintel;
                const minHeight =
                  opening.kind === 'door'
                    ? OPENING_LIMITS.doorHeight.min
                    : OPENING_LIMITS.height.min;
                const toT = (start: number, width: number) => (start + width / 2) / edge.length;
                return (
                  <fieldset
                    key={opening.id}
                    className={styles.openingFields}
                    data-selected={selectedOpening === opening.id || undefined}
                  >
                    <legend>{numbered.get(opening.id)}</legend>
                    <div className={styles.segmented} role="group" aria-label="Kind">
                      {(['window', 'door'] as const).map((kind) => (
                        <button
                          key={kind}
                          type="button"
                          aria-pressed={opening.kind === kind}
                          onClick={() => onUpdateOpening(opening.id, { kind })}
                        >
                          {kind === 'window' ? 'Window' : 'Door'}
                        </button>
                      ))}
                    </div>
                    <RangeField
                      label="From the wall's start"
                      value={Math.round(span.start * 100) / 100}
                      limits={{ min: margin, max: Math.max(margin, maxStart), step: 0.05 }}
                      disabled={maxStart <= margin}
                      unit="m"
                      onChange={(start) =>
                        onUpdateOpening(opening.id, { t: toT(start, opening.width) })
                      }
                    />
                    <RangeField
                      label="Width"
                      value={opening.width}
                      limits={{
                        min: OPENING_LIMITS.width.min,
                        max: Math.max(
                          OPENING_LIMITS.width.min,
                          Math.min(OPENING_LIMITS.width.max, edge.length - margin * 2),
                        ),
                        step: 0.05,
                      }}
                      unit="m"
                      onChange={(width) => onUpdateOpening(opening.id, { width })}
                    />
                    <RangeField
                      label="Height"
                      value={opening.height}
                      limits={{
                        min: minHeight,
                        max: Math.max(minHeight, maxHead - opening.sill),
                        step: 0.05,
                      }}
                      unit="m"
                      onChange={(height) => onUpdateOpening(opening.id, { height })}
                    />
                    {opening.kind === 'window' ? (
                      <RangeField
                        label="Sill height"
                        value={opening.sill}
                        limits={{ min: 0, max: Math.max(0, maxHead - opening.height), step: 0.05 }}
                        unit="m"
                        onChange={(sill) => onUpdateOpening(opening.id, { sill })}
                      />
                    ) : null}
                    <button
                      type="button"
                      className={styles.textAction}
                      onClick={() => onRemoveOpening(opening.id)}
                    >
                      Remove {numbered.get(opening.id)?.toLowerCase()}
                    </button>
                  </fieldset>
                );
              })}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
