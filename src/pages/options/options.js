// Trang Cài đặt (FR-19 – FR-23).
import { MSG, send } from '../../shared/messages.js';
import { MODELS, USD_TO_VND } from '../../shared/constants.js';
import { AVAILABLE_LANGS, getLanguagePack } from '../../lang/index.js';
import { listVoices, speak } from '../../shared/tts.js';

const $ = (id) => document.getElementById(id);
let settings = null;

function status(el, text, ok = true) {
  $(el).textContent = text;
  $(el).className = ok ? 'ok' : 'err';
}

async function save(patch) {
  const res = await send(MSG.SETTINGS_SET, { patch });
  if (res.ok) render(res.data);
  return res;
}

function fillSelect(sel, items, value) {
  sel.replaceChildren(...items.map(([v, label]) => new Option(label, v, false, v === value)));
}

function renderVoices() {
  const pack = getLanguagePack(settings.lang);
  const voices = listVoices(pack.bcp47.slice(0, 2));
  fillSelect(
    $('voice'),
    [['', 'Mặc định của trình duyệt'], ...voices.map((v) => [v.name, `${v.name} (${v.lang})`])],
    settings.voiceName,
  );
}

function render(s) {
  settings = s;
  $('keyMasked').textContent = s.apiKeyMasks?.[s.provider] || s.apiKeyMasked || 'chưa có';
  fillSelect(
    $('provider'),
    [
      ['anthropic', 'Claude (Anthropic)'],
      ['gemini', 'Gemini (Google)'],
      ['openai', 'OpenAI / ChatGPT'],
    ],
    s.provider,
  );
  fillSelect(
    $('model'),
    Object.entries(MODELS)
      .filter(([, m]) => m.provider === s.provider)
      .map(([id, m]) => [id, m.label]),
    s.model,
  );
  fillSelect(
    $('lang'),
    AVAILABLE_LANGS.map((l) => [l.id, l.name]),
    s.lang,
  );
  $('rate').value = s.rate;
  $('rateVal').textContent = `${s.rate}x`;
  $('newPerDay').value = s.newPerDay ?? 20;
  renderVoices();

  const months = Object.entries(s.usage ?? {}).sort(([a], [b]) => b.localeCompare(a));
  $('usage').replaceChildren(
    ...(months.length
      ? months.map(([m, u]) => {
          const p = document.createElement('div');
          p.textContent = `${m}: ${u.calls} lần gọi · ${u.inputTokens + u.outputTokens} token · ~${Math.round(u.usd * USD_TO_VND).toLocaleString('vi-VN')} đ`;
          return p;
        })
      : [document.createTextNode('Chưa có dữ liệu.')]),
  );
}

// ---------- API key (FR-20) ----------
$('saveKey').addEventListener('click', async () => {
  const apiKey = $('apiKey').value.trim();
  if (!apiKey) return status('keyStatus', 'Chưa nhập key.', false);
  await save({ apiKeys: { [settings.provider]: apiKey } });
  $('apiKey').value = '';
  status('keyStatus', 'Đã lưu. Bấm "Kiểm tra" để thử.');
});
$('testKey').addEventListener('click', async () => {
  status('keyStatus', 'Đang kiểm tra…');
  const res = await send(MSG.API_KEY_TEST, {
    apiKey: $('apiKey').value.trim() || undefined,
    provider: settings.provider,
    model: settings.model,
  });
  status('keyStatus', res.ok ? 'Key dùng được ✓' : res.error.message, res.ok);
});
$('clearKey').addEventListener('click', async () => {
  if (!confirm('Xóa API key khỏi máy này?')) return;
  await save({ apiKeys: { [settings.provider]: '' } });
  status('keyStatus', 'Đã xóa key.');
});

// ---------- AI, giọng đọc (FR-21) ----------
$('provider').addEventListener('change', async (e) => {
  const provider = e.target.value;
  const model = Object.entries(MODELS).find(([, m]) => m.provider === provider)?.[0];
  await save({ provider, ...(model ? { model } : {}) });
  $('apiKey').value = '';
});
$('model').addEventListener('change', (e) =>
  save({ model: e.target.value, provider: MODELS[e.target.value].provider }),
);
$('lang').addEventListener('change', (e) => save({ lang: e.target.value }));
$('voice').addEventListener('change', (e) => save({ voiceName: e.target.value }));
$('rate').addEventListener('change', (e) => save({ rate: Number(e.target.value) }));
$('testVoice').addEventListener('click', () =>
  speak('I am down for that.', {
    voiceName: settings.voiceName,
    rate: settings.rate,
    bcp47: getLanguagePack(settings.lang).bcp47,
  }),
);
speechSynthesis.addEventListener('voiceschanged', () => settings && renderVoices());

