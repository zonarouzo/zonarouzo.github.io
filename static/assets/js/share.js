// 作品のシェア（共通）。data-share-text を持つボタンを押すと、シェアのウィンドウ（モーダル）を開く。
// - 端末の共有メニュー（Web Share API）は使わず、クリップボードへのコピーだけを行う（作者の指定）
// - 「全文をコピー」：共有テキスト全体（タイトル・一行紹介・全投稿先URL・特設ページ）
// - 「URLだけコピー」：投稿サイトのURL（と特設ページ）を1件ずつコピー（data-share-links の JSON）
// - コピーは Clipboard API → 失敗時は一時的なテキスト欄を選択してコピー。どちらも失敗したら手動コピーを案内する
(() => {
  'use strict';
  let dialog, titleEl, textEl, linksBox, linksEl, statusEl, opener, statusTimer;

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-share-text]');
    if (!btn) return;
    e.preventDefault();
    openDialog(btn);
  });

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function build() {
    dialog = document.createElement('dialog');
    dialog.className = 'share-dialog';
    dialog.setAttribute('aria-labelledby', 'share-dialog-title');
    dialog.innerHTML =
      '<div class="share-dialog__header">' +
        '<h2 class="share-dialog__title" id="share-dialog-title">作品をシェア</h2>' +
        '<button type="button" class="share-dialog__close" data-close aria-label="閉じる"><span aria-hidden="true">×</span></button>' +
      '</div>' +
      '<div class="share-dialog__body">' +
        '<section class="share-dialog__section" aria-labelledby="share-dialog-all">' +
          '<div class="share-dialog__section-head">' +
            '<h3 class="share-dialog__heading" id="share-dialog-all">紹介文とURLをまとめてコピー</h3>' +
            '<button type="button" class="share-dialog__copy" data-copy-all>全文をコピー</button>' +
          '</div>' +
          '<div class="share-dialog__text" tabindex="0" aria-label="共有テキスト"></div>' +
        '</section>' +
        '<section class="share-dialog__section" aria-labelledby="share-dialog-urls" data-links-box>' +
          '<h3 class="share-dialog__heading" id="share-dialog-urls">URLだけコピー</h3>' +
          '<ul class="share-dialog__links"></ul>' +
        '</section>' +
      '</div>' +
      '<p class="share-dialog__status" role="status" aria-live="polite"></p>' +
      '<div class="share-dialog__actions">' +
        '<button type="button" class="share-dialog__cancel" data-close>閉じる</button>' +
      '</div>';
    document.body.appendChild(dialog);
    titleEl = dialog.querySelector('.share-dialog__title');
    textEl = dialog.querySelector('.share-dialog__text');
    linksBox = dialog.querySelector('[data-links-box]');
    linksEl = dialog.querySelector('.share-dialog__links');
    statusEl = dialog.querySelector('.share-dialog__status');
    dialog.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]') || e.target === dialog) { dialog.close(); return; } // 背景クリックでも閉じる
      if (e.target.closest('[data-copy-all]')) { copy(textEl.textContent, '共有テキスト'); return; }
      const b = e.target.closest('[data-copy-url]');
      if (b) copy(b.dataset.copyUrl, b.dataset.copyName);
    });
    dialog.addEventListener('close', () => {
      if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('is-dialog-open');
      clearTimeout(statusTimer);
      if (opener && document.contains(opener)) opener.focus(); // 元のシェアボタンへフォーカスを戻す
    });
  }

  function openDialog(btn) {
    if (!dialog) build();
    if (dialog.open) return;
    opener = btn;
    const title = btn.getAttribute('data-share-title');
    titleEl.textContent = title ? `${title}をシェア` : '作品をシェア';
    textEl.textContent = btn.getAttribute('data-share-text');
    let links = [];
    try { links = JSON.parse(btn.getAttribute('data-share-links') || '[]'); } catch { links = []; }
    linksBox.hidden = !links.length;
    linksEl.innerHTML = links.map((l) => {
      const name = l.site + (l.note ? ` ${l.note}` : '');
      return '<li class="share-dialog__link">' +
        '<div class="share-dialog__link-body">' +
          '<p class="share-dialog__link-name">' + esc(l.site) + (l.note ? '<span class="share-dialog__link-note">' + esc(l.note) + '</span>' : '') + '</p>' +
          '<p class="share-dialog__link-url">' + esc(l.url) + '</p>' +
        '</div>' +
        '<button type="button" class="share-dialog__copy-url" data-copy-url="' + esc(l.url) + '" data-copy-name="' + esc(name + 'のURL') + '" aria-label="' + esc(name) + 'のURLをコピー">コピー</button>' +
      '</li>';
    }).join('');
    setStatus('', '');
    document.documentElement.classList.add('is-dialog-open'); // 背景のスクロールを止める
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    dialog.querySelector('.share-dialog__body').scrollTop = 0;
    textEl.scrollTop = 0;
    dialog.querySelector('[data-copy-all]').focus();
  }

  function setStatus(msg, type) {
    clearTimeout(statusTimer);
    statusEl.textContent = msg;
    statusEl.className = 'share-dialog__status' + (type ? ' is-' + type : '');
    if (type === 'success') statusTimer = setTimeout(() => setStatus('', ''), 2500);
  }

  /** 一時的なテキスト欄を選択してコピー（Clipboard API が使えない・失敗した場合） */
  function copyBySelection(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
    dialog.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }

  function copy(text, name) {
    const done = () => setStatus(`${name}をコピーしました！`, 'success');
    const fallback = () => {
      if (copyBySelection(text)) done();
      else setStatus('コピーできませんでした。テキストを選択してコピーしてください。', 'error');
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
  }
})();
