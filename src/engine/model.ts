import type { EngineModel } from './decide';
import trained from './model.json';

/** Weights produced by `npm run train`. Nothing here is edited by hand. */
export const MODEL = trained as EngineModel;
