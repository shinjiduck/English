// Khung lời thoại bên phải video (F-02, FR-04, FR-05, FR-06, FR-14).
// Dựng trong Shadow DOM để không đụng CSS của YouTube.

import { h } from '../dom.js';
import { formatTime } from '../../shared/cues.js';
import { AUTOSCROLL_PAUSE_MS, PHRASE_MAX_WORDS, PHRASE_MIN_WORDS } from '../../shared/constants.js';

/**
 * @typedef {{ type: 'word'|'phrase'|'sentence', text: string, cueIndex: number, anchor: DOMRect }} Pick
 * @param {{
 *   mountBefore: Element,
 *   pack: import('../../lang/types.js').LanguagePack,
 *   onSeek: (sec: number) => void,
 *   onPick: (pick: Pick) => void,
 * }} opts
 */
export function createPanel({ mountBefore, pack, onSeek, onPick }) {
  const host = h('div', { id: 'vocalearn-host' });
  mountBefore.prepend(host);
  const root = host.attachShadow({ mode: 'open' });
  root.append(h('link', { rel: 'stylesheet', href: chrome.runtime.getURL('src/content/youtube/panel.css') }));

  const status = h('div', { class: 'status' });
  const list = h('div', { class: 'list', role: 'list' });
  const body = h('div', { class: 'body' }, status, list);
  const toggle = h('button', { class: 'collapse', title: 'Thu gọn / mở rộng' }, '–');
  const panel = h('section', { class: 'panel' }, h('header', {}, h('strong', {}, 'VocaLearn'), toggle), body);
  root.append(panel);

  /** @type {import('../../shared/cues.js').Cue[]} */
  let cues = [];
  let active = -1;
  let userScrolledAt = 0;
  let saved = [];

  toggle.addEventListener('click', () => panel.classList.toggle('collapsed'));
  ['wheel', 'touchmove', 'keydown'].forEach((ev) =>
    list.addEventListener(ev, () => (userScrolledAt = Date.now()), { passive: true }),
  );

  // Bấm thời gian -> tua; bấm nút "Thêm câu" hoặc từ -> mở thẻ giải thích.
  list.addEventListener('click', (e) => {
    const el = /** @type {HTMLElement} */ (e.target);
    const row = el.closest('.cue');
    if (!row) return;
    const i = Number(row.dataset.i);
    if (el.closest('.time')) return onSeek(cues[i].start);
    if (el.closest('.sent'))
      return onPick({ type: 'sentence', text: cues[i].text, cueIndex: i, anchor: row.getBoundingClientRect() });
    const word = el.closest('.w');
    if (word && !hasSelection())
      onPick({ type: 'word', text: word.textContent, cueIndex: i, anchor: word.getBoundingClientRect() });
  });

  // Bôi đen 2–8 từ trong một cue hoặc hai cue liền nhau -> note cụm (FR-06)
  list.addEventListener('mouseup', () => {
    const sel = getSelection();
    if (!sel || sel.isCollapsed) return;
    const text = sel.toString().replace(/\s+/g, ' ').trim();
    const n = pack.countWords(text);
    const rows = [sel.anchorNode, sel.focusNode].map((nd) => Number(nd?.parentElement?.closest('.cue')?.dataset.i));
    if (rows.some(Number.isNaN) || Math.abs(rows[0] - rows[1]) > 1) return;
    if (n < PHRASE_MIN_WORDS || n > PHRASE_MAX_WORDS) return;
    const anchor = sel.getRangeAt(0).getBoundingClientRect();
    sel.removeAllRanges();
    onPick({ type: 'phrase', text, cueIndex: Math.min(...rows), anchor });
  });

  function getSelection() {
    // Chrome hỗ trợ getSelection trên ShadowRoot.
    return /** @type {any} */ (root).getSelection?.() ?? document.getSelection();
  }
  function hasSelection() {
    const s = getSelection();
    return Boolean(s && !s.isCollapsed);
  }

  function isSavedWord(word) {
    const value = word.toLowerCase();
    return saved.some(
      (n) => n.type === 'word' && [n.text, n.lemma].filter(Boolean).some((t) => t.toLowerCase() === value),
    );
  }

  function isSavedCue(cue) {
    const value = cue.text.toLowerCase();
    return (
      saved.some((n) => n.type === 'sentence' && n.text.toLowerCase() === value) ||
      saved.some((n) => n.type === 'phrase' && value.includes(n.text.toLowerCase()))
    );
  }

  function renderCue(cue, i) {
    const tokens = pack.tokenize(cue.text);
    const parts = [];
    let pos = 0;
    for (const t of tokens) {
      if (t.start > pos) parts.push(cue.text.slice(pos, t.start));
      parts.push(h('span', { class: `w${isSavedWord(t.word) ? ' saved' : ''}` }, t.word));
      pos = t.end;
    }
    parts.push(cue.text.slice(pos));
    return h(
      'div',
      { class: 'cue', role: 'listitem', dataset: { i: String(i) } },
      h('button', { class: `sent${isSavedCue(cue) ? ' saved' : ''}`, title: 'Thêm câu này vào Sổ từ' }, 'Thêm'),
      h('span', { class: 'time' }, formatTime(cue.start)),
      h('span', { class: 'text' }, parts),
    );
  }

  return {
    setStatus(msg) {
      status.textContent = msg ?? '';
      status.hidden = !msg;
    },
    setCues(next) {
      cues = next;
      active = -1;
      list.replaceChildren(...cues.map(renderCue));
    },
    appendCue(cue) {
      cues.push(cue);
      list.append(renderCue(cue, cues.length - 1));
    },
    getCues: () => cues,
    /** Tô sáng cue đang nói và tự cuộn, trừ khi người dùng vừa cuộn tay (FR-04). */
    setActive(i) {
      if (i === active) return;
      list.children[active]?.classList.remove('active');
      active = i;
      const row = list.children[i];
      if (!row) return;
      row.classList.add('active');
      if (Date.now() - userScrolledAt > AUTOSCROLL_PAUSE_MS) {
        list.scrollTo({ top: /** @type {HTMLElement} */ (row).offsetTop - list.clientHeight / 3, behavior: 'smooth' });
      }
    },
    /** Gạch chân và đánh dấu mọi loại note đã lưu (FR-14). */
    setSaved(notes) {
      saved = notes;
      list.replaceChildren(...cues.map(renderCue));
      if (active >= 0) list.children[active]?.classList.add('active');
    },
    root,
    panelEl: panel,
    destroy() {
      host.remove();
    },
  };
}
