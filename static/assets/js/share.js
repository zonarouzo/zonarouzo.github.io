// 汎用シェア（共通）。data-share-text を持つボタンで動作する。
// 1. Web Share API（navigator.share）があれば、端末の標準共有メニューに共有テキスト全体を text として渡す
//    （URLを1つだけ url に渡すと他のURLが共有されないため、url・title は使わない）
// 2. 非対応、または共有に失敗した場合は、共有テキストを表示するダイアログ（コピー用）を開く
//    ユーザーが共有メニューをキャンセルした場合（AbortError）は何もしない
(() => {
  'use strict';
  let sharing = false; // 連打による多重起動の防止
  let dialog, textEl, statusEl, copyBtn, opener, statusTimer;

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-share-text]');
    if (!btn) return;
    e.preventDefault();
    if (sharing) return;
    const text = btn.getAttribute('data-share-text');
    const data = { text };
    // ボタン操作から直接呼び出す（前に非同期処理を挟まない）
    if (typeof navigator.share === 'function' && (typeof navigator.canShare !== 'function' || navigator.canShare(data))) {
      sharing = true;
      let p;
      try { p = navigator.share(data); } catch (err) { sharing = false; openDialog(text, btn); return; }
      Promise.resolve(p)
        .catch((err) => { if (!err || err.name !== 'AbortError') openDialog(text, btn); })
        .finally(() => { sharing = false; });
    } else {
      openDialog(text, btn);
    }
  });

  function build() {
    dialog = document.createElement('dialog');
    dialog.className = 'share-dialog';
    dialog.setAttribute('aria-labelledby', 'share-dialog-title');
    dialog.innerHTML =
      '<div class="share-dialog__header">' +
        '<h2 class="share-dialog__title" id="share-dialog-title">作品をシェア</h2>' +
        '<button type="button" class="share-dialog__close" data-close aria-label="閉じる"><span aria-hidden="true">×</span></button>' +
      '</div>' +
      '<div class="share-dialog__text" tabindex="0" aria-label="共有テキスト"></div>' +
      '<p class="share-dialog__status" role="status" aria-live="polite"></p>' +
      '<div class="share-dialog__actions">' +
        '<button type="button" class="share-dialog__copy">テキストをコピー</button>' +
        '<button type="button" class="share-dialog__cancel" data-close>閉じる</button>' +
      '</div>';
    document.body.appendChild(dialog);
    textEl = dialog.querySelector('.share-dialog__text');
    statusEl = dialog.querySelector('.share-dialog__status');
    copyBtn = dialog.querySelector('.share-dialog__copy');
    dialog.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]') || e.target === dialog) dialog.close(); // 背景クリックでも閉じる
    });
    dialog.addEventListener('close', () => {
      // 作品検索の画面が開いたままなら背景のスクロール停止は続ける
      if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('is-dialog-open');
      clearTimeout(statusTimer);
      if (opener && document.contains(opener)) opener.focus(); // 元のシェアボタンへフォーカスを戻す
    });
    copyBtn.addEventListener('click', copy);
  }

  function openDialog(text, btn) {
    if (!dialog) build();
    if (dialog.open) return;
    opener = btn;
    textEl.textContent = text;
    setStatus('', '');
    document.documentElement.classList.add('is-dialog-open'); // 背景のスクロールを止める
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    textEl.scrollTop = 0;
    copyBtn.focus();
  }

  function setStatus(msg, type) {
    clearTimeout(statusTimer);
    statusEl.textContent = msg;
    statusEl.className = 'share-dialog__status' + (type ? ' is-' + type : '');
    if (type === 'success') statusTimer = setTimeout(() => setStatus('', ''), 2500);
  }

  function selectText() {
    const range = document.createRange();
    range.selectNodeContents(textEl);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function copy() {
    const text = textEl.textContent;
    const fallback = () => {
      // Clipboard API が使えない・失敗した場合：選択してコピーを試み、できなければ手動コピーを案内
      selectText();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      if (ok) setStatus('コピーしました！', 'success');
      else setStatus('コピーできませんでした。テキストを選択してコピーしてください。', 'error');
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(() => setStatus('コピーしました！', 'success'), fallback);
    } else {
      fallback();
    }
  }
})();
