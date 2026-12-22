// 作品検索ページ（search/）の絞り込み。ページは pages.mjs の searchPage が出力する（このスクリプトは検索ページだけで読み込む）。
// - 検索用データ（各作品のタイトル・検索対象・タグ、タグの候補と配色）はページ内の JSON（data-search-data）。作品カードは HTML に出力済み
// - 条件：タイトルの部分一致（表記揺れを吸収）× 検索対象（すべて／人魚と姫／その他の小説）× タグ（AND）× 受賞作品（チェック時のみ。すべて AND）
//   受賞作品かどうかはビルド時に作品データの受賞歴から自動判定した awarded（受賞以外の実績だけの作品は対象外）
// - 結果は作者指定の掲載順のまま、条件に合わない作品を非表示にする（並べ替えない）
// - 条件は URL に反映する：?q=タイトル&scope=mermaid|other&tag=タグ&tag=タグ&awarded=1（scope 省略＝すべて、awarded 省略＝受賞歴を問わない）
//   タイトルの入力中は replaceState（履歴を増やさない）、検索対象・タグの変更と条件のクリアは pushState。戻る・進むで条件を復元する
// - 作品カードのタグ（search/?tag= へのリンク）は、このページの中ではページを再読み込みせず現在の条件にタグを追加する
(() => {
  'use strict';
  const form = document.querySelector('[data-search-form]');
  const dataEl = document.querySelector('[data-search-data]');
  if (!form || !dataEl) return;

  const SCOPES = ['all', 'mermaid', 'other'];
  const SCOPE_LABEL = { all: 'すべて', mermaid: '人魚と姫', other: 'その他の小説' };
  const CATS = [['relationship', '恋愛・関係性'], ['genre', 'ジャンル・世界観'], ['tone', '読後感・物語の方向性'], ['format', '作品の形式・状態'], ['other', 'その他']];

  let data;
  try { data = JSON.parse(dataEl.textContent); } catch { return; }
  const tagCat = new Map(data.tags.map((t) => [t.name, t.category]));

  const $ = (sel) => document.querySelector(sel);
  const el = {
    input: $('[data-search-q]'),
    clearQ: $('[data-search-clear-q]'),
    scopes: [...document.querySelectorAll('.search__scope')],
    toggle: $('[data-search-toggle]'),
    tagCount: $('[data-search-tag-count]'),
    panel: $('[data-search-panel]'),
    selected: $('[data-search-selected]'),
    chips: $('[data-search-chips]'),
    notice: $('[data-search-notice]'),
    count: $('[data-search-count]'),
    message: $('[data-search-message]'),
    results: $('[data-search-results]'),
    awarded: $('[data-search-awarded]'), // 受賞作品が1件もないときは出力されない
  };
  const lis = [...el.results.children];
  if (lis.length !== data.works.length) return; // 想定外の出力（全作品を表示したままにする）
  const items = data.works.map((w, i) => ({ li: lis[i], n: norm(w.title), scope: w.scope, tags: new Set(w.tags), awarded: w.awarded === true }));

  let state = fresh();
  let composing = false;

  function fresh() { return { q: '', scope: 'all', tags: [], awarded: false }; }

  /** 検索用の正規化：NFKC（全角・半角）→ 小文字 → カタカナをひらがなに → 空白を除去（表示には使わない） */
  function norm(s) {
    return String(s || '').normalize('NFKC').toLowerCase()
      .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
      .replace(/\s+/g, '');
  }

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- URL ⇄ 条件 ----------
  /** URL から条件を読む。存在しない検索対象・タグは外し、外した内容を返す（有効な条件は残す） */
  function readUrl() {
    const p = new URLSearchParams(location.search);
    const invalid = [];
    const s = { q: p.get('q') || '', scope: 'all', tags: [], awarded: false };
    const scope = p.get('scope');
    if (scope) {
      if (SCOPES.includes(scope)) s.scope = scope;
      else invalid.push(`検索対象「${scope}」`);
    }
    for (const t of p.getAll('tag')) {
      if (!t || s.tags.includes(t)) continue;
      if (tagCat.has(t)) s.tags.push(t);
      else invalid.push(`タグ「${t}」`);
    }
    // 受賞作品：awarded=1 のみ有効（受賞作品の条件がないページや不正な値は外す）
    const aw = p.get('awarded');
    if (aw != null) {
      if (aw === '1' && el.awarded) s.awarded = true;
      else invalid.push(aw === '1' ? '受賞作品' : `受賞作品の指定「${aw}」`);
    }
    return { s, invalid };
  }

  function urlOf(s) {
    const p = new URLSearchParams();
    if (s.scope !== 'all') p.set('scope', s.scope);
    for (const t of s.tags) p.append('tag', t);
    if (s.awarded) p.set('awarded', '1');
    if (s.q) p.set('q', s.q);
    const qs = p.toString();
    return location.pathname + (qs ? `?${qs}` : '');
  }

  /** 条件を URL に反映する（mode: 'push' は履歴を追加、'replace' は現在の履歴を書き換え） */
  function writeUrl(mode) {
    const url = urlOf(state);
    if (url === location.pathname + location.search) return;
    history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', url);
  }

  function applyUrl() {
    const { s, invalid } = readUrl();
    state = s;
    el.input.value = s.q;
    el.notice.hidden = !invalid.length;
    el.notice.textContent = invalid.length ? `${invalid.join('・')}は見つからなかったため、条件から外しました。` : '';
    // 無効な条件を外した URL に整える（履歴は増やさない）
    if (invalid.length) writeUrl('replace');
    renderTagPanel();
    update();
  }

  // ---------- 表示 ----------
  function tagButton(name, attrs, inner) {
    const cat = tagCat.get(name) || 'other';
    return '<button type="button" class="tag tag--' + cat + ' ' + attrs + '>' + inner + '</button>';
  }

  /** タグ候補：検索対象のカテゴリに属する作品で使われているタグ（重複なし・4系統の分類ごと） */
  function renderTagPanel() {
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
  }

  function setTagsOpen(open) {
    el.toggle.setAttribute('aria-expanded', String(open));
    el.panel.hidden = !open;
  }

  function update() {
    el.clearQ.hidden = !el.input.value;
    el.scopes.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scope === state.scope)));
    if (el.awarded) el.awarded.checked = state.awarded;
    el.panel.querySelectorAll('[data-filter-tag]').forEach((b) => b.setAttribute('aria-pressed', String(state.tags.includes(b.dataset.filterTag))));
    // 折りたたみを閉じていても、選んだタグの数と内容（× で個別に解除）を表示する
    el.tagCount.hidden = !state.tags.length;
    el.tagCount.textContent = state.tags.length ? `（${state.tags.length}件選択中）` : '';
    el.selected.hidden = !state.tags.length;
    el.chips.innerHTML = state.tags.map((t) =>
      '<li>' + tagButton(t, 'search__chip" data-remove-tag="' + esc(t) + '" aria-label="' + esc(t) + 'の選択を解除"', esc(t) + '<span class="search__chip-x" aria-hidden="true">×</span>') + '</li>').join('');
    const q = norm(state.q);
    let n = 0;
    for (const it of items) {
      const ok = (state.scope === 'all' || it.scope === state.scope) && (!q || it.n.includes(q)) && state.tags.every((t) => it.tags.has(t)) && (!state.awarded || it.awarded);
      it.li.hidden = !ok;
      if (ok) n++;
    }
    const filtered = q || state.tags.length || state.scope !== 'all' || state.awarded;
    el.count.textContent = filtered ? n + '作品' : '全' + n + '作品';
    el.message.hidden = n > 0;
    el.results.hidden = !n;
  }

  // ---------- 操作 ----------
  function setQuery(v) { state.q = v; update(); writeUrl('replace'); }
  function addTag(name) {
    if (state.tags.includes(name)) return false;
    state.tags.push(name); update(); writeUrl('push');
    return true;
  }
  function removeTag(name) {
    state.tags = state.tags.filter((t) => t !== name); update(); writeUrl('push');
  }
  function reset() {
    state = fresh(); el.input.value = ''; el.notice.hidden = true;
    renderTagPanel(); update(); writeUrl('push');
  }

  // タイトル検索：入力のたびに更新。日本語入力の変換中は更新せず、確定時に反映する
  el.input.addEventListener('compositionstart', () => { composing = true; });
  el.input.addEventListener('compositionend', () => { composing = false; setQuery(el.input.value); });
  el.input.addEventListener('input', (e) => { if (composing || e.isComposing) return; setQuery(el.input.value); });
  form.addEventListener('submit', (e) => { e.preventDefault(); if (!composing) el.input.blur(); });
  el.clearQ.addEventListener('click', () => { el.input.value = ''; setQuery(''); el.input.focus(); });
  el.scopes.forEach((b) => b.addEventListener('click', () => {
    if (state.scope === b.dataset.scope) return;
    state.scope = b.dataset.scope; renderTagPanel(); update(); writeUrl('push');
  }));
  if (el.awarded) el.awarded.addEventListener('change', () => { state.awarded = el.awarded.checked; update(); writeUrl('push'); });
  el.toggle.addEventListener('click', () => setTagsOpen(el.toggle.getAttribute('aria-expanded') !== 'true'));
  el.panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter-tag]');
    if (!b) return;
    const name = b.dataset.filterTag;
    if (state.tags.includes(name)) removeTag(name); else addTag(name);
  });
  el.chips.addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove-tag]');
    if (!b) return;
    const i = state.tags.indexOf(b.dataset.removeTag);
    removeTag(b.dataset.removeTag);
    // 解除したチップの位置の近くにフォーカスを移す
    const rest = el.chips.querySelectorAll('[data-remove-tag]');
    (rest[Math.min(i, rest.length - 1)] || el.toggle).focus();
  });
  document.querySelectorAll('[data-search-reset]').forEach((b) => b.addEventListener('click', reset));

  // 検索結果のタグ：ページを再読み込みせず、現在の条件に追加する（重複は追加しない）。新しいタブで開く操作はそのまま
  el.results.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-search-tag]');
    if (!a || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    addTag(a.dataset.searchTag);
    form.scrollIntoView({ block: 'start' });
  });

  window.addEventListener('popstate', applyUrl);

  applyUrl();
  // PC（マウス操作）で条件の指定がないときだけ入力欄にフォーカス。スマートフォンではキーボードを自動で出さない
  if (!location.search && window.matchMedia('(hover: hover) and (pointer: fine)').matches) el.input.focus({ preventScroll: true });
})();
