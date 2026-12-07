import test from 'node:test';
import assert from 'node:assert/strict';
import { providerForModel } from '../src/background/ai-client.js';

test('providerForModel chọn đúng nhà cung cấp', () => {
  assert.equal(providerForModel('claude-haiku-5-5'), 'anthropic');
  assert.equal(providerForModel('gemini-2.5-flash'), 'gemini');
  assert.equal(providerForModel('gpt-4o-mini'), 'openai');
  assert.equal(providerForModel('model-khong-ton-tai'), 'anthropic');
});
