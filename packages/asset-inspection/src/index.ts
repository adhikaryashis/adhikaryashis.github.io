export {
  inspectDocument,
  primitiveTriangles,
  type Inspection,
  type LodLevelStat,
} from './inspect.ts';
export {
  compressionFromMimeType,
  estimateGpuBytes,
  isPowerOfTwo,
  readImageSize,
  type ImageSize,
  type TextureCompression,
} from './image-size.ts';
export { THREE_GLTF_SUPPORTED_EXTENSIONS, unsupportedExtensions } from './extensions.ts';
export {
  budgetStatus,
  checkBudgets,
  complexityScore,
  maxTextureDimension,
  WARN_FRACTION,
} from './budgets.ts';
export { recommend, type Recommendation } from './recommend.ts';
export {
  buildQualityReport,
  renderReportJson,
  renderReportMarkdown,
  validationStatus,
  type BuildQualityReportInput,
} from './report.ts';
