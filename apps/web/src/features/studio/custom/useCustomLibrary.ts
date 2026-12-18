'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  cleanName,
  CUSTOM_LIMITS,
  detectUnit,
  formatBytes,
  modelDimensions,
  modelFormatOf,
  modelSizeProblem,
  LENGTH_UNITS,
  newCustomId,
  storageProblem,
  TEXTURE_LIMITS,
  type LengthUnit,
} from '../logic/custom';
import { disposeAllTemplates, disposeTemplate, rememberTemplate } from './runtime';
import {
  deleteModel,
  deleteTexture,
  isQuotaError,
  isStorageAvailable,
  listModels,
  listTextures,
  putModel,
  putTexture,
  type StoredModel,
  type StoredTexture,
} from './store';
import { CustomFileError, prepareTexture } from './textures';

export interface TextureEntry extends StoredTexture {
  /** Object URL of the stored image, for previews. */
  url: string;
}

export type LibraryStatus = 'loading' | 'ready' | 'unavailable';

export interface CustomLibrary {
  status: LibraryStatus;
  textures: TextureEntry[];
  models: StoredModel[];
  used: number;
  addTexture(file: File): Promise<TextureEntry>;
  updateTexture(
    id: string,
    patch: Partial<Pick<StoredTexture, 'name' | 'tileSize' | 'roughness'>>,
  ): Promise<void>;
  removeTexture(id: string): Promise<void>;
  addModel(file: File): Promise<StoredModel>;
  updateModel(
    id: string,
    patch: Partial<Pick<StoredModel, 'name' | 'unit'>>,
  ): Promise<StoredModel | null>;
  removeModel(id: string): Promise<void>;
}

const unitLabel = (unit: LengthUnit) =>
  LENGTH_UNITS.find((candidate) => candidate.id === unit)?.label.toLowerCase() ?? unit;

function storageError(error: unknown): CustomFileError {
  if (error instanceof CustomFileError) return error;
  if (isQuotaError(error))
    return new CustomFileError(
      'Your browser has no more storage space for this site. Delete a texture or model, or free space in your browser settings.',
    );
  return new CustomFileError(
    'Your browser refused to store the file (private browsing can block storage).',
  );
}

