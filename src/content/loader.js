// Content script khai báo trong manifest phải là script thường (không phải ES module).
// File này chỉ nạp module thật để phần còn lại viết bằng import/export, không cần bước build.
(async () => {
  try {
    const mod = await import(chrome.runtime.getURL('src/content/youtube/main.js'));
    mod.start();
  } catch (err) {
    console.warn('[VocaLearn] Không khởi động được:', err);
  }
})();
