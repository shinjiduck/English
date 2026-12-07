import { OPENAI_URL, LOOKUP_MAX_TOKENS } from '../shared/constants.js';
import { VocaError, ERR } from '../shared/errors.js';

export async function callOpenAI({ apiKey, model, system, user, schema, maxTokens = LOOKUP_MAX_TOKENS, signal }) {
  if (!apiKey) throw new VocaError(ERR.NO_API_KEY);
  const body = {
    model,
    max_tokens: maxTokens,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  };
  if (schema)
    body.response_format = { type: 'json_schema', json_schema: { name: 'vocalearn_note', strict: true, schema } };
  const res = await fetch(OPENAI_URL, {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new VocaError(ERR.NETWORK);
  });
  if (!res.ok) throw new VocaError(httpErrorCode(res.status), `HTTP ${res.status}`);
  const msg = await res.json();
  const text = msg.choices?.[0]?.message?.content ?? '';
  if (!text || msg.choices?.[0]?.finish_reason === 'length') throw new VocaError(ERR.BAD_RESPONSE);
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

export const testOpenAIKey = (apiKey, model) =>
  callOpenAI({ apiKey, model, system: 'Reply with one word.', user: 'Say ok.', maxTokens: 32 });
function httpErrorCode(status) {
  if (status === 401 || status === 403) return ERR.INVALID_API_KEY;
  if (status === 429) return ERR.RATE_LIMITED;
  if (status >= 500) return ERR.OVERLOADED;
  return ERR.BAD_RESPONSE;
}