/** The visitor's own textures and models, loaded from IndexedDB. */
export function useCustomLibrary(): CustomLibrary {
  const [status, setStatus] = useState<LibraryStatus>(() =>
    isStorageAvailable() ? 'loading' : 'unavailable',
  );
  const [textures, setTextures] = useState<TextureEntry[]>([]);
  const [models, setModels] = useState<StoredModel[]>([]);
  const urls = useRef(new Set<string>());

  const preview = useCallback((record: StoredTexture): TextureEntry => {
    const url = URL.createObjectURL(record.blob);
    urls.current.add(url);
    return { ...record, url };
  }, []);

  useEffect(() => {
    let live = true;
    const created = urls.current;
    if (!isStorageAvailable()) return;
    Promise.all([listTextures(), listModels()])
      .then(([storedTextures, storedModels]) => {
        if (!live) return;
        const byAge = <T extends { createdAt: number }>(a: T, b: T) => a.createdAt - b.createdAt;
        setTextures(storedTextures.sort(byAge).map(preview));
        setModels(storedModels.sort(byAge));
        setStatus('ready');
      })
      .catch(() => live && setStatus('unavailable'));
    return () => {
      live = false;
      for (const url of created) URL.revokeObjectURL(url);
      created.clear();
      disposeAllTemplates();
    };
  }, [preview]);

  const used = useMemo(
    () =>
      textures.reduce((sum, texture) => sum + texture.bytes, 0) +
      models.reduce((sum, model) => sum + model.bytes, 0),
    [textures, models],
  );

  const addTexture = useCallback(
    async (file: File) => {
      if (status !== 'ready')
        throw new CustomFileError('This browser can’t store files for the planner.');
      const prepared = await prepareTexture(file);
      const problem = storageProblem(used, prepared.blob.size);
      if (problem) throw new CustomFileError(problem);
      const record: StoredTexture = {
        id: newCustomId(),
        name: cleanName(file.name, 'My texture'),
        tileSize: 1,
        roughness: 0.6,
        width: prepared.width,
        height: prepared.height,
        bytes: prepared.blob.size,
        blob: prepared.blob,
        createdAt: Date.now(),
      };
      try {
        await putTexture(record);
      } catch (error) {
        throw storageError(error);
      }
      const entry = preview(record);
      setTextures((current) => [...current, entry]);
      return entry;
    },
    [status, used, preview],
  );

  const updateTexture = useCallback<CustomLibrary['updateTexture']>(
    async (id, patch) => {
      const current = textures.find((texture) => texture.id === id);
      if (!current) return;
      const clamp = (value: number, limits: { min: number; max: number }) =>
        Math.min(limits.max, Math.max(limits.min, Math.round(value * 100) / 100));
      const next: TextureEntry = {
        ...current,
        ...(patch.name === undefined ? {} : { name: cleanName(patch.name, current.name) }),
        ...(patch.tileSize === undefined
          ? {}
          : { tileSize: clamp(patch.tileSize, TEXTURE_LIMITS.tile) }),
        ...(patch.roughness === undefined
          ? {}
          : { roughness: clamp(patch.roughness, TEXTURE_LIMITS.roughness) }),
      };
      setTextures((list) => list.map((texture) => (texture.id === id ? next : texture)));
      const { url: _url, ...record } = next;
      await putTexture(record).catch(() => undefined);
    },
    [textures],
  );

  const removeTexture = useCallback(async (id: string) => {
    await deleteTexture(id).catch(() => undefined);
    setTextures((list) => {
      const removed = list.find((texture) => texture.id === id);
      if (removed) {
        URL.revokeObjectURL(removed.url);
        urls.current.delete(removed.url);
      }
      return list.filter((texture) => texture.id !== id);
    });
  }, []);

  const addModel = useCallback(
    async (file: File) => {
      if (status !== 'ready')
        throw new CustomFileError('This browser can’t store files for the planner.');
      const format = modelFormatOf(file.name);
      if (!format)
        throw new CustomFileError(
          'Choose a .glb, .gltf, .obj, .fbx, .stl or .ply file. Other formats can be converted with free tools such as Blender.',
        );
      if (file.size > CUSTOM_LIMITS.modelFileBytes)
        throw new CustomFileError(
          `That file is ${formatBytes(file.size)}. Models up to ${formatBytes(CUSTOM_LIMITS.modelFileBytes)} can be imported: try compressing or simplifying it.`,
        );
      const problem = storageProblem(used, file.size);
      if (problem) throw new CustomFileError(problem);
      const { parseModel } = await import('./importers');
      const template = await parseModel(await file.arrayBuffer(), format);
      const unit = detectUnit(template.size, format);
      const sizeProblem = modelSizeProblem(modelDimensions(template.size, unit), unitLabel(unit));
      if (sizeProblem) {
        template.dispose();
        throw new CustomFileError(sizeProblem);
      }
      const record: StoredModel = {
        id: newCustomId(),
        name: cleanName(file.name, 'My model'),
        format,
        fileName: file.name,
        bytes: file.size,
        blob: file,
        unit,
        size: template.size,
        triangles: template.triangles,
        createdAt: Date.now(),
      };
      try {
        await putModel(record);
      } catch (error) {
        template.dispose();
        throw storageError(error);
      }
      rememberTemplate(record.id, template);
      setModels((list) => [...list, record]);
      return record;
    },
    [status, used],
  );

  const updateModel = useCallback<CustomLibrary['updateModel']>(
    async (id, patch) => {
      const current = models.find((model) => model.id === id);
      if (!current) return null;
      const next: StoredModel = {
        ...current,
        ...(patch.name === undefined ? {} : { name: cleanName(patch.name, current.name) }),
        ...(patch.unit === undefined ? {} : { unit: patch.unit }),
      };
      if (patch.unit !== undefined) {
        const problem = modelSizeProblem(
          modelDimensions(next.size, next.unit),
          unitLabel(next.unit),
        );
        if (problem) throw new CustomFileError(problem);
      }
      setModels((list) => list.map((model) => (model.id === id ? next : model)));
      await putModel(next).catch(() => undefined);
      return next;
    },
    [models],
  );

  const removeModel = useCallback(async (id: string) => {
    await deleteModel(id).catch(() => undefined);
    setModels((list) => list.filter((model) => model.id !== id));
    // Let placed copies unmount before their shared GPU resources are released.
    window.setTimeout(() => void disposeTemplate(id), 0);
  }, []);

  return {
    status,
    textures,
    models,
    used,
    addTexture,
    updateTexture,
    removeTexture,
    addModel,
    updateModel,
    removeModel,
  };
}
