// Giao diện học flashcard dùng chung cho trang Học của extension và website (FR-26).
// Luật học nằm ở sm2.js; file này chỉ hiển thị và gọi `onRate` để nơi gọi lưu kết quả.
// Phím tắt: Space/Enter lật thẻ, 1–4 chấm Quên/Khó/Nhớ/Dễ, Esc thoát.

import { RATINGS, RATING_LABEL, buildSession, cardOf, previewIntervals } from './sm2.js';
import { speak } from './tts.js';

const TYPE_LABEL = { word: 'Từ', phrase: 'Cụm', sentence: 'Câu' };

function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...children.flat().filter((c) => c != null && c !== false));
  return e;
}

/** Câu ngữ cảnh với phần đang học được tô đậm (không dùng innerHTML). */
function highlighted(context = '', text = '') {
  const i = context.toLowerCase().indexOf(text.toLowerCase());
  if (!text || i < 0) return [context];
  return [context.slice(0, i), el('mark', {}, context.slice(i, i + text.length)), context.slice(i + text.length)];
}

/**
 * @param {HTMLElement} container
 * @param {{
 *   notes: object[],
 *   onRate: (note: object, rating: string) => Promise<object>,  trả note đã cập nhật
 *   onExit?: () => void,
 *   newPerDay?: number,
 *   voice?: { voiceName?: string, rate?: number, bcp47?: string },
 *   videoUrl?: (note: object) => string | null,
 * }} opts
 * @returns {() => void} hàm gỡ giao diện
 */
