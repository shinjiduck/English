// Luồng tra nghĩa (UC-02 bước 3): cache -> Claude -> từ điển miễn phí.
// FR-09 (AI + thử lại 1 lần), FR-10 (fallback), FR-12 (cache).

import { CACHE_MAX_ENTRIES } from '../shared/constants.js';
import { cacheKey } from '../shared/hash.js';
import { lruGet, lruPut } from '../shared/lru.js';
import { ERR, VocaError, toPublicError } from '../shared/errors.js';
import { getLanguagePack } from '../lang/index.js';
import { callAI, providerForModel } from './ai-client.js';
import { getSettings, readCache, writeCache } from './store.js';
import { recordUsage } from './usage.js';

/**
 * @param {{ lang: string, type: 'word'|'phrase'|'sentence', text: string, context: string }} req
 * @returns {Promise<{ result: object, source: 'ai'|'free', cached: boolean, ms: number, warning?: object }>}
 */
export async function explain(req) {
  const t0 = Date.now();
  const pack = getLanguagePack(req.lang);
  const key = await cacheKey(req);

  // 1. Cache (NFR-02: dưới 0,3 giây khi trúng)
  const cache = await readCache();
  const hit = lruGet(cache, key);
  if (hit.value) {
    await writeCache(hit.map);
    return { result: hit.value, source: 'ai', cached: true, ms: Date.now() - t0 };
  }

  // 2. Claude
  const settings = await getSettings();
  try {
    const result = await explainWithAI(pack, req, settings);
    await writeCache(lruPut(await readCache(), key, result, CACHE_MAX_ENTRIES));
    return { result, source: 'ai', cached: false, ms: Date.now() - t0 };
  } catch (err) {
    // 3. Từ điển miễn phí (FR-10). Không cache để lần sau còn thử lại AI.
    const result = await pack.fallbackLookup(req);
    return { result, source: 'free', cached: false, ms: Date.now() - t0, warning: toPublicError(err) };
  }
}

async function explainWithAI(pack, req, settings) {
  const apiKey = settings.apiKeys?.[providerForModel(settings.model)] || settings.apiKey;
  if (!apiKey) throw new VocaError(ERR.NO_API_KEY);
  const call = () =>
    callAI({
      provider: providerForModel(settings.model),
      apiKey,
      model: settings.model,
      system: pack.systemPrompt,
      user: pack.buildUserMessage(req),
      schema: pack.schema,
    });
  let res;
  try {
    res = await call();
  } catch (err) {
    if (err instanceof VocaError && err.code === ERR.BAD_RESPONSE)
      res = await call(); // thử lại 1 lần
    else throw err;
  }
  await recordUsage(settings.model, res.usage);
  return res.data;
}
