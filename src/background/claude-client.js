// Gọi Claude Messages API bằng fetch từ service worker (FR-09, FR-20).
// Không dùng @anthropic-ai/sdk vì SRS yêu cầu không có bước build (Load unpacked),
// mà Chrome MV3 không cho tải code từ CDN. Khi nào thêm bước build thì chuyển sang SDK.

import { ANTHROPIC_URL, ANTHROPIC_VERSION, LOOKUP_EFFORT, LOOKUP_MAX_TOKENS } from '../shared/constants.js';
import { VocaError, ERR } from '../shared/errors.js';

/**
 * @param {{
 *   apiKey: string, model: string, system: string, user: string,
 *   schema?: object, maxTokens?: number, effort?: string, signal?: AbortSignal
 * }} req
 * @returns {Promise<{ data: any, text: string, usage: { input_tokens: number, output_tokens: number } }>}
 */
export async function callClaude({
  apiKey,
  model,
  system,
  user,
  schema,
  maxTokens = LOOKUP_MAX_TOKENS,
  effort = LOOKUP_EFFORT,
  signal,
}) {
  if (!apiKey) throw new VocaError(ERR.NO_API_KEY);

  const body = {
    model,
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content: user }],
    output_config: { effort, ...(schema ? { format: { type: 'json_schema', schema } } : {}) },
  };

  let res;
  try {
    res = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey, // chỉ gửi tới api.anthropic.com (NFR-04)
        'anthropic-version': ANTHROPIC_VERSION,
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new VocaError(ERR.NETWORK);
  }

  if (!res.ok) throw new VocaError(httpErrorCode(res.status), `HTTP ${res.status}`);

  const msg = await res.json();
  if (msg.stop_reason === 'refusal') throw new VocaError(ERR.REFUSED);
  if (msg.stop_reason === 'max_tokens') throw new VocaError(ERR.BAD_RESPONSE, 'max_tokens');

  // Model có thể trả khối `thinking` trước; chỉ lấy khối `text`.
  const text = (msg.content ?? [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('');
  let data = null;
  if (schema) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new VocaError(ERR.BAD_RESPONSE, 'JSON');
    }
  }
  return { data, text, usage: msg.usage ?? { input_tokens: 0, output_tokens: 0 } };
}

function httpErrorCode(status) {
  if (status === 401 || status === 403) return ERR.INVALID_API_KEY;
  if (status === 429) return ERR.RATE_LIMITED;
  if (status === 529 || status >= 500) return ERR.OVERLOADED;
  return ERR.BAD_RESPONSE;
}

/** Nút "Kiểm tra" trong Cài đặt (FR-20): một lần gọi rất nhỏ. */
export async function testApiKey(apiKey, model) {
  await callClaude({ apiKey, model, system: 'Trả lời đúng một từ.', user: 'Nói "ok".', maxTokens: 512 });
  return { ok: true };
}
