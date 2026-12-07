// Tiện ích DOM cho content script.

/** Chờ phần tử xuất hiện (YouTube dựng trang dần dần). */
export function waitFor(selector, { root = document, timeoutMs = 10000 } = {}) {
  const found = root.querySelector(selector);
  if (found) return Promise.resolve(found);
  return new Promise((resolve, reject) => {
    const obs = new MutationObserver(() => {
      const el = root.querySelector(selector);
      if (el) {
        obs.disconnect();
        clearTimeout(timer);
        resolve(el);
      }
    });
    const timer = setTimeout(() => {
      obs.disconnect();
      reject(new Error(`Hết thời gian chờ ${selector}`));
    }, timeoutMs);
    obs.observe(root === document ? document.documentElement : root, { childList: true, subtree: true });
  });
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Tạo phần tử nhanh: h('div', { class: 'x', onclick }, 'text', child) */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c);
  return el;
}
