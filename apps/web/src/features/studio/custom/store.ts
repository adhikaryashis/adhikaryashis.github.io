import type { LengthUnit, ModelFormat } from '../logic/custom';

/**
 * The visitor's own textures and models, kept in this browser's IndexedDB.
 * Nothing here touches the network: files are read from the visitor's disk,
 * stored locally and read back locally.
 */

export interface StoredTexture {
  id: string;
  name: string;
  /** Size one repeat of the image covers on a surface (m). */
  tileSize: number;
  roughness: number;
  width: number;
  height: number;
  bytes: number;
  blob: Blob;
  createdAt: number;
}

export interface StoredModel {
  id: string;
  name: string;
  format: ModelFormat;
  fileName: string;
  bytes: number;
  blob: Blob;
  unit: LengthUnit;
  /** Bounding box in file units, [x, y, z]. */
  size: [number, number, number];
  triangles: number;
  createdAt: number;
}

const DB_NAME = 'studio-custom-files';
const DB_VERSION = 1;
type StoreName = 'textures' | 'models';

let opening: Promise<IDBDatabase> | null = null;

export function isStorageAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function open(): Promise<IDBDatabase> {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('textures'))
          db.createObjectStore('textures', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('models'))
          db.createObjectStore('models', { keyPath: 'id' });
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          opening = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        opening = null;
        reject(request.error ?? new Error('IndexedDB unavailable'));
      };
      request.onblocked = () => {
        opening = null;
        reject(new Error('IndexedDB is blocked by another tab'));
      };
    });
  }
  return opening;
}

function run<T>(
  store: StoreName,
  mode: IDBTransactionMode,
  action: (objects: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(store, mode);
        const request = action(transaction.objectStore(store));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onerror = () => reject(transaction.error ?? request.error);
        transaction.onabort = () => reject(transaction.error ?? new Error('Storage was aborted'));
      }),
  );
}

export const listTextures = () =>
  run<StoredTexture[]>('textures', 'readonly', (objects) => objects.getAll());
export const listModels = () =>
  run<StoredModel[]>('models', 'readonly', (objects) => objects.getAll());
export const getModel = (id: string) =>
  run<StoredModel | undefined>('models', 'readonly', (objects) => objects.get(id));
export const putTexture = (texture: StoredTexture) =>
  run('textures', 'readwrite', (objects) => objects.put(texture)).then(() => undefined);
export const putModel = (model: StoredModel) =>
  run('models', 'readwrite', (objects) => objects.put(model)).then(() => undefined);
export const deleteTexture = (id: string) =>
  run('textures', 'readwrite', (objects) => objects.delete(id)).then(() => undefined);
export const deleteModel = (id: string) =>
  run('models', 'readwrite', (objects) => objects.delete(id)).then(() => undefined);

/** True when a storage error means the browser ran out of space. */
export function isQuotaError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'QuotaExceededError';
}
