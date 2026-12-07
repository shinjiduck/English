// Đếm số lần gọi AI và chi phí ước tính theo tháng (FR-22, NFR-12, BO-06).
import { MODELS } from '../shared/constants.js';
import { getSettings, updateSettings } from './store.js';

export function monthKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function costUsd(model, usage) {
  const price = MODELS[model] ?? Object.values(MODELS)[0];
  return (usage.input_tokens * price.inUsd + usage.output_tokens * price.outUsd) / 1_000_000;
}

export async function recordUsage(model, usage) {
  const s = await getSettings();
  const key = monthKey();
  const cur = s.usage[key] ?? { calls: 0, inputTokens: 0, outputTokens: 0, usd: 0 };
  const next = {
    calls: cur.calls + 1,
    inputTokens: cur.inputTokens + (usage.input_tokens ?? 0),
    outputTokens: cur.outputTokens + (usage.output_tokens ?? 0),
    usd: cur.usd + costUsd(model, usage),
  };
  await updateSettings({ usage: { ...s.usage, [key]: next } });
}
