import { GEMINI_URL, LOOKUP_MAX_TOKENS } from '../shared/constants.js';
import { VocaError, ERR } from '../shared/errors.js';

export async function callGemini({ apiKey, model, system, user, schema, maxTokens = LOOKUP_MAX_TOKENS, signal }) {
  if (!apiKey) throw new VocaError(ERR.NO_API_KEY);
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: {
      maxOutputTokens: maxTokens,
      temperature: 0.2,
      ...(schema ? { responseMimeType: 'application/json', responseSchema: schema } : {}),
    },
  };
  const res = await fetch(
    `${GEMINI_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
  ).catch(() => {
    throw new VocaError(ERR.NETWORK);
  });
  if (!res.ok) throw new VocaError(httpErrorCode(res.status), `HTTP ${res.status}`);
  const msg = await res.json();
  const text = msg.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!text || msg.candidates?.[0]?.finishReason === 'MAX_TOKENS') throw new VocaError(ERR.BAD_RESPONSE);
  let data = null;
  if (schema) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new VocaError(ERR.BAD_RESPONSE, 'JSON');
    }
  }
  const usage = msg.usageMetadata ?? {};
  return {
    data,
    text,
    usage: { input_tokens: usage.promptTokenCount ?? 0, output_tokens: usage.candidatesTokenCount ?? 0 },
  };
}

export const testGeminiKey = (apiKey, model) =>
  callGemini({ apiKey, model, system: 'Reply with one word.', user: 'Say ok.', maxTokens: 32 });
function httpErrorCode(status) {
  if (status === 400 || status === 401 || status === 403) return ERR.INVALID_API_KEY;
  if (status === 429) return ERR.RATE_LIMITED;
  if (status >= 500) return ERR.OVERLOADED;
  return ERR.BAD_RESPONSE;
}