export function mountStudy(container, { notes, onRate, onExit, newPerDay, voice = {}, videoUrl }) {
  const { queue, counts } = buildSession(notes, { newPerDay });
  const stats = { again: 0, hard: 0, good: 0, easy: 0 };
  let index = 0;
  let flipped = false;
  let busy = false;
  const root = el('div', { class: 'fc' });
  container.replaceChildren(root);

  function render() {
    if (index >= queue.length) return renderDone();
    const note = queue[index];
    const card = cardOf(note);
    const preview = previewIntervals(card);
    const left = queue.length - index;
    const say = () => speak(note.text, voice);

    const front = el(
      'div',
      { class: 'fc-front' },
      el(
        'div',
        { class: 'fc-meta' },
        el('span', { class: `fc-tag fc-tag-${note.type}` }, TYPE_LABEL[note.type] ?? note.type),
        card.status === 'new' && el('span', { class: 'fc-tag fc-tag-new' }, 'Mới'),
        el('span', { class: 'fc-muted' }, `Còn ${left} thẻ`),
      ),
      el(
        'div',
        { class: 'fc-text' },
        note.text,
        ' ',
        el('button', { class: 'fc-icon', title: 'Nghe', onclick: say }, '🔊'),
      ),
      note.type !== 'sentence' &&
        note.context &&
        el('p', { class: 'fc-context' }, highlighted(note.context, note.text)),
    );

    const url = videoUrl?.(note);
    // Thẻ câu: nghĩa chính là bản dịch câu; thẻ từ/cụm: nghĩa theo ngữ cảnh.
    const isSentence = note.type === 'sentence';
    const main = isSentence ? note.contextVi || note.meaningContext : note.meaningContext || note.meaningCommon;
    const back = el(
      'div',
      { class: 'fc-back' },
      el('p', { class: 'fc-meaning' }, main || '(chưa có nghĩa)'),
      isSentence && note.contextVi && note.meaningContext && el('p', {}, note.meaningContext),
      !isSentence &&
        note.meaningContext &&
        note.meaningCommon &&
        el('p', { class: 'fc-muted' }, `Nghĩa phổ biến: ${note.meaningCommon}`),
      (note.ipa || note.pronVi) && el('p', {}, [note.ipa, note.pronVi].filter(Boolean).join('  ·  ')),
      !isSentence && note.contextVi && el('p', { class: 'fc-muted' }, `Câu gốc: ${note.contextVi}`),
      isSentence && note.tip && el('p', { class: 'fc-muted' }, note.tip),
      note.examples?.length &&
        el(
          'ul',
          { class: 'fc-ex' },
          note.examples.slice(0, 2).map((e) => el('li', {}, e.en, e.vi ? el('em', {}, ` – ${e.vi}`) : null)),
        ),
      note.userNote && el('p', {}, `Ghi chú: ${note.userNote}`),
      url && el('a', { href: url, target: '_blank', rel: 'noopener', class: 'fc-link' }, '▶ Nghe lại trong video'),
    );

    const actions = flipped
      ? el(
          'div',
          { class: 'fc-rate' },
          RATINGS.map((r, i) =>
            el(
              'button',
              { class: `fc-btn fc-${r}`, onclick: () => rate(r), disabled: busy },
              el('strong', {}, `${RATING_LABEL[r]}`),
              el('small', {}, `${i + 1} · ${preview[r]}`),
            ),
          ),
        )
      : el('div', { class: 'fc-rate' }, el('button', { class: 'fc-btn fc-show', onclick: flip }, 'Hiện nghĩa (Space)'));

    root.replaceChildren(
      el('div', { class: 'fc-progress' }, el('div', { style: `width:${(index / queue.length) * 100}%` })),
      el('div', { class: 'fc-card' }, front, flipped && back),
      actions,
    );
  }

  function renderStart() {
    root.replaceChildren(
      el(
        'div',
        { class: 'fc-card fc-center' },
        el('h2', {}, queue.length ? 'Phiên học hôm nay' : 'Hôm nay đã học xong 🎉'),
        el(
          'p',
          { class: 'fc-muted' },
          `${counts.due} thẻ cần ôn · ${counts.newLeft} thẻ mới · ${counts.inStudy} từ trong danh sách học · ${counts.known} từ đã thuộc`,
        ),
        !counts.inStudy &&
          el('p', {}, 'Danh sách học đang trống. Bấm "Thêm vào danh sách học" trên thẻ giải thích hoặc trong Sổ từ.'),
        queue.length
          ? el('button', { class: 'fc-btn fc-show', onclick: () => render() }, 'Bắt đầu (Space)')
          : onExit && el('button', { class: 'fc-btn', onclick: onExit }, 'Quay lại'),
      ),
    );
  }

  function renderDone() {
    root.replaceChildren(
      el(
        'div',
        { class: 'fc-card fc-center' },
        el('h2', {}, 'Xong phiên học 🎉'),
        el('p', { class: 'fc-muted' }, RATINGS.map((r) => `${RATING_LABEL[r]}: ${stats[r]}`).join(' · ')),
        onExit && el('button', { class: 'fc-btn', onclick: onExit }, 'Quay lại'),
      ),
    );
  }

  function flip() {
    if (index >= queue.length) return;
    flipped = true;
    render();
  }

  async function rate(rating) {
    if (!flipped || busy) return;
    busy = true;
    const note = queue[index];
    try {
      const updated = await onRate(note, rating);
      stats[rating] += 1;
      // "Quên": hạn ôn chỉ sau vài phút nên thẻ quay lại cuối phiên này luôn.
      if (rating === 'again') queue.push(updated ?? note);
      index += 1;
      flipped = false;
    } catch (err) {
      alert(err?.message ?? 'Không lưu được kết quả, thử lại.');
    } finally {
      busy = false;
      render();
    }
  }

  let started = false;
  const onKey = (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'Escape' && onExit) return onExit();
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!started && queue.length) {
        started = true;
        return render();
      }
      if (started && !flipped) flip();
      return;
    }
    const i = ['1', '2', '3', '4'].indexOf(e.key);
    if (started && flipped && i >= 0) rate(RATINGS[i]);
  };
  document.addEventListener('keydown', onKey);
  root.addEventListener('click', () => (started = true), { capture: true });

  renderStart();
  return () => document.removeEventListener('keydown', onKey);
}
