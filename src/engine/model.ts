import type { EngineModel } from './decide';
import trained from './model.json';
import pasted from './model.paste.json';
import wordsOnly from './model.words.json';

/** Weights produced by `npm run train`. Nothing here is edited by hand. */
export const MODEL = trained as EngineModel;
/** Trained without word vectors, for when the tables are not available. */
export const WORDS_ONLY = wordsOnly as EngineModel;
/** Trained on the same bases with every example removed, which is what a pasted text looks like. */
export const PASTED = pasted as EngineModel;
