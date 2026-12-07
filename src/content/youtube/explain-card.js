// Thẻ giải thích (F-04, F-05, FR-08, FR-10, FR-11; PRD – Thẻ giải thích).
// Thứ tự: nghĩa theo ngữ cảnh -> cách đọc -> ví dụ -> dạng từ.

import { h } from '../dom.js';
import { speak } from '../../shared/tts.js';

const TYPE_LABEL = { word: 'Từ', phrase: 'Cụm', sentence: 'Câu' };

/**
 * @param {{ container: HTMLElement, getVoice: () => { voiceName: string, rate: number, bcp47: string } }} opts
 */
export function createExplainCard({ container, getVoice }) {
  const card = h('div', { class: 'card', hidden: true, role: 'dialog', 'aria-label': 'Giải thích' });
  container.append(card);

  let handlers = { onSave: () => {}, onClose: () => {} };
  let current = null;

  const close = () => {
    if (card.hidden) return;
    card.hidden = true;
    handlers.onClose();
  };

  // Phím tắt: S lưu, Esc đóng (PRD – Phím tắt). Bắt ở document vì focus thường nằm trên video.
  const onKey = (e) => {
    if (card.hidden || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === 'Escape') close();
    else if (e.key === ' ' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
      e.preventDefault();
      const video = document.querySelector('video');
      if (video) video.paused ? video.play() : video.pause();
    } else if (e.key.toLowerCase() === 's' && current?.result) {
      e.preventDefault();
      e.stopPropagation();
      handlers.onSave(current, { study: true });
    }
  };
  document.addEventListener('keydown', onKey, true);

  function place(anchor) {
    const box = container.getBoundingClientRect();
    card.style.top = `${Math.max(0, anchor.bottom - box.top + 6)}px`;
  }

  function header(req) {
    return h(
      'div',
      { class: 'card-head' },
      h('span', { class: `tag tag-${req.type}` }, TYPE_LABEL[req.type]),
      h('strong', { class: 'card-text' }, req.text),
      h('button', { class: 'icon', title: 'Đóng (Esc)', onclick: close }, '×'),
    );
  }

  return {
    setHandlers(next) {
      handlers = { ...handlers, ...next };
    },

    showLoading(req, anchor) {
      current = { req };
      card.replaceChildren(header(req), h('div', { class: 'skeleton' }, h('div'), h('div'), h('div')));
      card.hidden = false;
      place(anchor);
    },

    /** @param {{ result: any, source: 'ai'|'free', warning?: { message: string } }} res */
    showResult(req, res) {
      current = { req, ...res };
      const r = res.result;
      const voice = getVoice();
      card.replaceChildren(
        header(req),
        res.source === 'free'
          ? h('p', { class: 'warn' }, res.warning?.message ?? 'Chưa có nghĩa theo ngữ cảnh.')
          : null,
        r.meaningContext ? h('p', { class: 'meaning' }, r.meaningContext) : null,
        h('p', { class: 'muted' }, [r.kind, r.meaningCommon].filter(Boolean).join(' · ')),
        h(
          'div',
          { class: 'pron' },
          r.ipa ? h('span', {}, r.ipa) : null,
          r.pronVi ? h('span', { class: 'pron-vi' }, r.pronVi) : null,
          h('button', { class: 'icon', title: 'Nghe', onclick: () => speak(req.text, voice) }, '🔊'),
        ),
        r.contextVi ? h('p', { class: 'ctx' }, `Câu gốc: ${r.contextVi}`) : null,
        r.examples?.length
          ? h(
              'ul',
              { class: 'ex' },
              r.examples.map((e) => h('li', {}, e.en, e.vi ? h('em', {}, ` – ${e.vi}`) : null)),
            )
          : null,
        r.forms?.length
          ? h('p', { class: 'forms' }, r.forms.map((f) => `${f.word} (${f.pos}): ${f.vi}`).join(' · '))
          : null,
        r.tip ? h('p', { class: 'tip' }, r.tip) : null,
        h(
          'div',
          { class: 'actions' },
          h(
            'button',
            {
              class: 'primary save-study',
              title: 'Lưu vào Sổ từ và đưa vào flashcard để ôn',
              onclick: () => handlers.onSave(current, { study: true }),
            },
            '＋ Thêm vào danh sách học (S)',
          ),
          h(
            'button',
            {
              class: 'save-only',
              title: 'Chỉ lưu vào Sổ từ, không ôn',
              onclick: () => handlers.onSave(current, { study: false }),
            },
            'Chỉ lưu',
          ),
          h('button', { onclick: close }, 'Xem tiếp'),
        ),
      );
    },

    showError(req, error) {
      current = { req };
      card.replaceChildren(header(req), h('p', { class: 'warn' }, error?.message ?? 'Có lỗi.'));
    },

    /** @param {{ study: boolean }} saved */
    markSaved({ study }) {
      const studyBtn = card.querySelector('.save-study');
      const onlyBtn = card.querySelector('.save-only');
      if (study) {
        if (studyBtn) studyBtn.textContent = '✓ Đã thêm vào danh sách học';
        studyBtn?.setAttribute('disabled', '');
        onlyBtn?.remove();
      } else if (onlyBtn) {
        onlyBtn.textContent = '✓ Đã lưu vào Sổ từ';
        onlyBtn.setAttribute('disabled', '');
      }
    },

    close,
    destroy() {
      document.removeEventListener('keydown', onKey, true);
      card.remove();
    },
  };
}
