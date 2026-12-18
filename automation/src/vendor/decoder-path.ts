/** Folder name for self-hosted decoders, versioned by the three.js release (e.g. `three-0.187.0`). */
export function decoderFolderName(threeVersion: string): string {
  if (!/^\d+\.\d+\.\d+$/.test(threeVersion)) {
    throw new Error(`Unexpected three.js version "${threeVersion}"`);
  }
  return `three-${threeVersion}`;
}
