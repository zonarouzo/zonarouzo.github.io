// 特集ページの「‹ スピンオフ一覧へ」「‹ その他の小説へ」（data-back-link）。
// 直前に同じ一覧ページを見ていた場合は、ブラウザの「戻る」と同じ動きにして、一覧のグループの選択（?group=）とスクロール位置を保つ。
// それ以外（URL を直接開いた・検索結果から来たなど）は通常のリンクとして一覧ページを開く。
(() => {
  'use strict';
  const a = document.querySelector('[data-back-link]');
  if (!a || !document.referrer || history.length < 2) return;
  let ref;
  try { ref = new URL(document.referrer); } catch { return; }
  const target = new URL(a.href);
  if (ref.origin !== target.origin || ref.pathname !== target.pathname) return;
  a.addEventListener('click', (e) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    history.back();
  });
})();
