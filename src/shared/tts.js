// Đọc mẫu bằng giọng có sẵn của trình duyệt (FR-11). Dùng được ở content script và trang extension.

export function listVoices(langPrefix = 'en') {
  return speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
}

/**
 * @param {string} text
 * @param {{ voiceName?: string, rate?: number, bcp47?: string }} [opts]
 */
export function speak(text, { voiceName = '', rate = 0.9, bcp47 = 'en-US' } = {}) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = bcp47;
  u.rate = rate;
  const voice = speechSynthesis.getVoices().find((v) => v.name === voiceName);
  if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}
