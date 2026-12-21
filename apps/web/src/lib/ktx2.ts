/**
 * Runs the Basis (KTX2) transcoder in a worker served from our own origin.
 * three.js would assemble that worker as a `blob:`, which inherits the page's
 * Content-Security-Policy; the transcoder needs `eval`, so under our policy no
 * published model would load. The worker file is written by copy-decoders.
 */
import type { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';

interface LoaderInternals {
  init: () => Promise<void>;
  transcoderPending: Promise<void> | null;
  workerConfig: unknown;
  workerPool: { setWorkerCreator: (create: () => Worker) => void };
}

/** `folder` is the Basis decoder folder, ending with a slash. */
export function hostKtx2Worker(loader: KTX2Loader, folder: string): KTX2Loader {
  const internals = loader as unknown as LoaderInternals;
  internals.init = () => {
    internals.transcoderPending ??= fetch(`${folder}basis_transcoder.wasm`).then(
      async (response) => {
        if (!response.ok) throw new Error(`Basis transcoder: HTTP ${response.status}`);
        const binary = await response.arrayBuffer();
        internals.workerPool.setWorkerCreator(() => {
          const worker = new Worker(`${folder}ktx2_worker.js`);
          const transcoderBinary = binary.slice(0);
          worker.postMessage({ type: 'init', config: internals.workerConfig, transcoderBinary }, [
            transcoderBinary,
          ]);
          return worker;
        });
      },
    );
    return internals.transcoderPending;
  };
  return loader.setTranscoderPath(folder);
}
