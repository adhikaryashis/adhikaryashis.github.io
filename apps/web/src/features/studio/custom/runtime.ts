import type { ModelTemplate } from './importers';
import { getModel } from './store';

/**
 * Parsed models, shared by every placed copy. Templates hold the GPU-side
 * geometry, materials and textures; placed copies are clones that share
 * them, so a template is disposed once, when its model is deleted or the
 * Studio closes. No three.js import here: the loaders arrive lazily.
 */

const templates = new Map<string, Promise<ModelTemplate | null>>();

export function rememberTemplate(id: string, template: ModelTemplate): void {
  void disposeTemplate(id);
  templates.set(id, Promise.resolve(template));
}

/** The template for a stored model, parsing it from IndexedDB on first use; null when missing. */
export function loadTemplate(id: string): Promise<ModelTemplate | null> {
  let pending = templates.get(id);
  if (!pending) {
    pending = (async () => {
      const record = await getModel(id);
      if (!record) return null;
      const { parseModel } = await import('./importers');
      return parseModel(await record.blob.arrayBuffer(), record.format);
    })().catch(() => null);
    templates.set(id, pending);
  }
  return pending;
}

export async function disposeTemplate(id: string): Promise<void> {
  const pending = templates.get(id);
  if (!pending) return;
  templates.delete(id);
  (await pending)?.dispose();
}

export function disposeAllTemplates(): void {
  for (const id of [...templates.keys()]) void disposeTemplate(id);
}
