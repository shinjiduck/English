// Điểm vào service worker: nhận message, gọi đúng hàm, trả `{ ok, data | error }`.
// Không giữ trạng thái trong biến toàn cục (service worker MV3 có thể bị tắt khi rảnh).

import { MSG } from '../shared/messages.js';
import { ERR, VocaError, toPublicError } from '../shared/errors.js';
import * as store from './store.js';
import { explain } from './explain.js';
import { testApiKey } from './claude-client.js';
import { testGeminiKey } from './gemini-client.js';
import { testOpenAIKey } from './openai-client.js';
import { providerForModel } from './ai-client.js';
import * as sync from './sync.js';

// Chặn content script đọc thẳng chrome.storage.local, nơi có API key và token đồng bộ (NFR-04).
chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});

// ---------- Tự đồng bộ ----------
// Sau mỗi thay đổi: hẹn đồng bộ sau 30 giây (gộp nhiều lần sửa liên tiếp). Ngoài ra đồng bộ định kỳ 15 phút.
const ALARM_SOON = 'vl-sync-soon';
const ALARM_PERIODIC = 'vl-sync-periodic';
store.setChangeListener(() => chrome.alarms.create(ALARM_SOON, { delayInMinutes: 0.5 }));
const ensurePeriodic = () => chrome.alarms.create(ALARM_PERIODIC, { periodInMinutes: 15 });
chrome.runtime.onInstalled.addListener(ensurePeriodic);
chrome.runtime.onStartup.addListener(() => {
  ensurePeriodic();
  chrome.alarms.create(ALARM_SOON, { delayInMinutes: 0.5 });
});
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== ALARM_SOON && alarm.name !== ALARM_PERIODIC) return;
  const status = await sync.publicStatus();
  if (status.signedIn) await sync.syncNow().catch((err) => console.warn('[VocaLearn] sync', err?.code));
});

const handlers = {
  [MSG.EXPLAIN]: (p) => explain(p),

  [MSG.NOTE_SAVE]: ({ note, lesson }) => store.saveNote(note, lesson),
  [MSG.NOTE_UPDATE]: ({ id, patch }) => store.updateNote(id, patch),
  [MSG.NOTE_DELETE]: ({ id }) => store.deleteNote(id),
  [MSG.NOTE_REEXPLAIN]: async ({ id }) => {
    // FR-17: giải thích lại note `source = free` khi AI dùng được trở lại
    const note = await store.getNote(id);
    const res = await explain({ lang: note.lang ?? 'en', type: note.type, text: note.text, context: note.context });
    if (res.source !== 'ai') throw new VocaError(res.warning?.code ?? ERR.UNKNOWN);
    return store.updateNote(id, { ...res.result, source: 'ai' });
  },
  [MSG.NOTE_SET_STUDY]: ({ ids, study }) => store.setStudy(ids, Boolean(study)),
  [MSG.NOTE_REVIEW]: ({ id, rating }) => store.reviewNote(id, rating),
  [MSG.NOTES_BY_VIDEO]: ({ videoId }) => store.notesByVideo(videoId),
  [MSG.NOTES_LIST]: () => store.listNotes(),
  [MSG.LESSONS_LIST]: () => store.listLessons(),
  [MSG.DATA_EXPORT]: () => store.exportAll(),
  [MSG.DATA_IMPORT]: ({ data }) => store.importAll(data),

  [MSG.SETTINGS_GET]: async () => store.toPublicSettings(await store.getSettings()),
  [MSG.SETTINGS_SET]: async ({ patch }) => store.toPublicSettings(await store.updateSettings(patch)),
  [MSG.API_KEY_TEST]: async ({ apiKey, provider, model }) => {
    const s = await store.getSettings();
    const selectedProvider = provider || providerForModel(model || s.model);
    const selectedModel = model || s.model;
    const key = apiKey || s.apiKeys?.[selectedProvider] || s.apiKey;
    if (selectedProvider === 'gemini') return testGeminiKey(key, selectedModel);
    if (selectedProvider === 'openai') return testOpenAIKey(key, selectedModel);
    return testApiKey(key, selectedModel);
  },

  [MSG.SYNC_STATUS]: () => sync.publicStatus(),
  [MSG.SYNC_CONFIGURE]: async ({ url, anonKey, webUrl }) => {
    if (webUrl !== undefined) await store.setSyncState({ webUrl: webUrl.trim() });
    return url !== undefined ? sync.configure({ url, anonKey }) : sync.publicStatus();
  },
  [MSG.SYNC_SIGN_IN]: ({ email, password }) => sync.signIn({ email, password }),
  [MSG.SYNC_SIGN_OUT]: () => sync.signOut(),
  [MSG.SYNC_NOW]: () => sync.syncNow(),
};

/** Chỉ cho content script gọi các message cần cho trang YouTube. */
const CONTENT_ALLOWED = new Set([MSG.EXPLAIN, MSG.NOTE_SAVE, MSG.NOTES_BY_VIDEO, MSG.SETTINGS_GET]);

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handler = handlers[msg?.type];
  const fromContentScript = Boolean(sender.tab) && !sender.url?.startsWith(chrome.runtime.getURL(''));
  if (!handler || (fromContentScript && !CONTENT_ALLOWED.has(msg.type))) {
    sendResponse({ ok: false, error: { code: 'UNKNOWN', message: 'Yêu cầu không hợp lệ.' } });
    return false;
  }
  Promise.resolve()
    .then(() => handler(msg.payload ?? {}))
    .then((data) => sendResponse({ ok: true, data }))
    .catch((err) => {
      console.warn('[VocaLearn]', msg.type, err?.code ?? err?.message); // không log payload (có thể chứa key)
      sendResponse({ ok: false, error: toPublicError(err) });
    });
  return true; // trả lời bất đồng bộ
});

chrome.commands.onCommand.addListener((cmd) => {
  if (cmd === 'open-notebook') chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/notebook/index.html') });
  if (cmd === 'open-review') chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/review/index.html') });
});