// ---------- Flashcard ----------
$('newPerDay').addEventListener('change', (e) => {
  const n = Math.max(0, Math.min(200, Math.round(Number(e.target.value) || 0)));
  save({ newPerDay: n });
});

// ---------- Đồng bộ Supabase ----------
function renderSync(st) {
  $('sbUrl').value = st.url;
  $('sbKey').placeholder = st.hasAnonKey ? '(đã lưu – nhập lại nếu muốn đổi)' : 'eyJ...';
  $('webUrl').value = st.webUrl;
  $('sbLoggedOut').hidden = st.signedIn;
  $('sbLoggedIn').hidden = !st.signedIn;
  $('sbEmailShown').textContent = st.email ?? '';
  for (const id of ['sbWebLink', 'sbSignUpLink']) {
    $(id).hidden = !st.webUrl;
    if (st.webUrl) $(id).href = st.webUrl;
  }
  const parts = [];
  if (st.lastSyncAt) parts.push(`Đồng bộ lần cuối: ${new Date(st.lastSyncAt).toLocaleString('vi-VN')}`);
  if (st.pending) parts.push(`${st.pending} thay đổi chờ đẩy lên`);
  if (st.lastError) parts.push(`Lỗi gần nhất: ${st.lastError}`);
  $('sbStatus').textContent = parts.join(' · ');
}

async function syncCall(type, payload, okText) {
  status('sbConfigStatus', 'Đang xử lý…');
  const res = await send(type, payload);
  if (!res.ok) return status('sbConfigStatus', res.error.message, false);
  status('sbConfigStatus', okText);
  const st = await send(MSG.SYNC_STATUS);
  if (st.ok) renderSync(st.data);
  return res;
}

$('sbSave').addEventListener('click', () => {
  const url = $('sbUrl').value.trim();
  const anonKey = $('sbKey').value.trim();
  const webUrl = $('webUrl').value.trim();
  if (!url) return status('sbConfigStatus', 'Chưa nhập Supabase URL.', false);
  // Không nhập lại anon key thì chỉ lưu địa chỉ website.
  const payload = anonKey ? { url, anonKey, webUrl } : { webUrl };
  syncCall(MSG.SYNC_CONFIGURE, payload, 'Đã lưu cấu hình.');
  $('sbKey').value = '';
});
$('sbSignIn').addEventListener('click', async () => {
  const email = $('sbEmail').value.trim();
  const password = $('sbPassword').value;
  if (!email || !password) return status('sbConfigStatus', 'Nhập email và mật khẩu.', false);
  await syncCall(MSG.SYNC_SIGN_IN, { email, password }, 'Đã đăng nhập và đồng bộ ✓');
  $('sbPassword').value = '';
});
$('sbSyncNow').addEventListener('click', async () => {
  const res = await syncCall(MSG.SYNC_NOW, {}, 'Đồng bộ xong ✓');
  if (res?.ok) status('sbConfigStatus', `Đồng bộ xong ✓ (kéo về ${res.data.pulled}, đẩy lên ${res.data.pushed})`);
});
$('sbSignOut').addEventListener('click', () =>
  syncCall(MSG.SYNC_SIGN_OUT, {}, 'Đã đăng xuất. Dữ liệu vẫn còn trên máy.'),
);

// ---------- Sao lưu (FR-19) ----------
$('export').addEventListener('click', async () => {
  const res = await send(MSG.DATA_EXPORT);
  if (!res.ok) return status('backupStatus', res.error.message, false);
  const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: `vocalearn-backup-${new Date().toISOString().slice(0, 10)}.json`,
  });
  a.click();
  URL.revokeObjectURL(a.href);
  status('backupStatus', 'Đã xuất file.');
});
$('importBtn').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const res = await send(MSG.DATA_IMPORT, { data: JSON.parse(await file.text()) });
    status(
      'backupStatus',
      res.ok ? `Đã nhập: ${res.data.notes} note, ${res.data.lessons} bài.` : res.error.message,
      res.ok,
    );
  } catch {
    status('backupStatus', 'File không đọc được.', false);
  }
  e.target.value = '';
});

const res = await send(MSG.SETTINGS_GET);
if (res.ok) render(res.data);
const syncStatus = await send(MSG.SYNC_STATUS);
if (syncStatus.ok) renderSync(syncStatus.data);
