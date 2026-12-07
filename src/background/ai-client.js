import { MODELS } from '../shared/constants.js';
import { callClaude } from './claude-client.js';
import { callGemini } from './gemini-client.js';
import { callOpenAI } from './openai-client.js';

export function providerForModel(model) {
  return MODELS[model]?.provider ?? 'anthropic';
}
export function callAI(req) {
  const provider = req.provider ?? providerForModel(req.model);
  if (provider === 'gemini') return callGemini(req);
  if (provider === 'openai') return callOpenAI(req);
  return callClaude(req);
}
