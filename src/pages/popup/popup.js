import { MSG, send } from '../../shared/messages.js';
import { USD_TO_VND } from '../../shared/constants.js';
import { buildSession } from '../../shared/sm2.js';

const $ = (id) => document.getElementById(id);

const res = await send(MSG.SETTINGS_GET);
if (res.ok) {
  $('enabled').checked = res.data.transcriptEnabled;
  const d = new Date();
  const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; // cùng cách tính với usage.js
  const u = res.data.usage?.[month];
  $('usage').textContent = res.data.hasApiKey
    ? `Tháng này: ${u?.calls ?? 0} lần gọi AI · ~${Math.round((u?.usd ?? 0) * USD_TO_VND).toLocaleString('vi-VN')} đ`
    : 'Chưa có API key – đang dùng từ điển miễn phí.';
}

// FR-23 – có hiệu lực khi tải lại trang YouTube
$('enabled').addEventListener('change', async (e) => {
  const enabled = e.target.checked;
  await send(MSG.SETTINGS_SET, { patch: { transcriptEnabled: enabled } });
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: MSG.TRANSCRIPT_TOGGLE, payload: { enabled } }).catch(() => {});
});
// Số thẻ cần học hôm nay + trạng thái đồng bộ
const [notesRes, syncRes] = await Promise.all([send(MSG.NOTES_LIST), send(MSG.SYNC_STATUS)]);
if (notesRes.ok) {
  const { queue } = buildSession(notesRes.data, { newPerDay: res.ok ? res.data.newPerDay : undefined });
  $('review').textContent = queue.length ? `Học flashcard (${queue.length} thẻ)` : 'Học flashcard';
}
if (syncRes.ok) {
  const s = syncRes.data;
  $('syncStatus').textContent = s.signedIn
    ? `☁ ${s.email ?? 'Đã đăng nhập'}${s.lastSyncAt ? ` · đồng bộ lúc ${new Date(s.lastSyncAt).toLocaleTimeString('vi-VN')}` : ''}`
    : 'Chưa bật đồng bộ đám mây (xem Cài đặt).';
}

$('review').addEventListener('click', () =>
  chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/review/index.html') }),
);
$('notebook').addEventListener('click', () =>
  chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/notebook/index.html') }),
);
$('options').addEventListener('click', () => chrome.runtime.openOptionsPage());
