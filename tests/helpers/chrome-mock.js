// Giả lập chrome.storage.local trong bộ nhớ để test code của service worker bằng Node.
// Import file này TRƯỚC khi import module dùng chrome.*.

const data = new Map();

globalThis.chrome = {
  storage: {
    local: {
      async get(key) {
        const keys = key == null ? [...data.keys()] : Array.isArray(key) ? key : [key];
        return Object.fromEntries(keys.filter((k) => data.has(k)).map((k) => [k, structuredClone(data.get(k))]));
      },
      async set(obj) {
        for (const [k, v] of Object.entries(obj)) data.set(k, structuredClone(v));
      },
      async clear() {
        data.clear();
      },
    },
  },
};

export function resetStorage() {
  data.clear();
}
