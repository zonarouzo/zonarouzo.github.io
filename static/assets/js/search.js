// 作品検索（全ページ共通）。ヘッダーの虫眼鏡ボタン（data-search-open）と、作品のタグ（data-search-tag）から開く。
// - 検索データ assets/data/search.json はビルド時に管理データから自動生成される（初回に1回だけ読み込む）
// - 条件：タイトルの部分一致（表記揺れを吸収）× 検索対象（すべて／人魚と姫／その他の小説）× タグ（AND）
// - 結果は作者指定の掲載順のまま、条件に合わない作品を非表示にする（並べ替えない）
// - 履歴（URL）は変更しない。閉じると元のページ・スクロール位置のまま
(() => {
  'use strict';
  const script = document.currentScript;
  const root = new URL('../../', script.src); // サイトのルート（assets/js/ の2つ上）
  const SCOPES = [['all', 'すべて'], ['mermaid', '人魚と姫'], ['other', 'その他の小説']];
  const CATS = [['relationship', '恋愛・関係性'], ['genre', 'ジャンル・世界観'], ['tone', '読後感・物語の方向性'], ['format', '作品の形式・状態'], ['other', 'その他']];
  const SEARCH_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></g></svg>';

  let data = null;
  let loading = null;
  let dialog, el = {};
  let items = [];           // { li, n(正規化タイトル), scope, tags:Set }
  let tagCat = new Map();   // タグ名 → 配色カテゴリ
  let state = fresh();
  let opener = null;
  let composing = false;

  function fresh() { return { q: '', scope: 'all', tags: [] }; }

  /** 検索用の正規化：NFKC（全角・半角）→ 小文字 → カタカナをひらがなに → 空白を除去（表示には使わない） */
  function norm(s) {
    return String(s || '').normalize('NFKC').toLowerCase()
      .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
      .replace(/\s+/g, '');
  }

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function load() {
    if (!loading) {
      loading = fetch(new URL('assets/data/search.json', root))
        .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then((d) => { data = d; setup(); })
        .catch((e) => { loading = null; throw e; });
    }
    return loading;
  }

  // ---------- 画面の組み立て ----------
  function build() {
    dialog = document.createElement('dialog');
    dialog.className = 'search-dialog';
    dialog.setAttribute('aria-labelledby', 'search-title');
    dialog.innerHTML =
      '<div class="search__header">' +
        '<h2 class="search__title" id="search-title">作品を探す</h2>' +
        '<button type="button" class="search__close" data-search-close aria-label="閉じる"><span aria-hidden="true">×</span></button>' +
      '</div>' +
      '<div class="search__body">' +
        '<div class="search__field">' + SEARCH_SVG +
          '<input type="text" role="searchbox" inputmode="search" class="search__input" id="search-q" placeholder="小説のタイトルを入力" aria-label="小説のタイトルで検索" autocomplete="off" enterkeyhint="search">' +
          '<button type="button" class="search__input-clear" aria-label="入力を消す" hidden><span aria-hidden="true">×</span></button>' +
        '</div>' +
        '<div class="search__row">' +
          '<p class="search__label" id="search-scope-label">検索対象</p>' +
          '<div class="search__scopes" role="group" aria-labelledby="search-scope-label">' +
            SCOPES.map(([k, v]) => '<button type="button" class="search__scope" data-scope="' + k + '" aria-pressed="false">' + v + '</button>').join('') +
          '</div>' +
        '</div>' +
        '<div class="search__row search__tagbox">' +
          '<button type="button" class="search__tags-toggle" aria-expanded="false" aria-controls="search-tag-panel">タグで絞り込む<span class="search__chev" aria-hidden="true"></span></button>' +
          '<div class="search__tag-panel" id="search-tag-panel" hidden></div>' +
        '</div>' +
        '<div class="search__selected" hidden><span class="search__selected-label" id="search-selected-label">選択中：</span><ul class="search__chips" aria-labelledby="search-selected-label"></ul></div>' +
        '<div class="search__status">' +
          '<p class="search__count" role="status" aria-live="polite"></p>' +
          '<button type="button" class="search__reset">条件をクリア</button>' +
        '</div>' +
        '<div class="search__message" hidden></div>' +
        '<ul class="work-list search__results"></ul>' +
      '</div>';
    document.body.appendChild(dialog);
    el = {
      body: dialog.querySelector('.search__body'),
      input: dialog.querySelector('.search__input'),
      clearQ: dialog.querySelector('.search__input-clear'),
      scopes: [...dialog.querySelectorAll('.search__scope')],
      toggle: dialog.querySelector('.search__tags-toggle'),
      panel: dialog.querySelector('.search__tag-panel'),
      selected: dialog.querySelector('.search__selected'),
      chips: dialog.querySelector('.search__chips'),
      count: dialog.querySelector('.search__count'),
      reset: dialog.querySelector('.search__reset'),
      message: dialog.querySelector('.search__message'),
      results: dialog.querySelector('.search__results'),
    };

    // タイトル検索：入力のたびに更新。日本語入力の変換中は更新せず、確定時に反映する
    el.input.addEventListener('compositionstart', () => { composing = true; });
    el.input.addEventListener('compositionend', () => { composing = false; state.q = el.input.value; update(); });
    el.input.addEventListener('input', (e) => { if (composing || e.isComposing) return; state.q = el.input.value; update(); });
    el.input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) e.preventDefault(); });
    el.clearQ.addEventListener('click', () => { state.q = ''; el.input.value = ''; update(); el.input.focus(); });
    el.scopes.forEach((b) => b.addEventListener('click', () => { state.scope = b.dataset.scope; renderTagPanel(); update(); }));
    el.toggle.addEventListener('click', () => setTagsOpen(el.toggle.getAttribute('aria-expanded') !== 'true'));
    el.panel.addEventListener('click', (e) => { const b = e.target.closest('[data-filter-tag]'); if (b) toggleTag(b.dataset.filterTag); });
    el.chips.addEventListener('click', (e) => {
      const b = e.target.closest('[data-remove-tag]');
      if (!b) return;
      const i = state.tags.indexOf(b.dataset.removeTag);
      removeTag(b.dataset.removeTag);
      // 解除したチップの位置の近くにフォーカスを移す
      const rest = el.chips.querySelectorAll('[data-remove-tag]');
      (rest[Math.min(i, rest.length - 1)] || el.input).focus();
    });
    el.reset.addEventListener('click', () => { state = fresh(); el.input.value = ''; renderTagPanel(); update(); });
    el.message.addEventListener('click', (e) => { if (e.target.closest('.search__reset-inline')) el.reset.click(); });

    dialog.addEventListener('click', (e) => {
      if (e.target.closest('[data-search-close]')) return dialog.close();
      // PC 版のみ：背景（暗幕）をクリックで閉じる
      if (e.target === dialog && window.matchMedia('(min-width: 641px)').matches) dialog.close();
    });
    // 日本語入力の変換中の Esc では閉じない
    dialog.addEventListener('cancel', (e) => { if (composing) e.preventDefault(); });
    dialog.addEventListener('close', () => {
      if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('is-dialog-open');
      if (opener && document.contains(opener)) opener.focus(); // 元の検索ボタン・タグへフォーカスを戻す
      opener = null;
    });
  }

  /** 検索データの読み込み後に1回だけ：作品カードを作って結果欄に並べる（以降は表示・非表示を切り替えるだけ） */
  function setup() {
    tagCat = new Map(data.tags.map((t) => [t.name, t.category]));
    const tpl = document.createElement('template');
    tpl.innerHTML = data.works.map((w) => w.html).join('');
    // サイト内のリンク・画像はサイトのルートを基準にした相対パスなので、現在のページの位置に合わせて解決する
    tpl.content.querySelectorAll('[href], [src]').forEach((n) => {
      for (const a of ['href', 'src']) {
        const v = n.getAttribute(a);
        if (v && !/^[a-z]+:|^\/\/|^#/i.test(v)) n.setAttribute(a, new URL(v, root).href);
      }
    });
    const lis = [...tpl.content.children];
    items = data.works.map((w, i) => ({ li: lis[i], n: norm(w.title), scope: w.scope, tags: new Set(w.tags) }));
    el.results.append(...lis);
    renderTagPanel();
  }

  // ---------- 状態の反映 ----------
  function tagButton(name, attrs, inner) {
    const cat = tagCat.get(name) || 'other';
    return '<button type="button" class="tag tag--' + cat + ' ' + attrs + '>' + inner + '</button>';
  }

  /** タグ候補：検索対象のカテゴリに属する作品で使われているタグ（重複なし・4系統の分類ごと） */
  function renderTagPanel() {
    if (!data) return;
    const used = new Set();
    items.forEach((it) => { if (state.scope === 'all' || it.scope === state.scope) it.tags.forEach((t) => used.add(t)); });
    const html = CATS.map(([cat, label]) => {
      const list = data.tags.filter((t) => t.category === cat && used.has(t.name));
      if (!list.length) return '';
      return '<div class="search__tag-group"><p class="search__tag-cat">' + label + '</p><ul class="tag-list">' +
        list.map((t) => '<li>' + tagButton(t.name, 'search__tag" data-filter-tag="' + esc(t.name) + '" aria-pressed="false"', esc(t.name)) + '</li>').join('') +
        '</ul></div>';
    }).join('');
    el.panel.innerHTML = html || '<p class="search__note">タグはありません。</p>';
    syncTagPressed();
  }

  function syncTagPressed() {
    el.panel.querySelectorAll('[data-filter-tag]').forEach((b) => b.setAttribute('aria-pressed', String(state.tags.includes(b.dataset.filterTag))));
  }

  function setTagsOpen(open) {
    el.toggle.setAttribute('aria-expanded', String(open));
    el.panel.hidden = !open;
  }

  function toggleTag(name) {
    if (state.tags.includes(name)) removeTag(name);
    else { state.tags.push(name); update(); }
  }

  function removeTag(name) {
    state.tags = state.tags.filter((t) => t !== name);
    update();
  }

  function update() {
    if (!dialog) return;
    el.clearQ.hidden = !el.input.value;
    el.scopes.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scope === state.scope)));
    syncTagPressed();
    el.selected.hidden = !state.tags.length;
    el.chips.innerHTML = state.tags.map((t) =>
      '<li>' + tagButton(t, 'search__chip" data-remove-tag="' + esc(t) + '" aria-label="' + esc(t) + 'の選択を解除"', esc(t) + '<span class="search__chip-x" aria-hidden="true">×</span>') + '</li>').join('');
    if (!data) return;
    const q = norm(state.q);
    let n = 0;
    for (const it of items) {
      const ok = (state.scope === 'all' || it.scope === state.scope) && (!q || it.n.includes(q)) && state.tags.every((t) => it.tags.has(t));
      it.li.hidden = !ok;
      if (ok) n++;
    }
    const filtered = q || state.tags.length || state.scope !== 'all';
    el.count.textContent = filtered ? n + '作品' : '全' + n + '作品';
    el.message.hidden = n > 0;
    if (!n) el.message.innerHTML = '<p>該当する作品がありません。</p><p>検索条件を変更してください。</p><button type="button" class="search__reset-inline">条件をクリア</button>';
  }

  // ---------- 開く ----------
  function open(opts) {
    if (!dialog) build();
    opener = opts.opener || null;
    if (opts.reset) {
      state = fresh();
      el.input.value = '';
      setTagsOpen(false);
    }
    if (opts.tag && !state.tags.includes(opts.tag)) state.tags.push(opts.tag);
    renderTagPanel();
    update();
    if (!dialog.open) {
      document.documentElement.classList.add('is-dialog-open'); // 背景のスクロールを止める（位置はそのまま）
      dialog.showModal();
      // スマートフォンでは自動でキーボードを出さない（タグだけで探す人もいるため）。見出しの近くの閉じるボタンにフォーカス
      (window.matchMedia('(hover: hover) and (pointer: fine)').matches ? el.input : dialog.querySelector('.search__close')).focus({ preventScroll: true });
    }
    el.body.scrollTop = 0;
    if (!data) {
      el.count.textContent = '読み込み中…';
      el.message.hidden = true;
      load().then(update, () => {
        el.count.textContent = '';
        el.message.hidden = false;
        el.message.innerHTML = '<p>作品データを読み込めませんでした。</p><p>通信状況を確認して、もう一度開いてください。</p>';
      });
    }
  }

  document.addEventListener('click', (e) => {
    const openBtn = e.target.closest('[data-search-open]');
    if (openBtn) { e.preventDefault(); open({ reset: true, opener: openBtn }); return; }
    const tagBtn = e.target.closest('[data-search-tag]');
    if (!tagBtn) return;
    e.preventDefault();
    const name = tagBtn.dataset.searchTag;
    if (dialog && dialog.open && dialog.contains(tagBtn)) {
      // 検索結果のタグ：現在の条件に追加する（重複は追加しない）
      if (!state.tags.includes(name)) { state.tags.push(name); update(); }
      el.body.scrollTo({ top: 0 });
      return;
    }
    // 作品カード・本編ページなどのタグ：検索対象「すべて」・そのタグだけを選んだ状態で開く
    open({ reset: true, tag: name, opener: tagBtn });
  });

  // 戻る操作でページが復元された場合（bfcache）は、検索画面を閉じた状態に戻す
  window.addEventListener('pageshow', (e) => { if (e.persisted && dialog && dialog.open) dialog.close(); });
})();
