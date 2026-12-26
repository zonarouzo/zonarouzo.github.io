// ZOvel 掲載順マネージャー（tools/order-editor/）
// - 公開データ（assets/data/order.json）を読み込み、掲載順・グループ構成を編集して JSON を出力する
// - 編集内容はこの端末の localStorage にだけ保存する。サーバーやGitHubへは一切送信しない
// - ドラッグ＆ドロップは Pointer Events による自前実装（外部ライブラリなし）。
//   ハンドル（⠿）をつかんだときだけドラッグを始めるので、作品のタイトルや表紙の上では通常どおりスクロールできる
// - データ由来の文字列は textContent でだけ表示する（HTML として解釈しない）
import {
  LIST_KEYS, LIST_CATEGORY, LIST_LABEL, ORDER_KEY, PICKUP_CATEGORIES, ID_RE,
  normalizeOrder, sameOrder, resolveListing, validateOrder, rebaseOrder, buildExport, parseExport, structureErrors,
} from './order-core.mjs';

const app = document.getElementById('oe-app');
const ROOT = new URL(app.dataset.root || '../../', location.href);
const DATA_URL = new URL('assets/data/order.json', ROOT).href;
// v2：グループのタブ表示・「すべて」の掲載順に対応した形式（v1 の下書きは形式が違うため使わない）
const DRAFT_KEY = 'zovel-order-editor:draft:v2';
const UI_KEY = 'zovel-order-editor:ui:v1';
const HISTORY_LIMIT = 100;

const panel = app.querySelector('[data-oe-panel]');
const statusMain = app.querySelector('[data-oe-status-main]');
const statusSub = app.querySelector('[data-oe-status-sub]');
const statusBox = app.querySelector('[data-oe-status]');
const toastEl = document.querySelector('[data-oe-toast]');
const cmdButtons = Object.fromEntries([...document.querySelectorAll('[data-oe-cmd]')].map((b) => [b.dataset.oeCmd, b]));

/** 公開データ */
let pub = null; // { revision, works, layout, map }
/** 編集セッション */
let session = null; // { revision, knownWorks, baseOrder, state, savedAt }
let undoStack = [];
let redoStack = [];
let ui = loadUi();
let lastMessage = '';
/** クリックで選んだ作品（↑↓キーで移動する対象）。{ ref, workId }。端末には保存しない */
let selected = null;
let saveFailed = false;
/** 「コピー」タブで選んだタグ・グループ（選んだ順）。端末には保存しない */
const picks = { tags: [], spinoffGroups: [], otherNovelGroups: [] };

// ---------------------------------------------------------------- 小さな道具
const h = (tag, attrs = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const workOf = (id) => pub.map.get(id);
const titleOf = (id) => workOf(id)?.title ?? id;
const q = (s) => `『${s}』`;
const pad = (n) => String(n).padStart(2, '0');
const fmtTime = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const groupLabel = (g) => (g.title.trim() ? `「${g.title}」` : `（グループ名なし：${g.id}）`);
const norm = (s) => String(s ?? '').normalize('NFKC').toLowerCase()
  .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/\s+/g, '');

function loadUi() {
  try { return { tab: 'top', collapsed: {}, ...JSON.parse(localStorage.getItem(UI_KEY) || '{}') }; } catch { return { tab: 'top', collapsed: {} }; }
}
function saveUi() { try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch { /* 保存できなくても動作は続ける */ } }

let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 4200);
}

// ---------------------------------------------------------------- データの読み込み・保存
async function fetchPublic() {
  const res = await fetch(DATA_URL, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const d = await res.json();
  const works = (d.works ?? []).filter((w) => w && typeof w.id === 'string');
  const idList = (Array.isArray(d.idList) ? d.idList : []).filter((w) => w && typeof w.id === 'string');
  const layout = normalizeOrder(d.layout);
  // 「すべて」の掲載順に入っていない作品があれば、公開ページと同じく末尾に加えた状態から編集を始める
  for (const key of LIST_KEYS) layout[ORDER_KEY[key]] = resolveListing(layout, key, works).all;
  const platforms = (Array.isArray(d.platforms) ? d.platforms : []).filter((x) => x && typeof x.id === 'string');
  const tagList = (Array.isArray(d.tagList) ? d.tagList : []).filter((t) => t && typeof t.name === 'string' && t.name);
  return { revision: String(d.revision ?? ''), works, idList, platforms, tagList, layout, map: new Map(works.map((w) => [w.id, w])) };
}

function freshSession() {
  return { revision: pub.revision, knownWorks: pub.works.map((w) => w.id), baseOrder: clone(pub.layout), state: clone(pub.layout), savedAt: null };
}
const dirty = () => session && !sameOrder(session.state, pub.layout);

function readDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    if (d && d.v === 2 && d.state) return { ...d, state: normalizeOrder(d.state), baseOrder: normalizeOrder(d.baseOrder) };
  } catch { /* 壊れた保存データは無視 */ }
  return null;
}

function persist() {
  try {
    if (dirty() || session.revision !== pub.revision) {
      session.savedAt = new Date().toISOString();
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: 2, ...session }));
    } else {
      // 公開中と同じなら端末内の下書きは不要
      session.savedAt = null;
      localStorage.removeItem(DRAFT_KEY);
    }
    saveFailed = false;
  } catch {
    saveFailed = true;
  }
}

// ---------------------------------------------------------------- 編集操作（取り消し可能）
function commit(mutate, message) {
  const before = JSON.stringify(session.state);
  const draft = clone(session.state);
  const result = mutate(draft);
  if (result === false) return false; // 中止
  if (JSON.stringify(draft) === before) { if (message) toast(message); return false; }
  undoStack.push(before);
  if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
  redoStack = [];
  session.state = draft;
  lastMessage = message || '';
  persist();
  render();
  if (message) toast(message);
  return true;
}

function undo() {
  if (!undoStack.length) return;
  redoStack.push(JSON.stringify(session.state));
  session.state = JSON.parse(undoStack.pop());
  persist(); render(); toast('直前の操作を取り消しました');
}
function redo() {
  if (!redoStack.length) return;
  undoStack.push(JSON.stringify(session.state));
  session.state = JSON.parse(redoStack.pop());
  persist(); render(); toast('取り消した操作をやり直しました');
}

/**
 * list 参照：'pickups' | 'all:<listKey>'（「すべて」の掲載順）| 'group:<listKey>:<groupId>'（通常グループ）
 *           | 'unlisted:<listKey>'（どの通常グループにも入っていない作品＝「その他」に自動表示。並べ替えはしない）
 */
function parseRef(ref) {
  const [kind, key, ...rest] = ref.split(':');
  return { kind, key, id: rest.join(':') };
}
function arrayOf(state, ref) {
  const r = parseRef(ref);
  if (r.kind === 'pickups') return state.homePickups;
  if (r.kind === 'all') return state[ORDER_KEY[r.key]];
  if (r.kind === 'group') { const g = state[r.key].find((x) => x.id === r.id); return g && !g.unassigned ? g.works : null; }
  return null;
}
function refLabel(state, ref) {
  const r = parseRef(ref);
  if (r.kind === 'pickups') return 'トップのピックアップ';
  if (r.kind === 'all') return '「すべて」';
  if (r.kind === 'unlisted') return '「その他」（未分類作品）';
  const g = state[r.key].find((x) => x.id === r.id);
  return g ? groupLabel(g) : 'グループ';
}
const groupsContaining = (state, key, workId) => state[key].filter((g) => !g.unassigned && g.works.includes(workId));

/** 作品の並べ替え・移動（ドラッグとメニューの共通処理）。不正な移動は理由を表示して中止する */
function moveWork(workId, fromRef, toRef, toIndex) {
  const from = parseRef(fromRef);
  const to = parseRef(toRef);
  const name = q(titleOf(workId));
  if (fromRef === toRef) {
    return commit((s) => {
      const arr = arrayOf(s, fromRef);
      if (!arr) return false;
      const i = arr.indexOf(workId);
      if (i < 0) return false;
      arr.splice(i, 1);
      arr.splice(Math.max(0, Math.min(toIndex, arr.length)), 0, workId);
    }, `${name} を${toIndex + 1}番目に移動しました`);
  }
  if (to.kind === 'all') {
    toast('「すべて」には全作品が入っています。「すべて」の並べ替えは「すべて」の中で行ってください');
    return false;
  }
  if (to.kind === 'unlisted' && from.kind !== 'group') {
    toast('「その他」には、どの通常グループにも入っていない作品が自動で表示されます（ここへは追加できません）');
    return false;
  }
  if (to.kind === 'unlisted') {
    // グループから外す（通常グループに1つも入っていなければ「その他」に表示される）
    return commit((s) => {
      const arr = arrayOf(s, fromRef);
      if (!arr) return false;
      arr.splice(arr.indexOf(workId), 1);
    }, groupsContaining(session.state, from.key, workId).length > 1
      ? `${name} を${refLabel(session.state, fromRef)}から外しました（他のグループには引き続き掲載されます）`
      : `${name} を${refLabel(session.state, fromRef)}から外しました（どの通常グループにも入っていないため、公開ページでは「すべて」と「その他」に表示されます）`);
  }
  const target = arrayOf(session.state, toRef);
  if (!target) return false;
  if (target.includes(workId)) {
    toast(`${name} はすでに${refLabel(session.state, toRef)}に掲載されているため、移動できません（元の掲載はそのままです）`);
    return false;
  }
  return commit((s) => {
    const dst = arrayOf(s, toRef);
    if (from.kind === 'group') {
      const src = arrayOf(s, fromRef);
      if (src) src.splice(src.indexOf(workId), 1);
    }
    dst.splice(Math.max(0, Math.min(toIndex, dst.length)), 0, workId);
  }, from.kind !== 'group'
    ? `${name} を${refLabel(session.state, toRef)}に追加しました${from.kind === 'all' ? '（「すべて」の掲載順はそのままです）' : ''}`
    : `${name} を${refLabel(session.state, fromRef)}から${refLabel(session.state, toRef)}へ移動しました`);
}

function addWork(workId, toRef, index = 0) {
  const target = arrayOf(session.state, toRef);
  if (!target || parseRef(toRef).kind === 'all') return false;
  if (target.includes(workId)) { toast(`${q(titleOf(workId))} はすでに${refLabel(session.state, toRef)}に掲載されています`); return false; }
  return commit((s) => { arrayOf(s, toRef).splice(index, 0, workId); }, `${q(titleOf(workId))} を${refLabel(session.state, toRef)}に追加しました`);
}

function removeWork(workId, fromRef) {
  const r = parseRef(fromRef);
  if (r.kind === 'pickups') return commit((s) => { s.homePickups.splice(s.homePickups.indexOf(workId), 1); }, `${q(titleOf(workId))} をピックアップから外しました（作品データは削除されません）`);
  if (r.kind !== 'group') return false;
  return moveWork(workId, fromRef, `unlisted:${r.key}`, 0);
}

function moveGroup(key, groupId, toIndex) {
  const g = session.state[key].find((x) => x.id === groupId);
  return commit((s) => {
    const arr = s[key];
    const i = arr.findIndex((x) => x.id === groupId);
    const [item] = arr.splice(i, 1);
    arr.splice(Math.max(0, Math.min(toIndex, arr.length)), 0, item);
  }, `${groupLabel(g)}を${toIndex + 1}番目に移動しました`);
}

function newGroupId(key) {
  const prefix = key === 'spinoffGroups' ? 'spinoff' : 'novels';
  const used = new Set([...session.state.spinoffGroups, ...session.state.otherNovelGroups, ...pub.layout.spinoffGroups, ...pub.layout.otherNovelGroups].map((g) => g.id));
  let id;
  do { id = `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`; } while (used.has(id) || !ID_RE.test(id));
  return id;
}

// ---------------------------------------------------------------- 描画
function render() {
  if (!pub || !session) return;
  for (const b of document.querySelectorAll('[data-oe-tab]')) {
    const on = b.dataset.oeTab === ui.tab;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  }
  panel.setAttribute('aria-labelledby', `oe-tab-${ui.tab}`);
  const scroll = window.scrollY;
  panel.replaceChildren(ui.tab === 'top' ? renderTop() : ui.tab === 'ids' ? renderIds() : ui.tab === 'copy' ? renderCopy() : renderLists(ui.tab));
  window.scrollTo(0, scroll);
  applySelection();
  renderStatus();
  cmdButtons.undo.disabled = !undoStack.length;
  cmdButtons.redo.disabled = !redoStack.length;
  cmdButtons.reset.disabled = !dirty() && !undoStack.length;
  cmdButtons.import.disabled = false;
  cmdButtons.export.disabled = false;
}

function renderStatus() {
  statusBox.classList.toggle('is-dirty', dirty());
  if (dirty()) {
    statusMain.textContent = '編集中の変更があります（公開サイトにはまだ反映されていません）';
    statusSub.textContent = saveFailed
      ? 'この端末に保存できませんでした（ブラウザの設定を確認してください）。ページを閉じる前にJSONを出力してください。'
      : `編集内容をこの端末に保存しました${session.savedAt ? `（${fmtTime(session.savedAt)}）` : ''}。反映するには「JSON出力」から Claude Code に渡してください。`;
  } else {
    statusMain.textContent = '公開中の掲載順を読み込みました（変更はありません）';
    statusSub.textContent = `公開データ：${pub.revision}`;
  }
}

function thumb(work) {
  const box = h('span', { class: 'oe-thumb', 'aria-hidden': 'true' });
  if (work?.thumb) {
    const src = new URL(work.thumb, ROOT).href;
    const img = h('img', { src, alt: '', width: 36, height: 48, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', draggable: 'false' });
    img.addEventListener('error', () => { img.hidden = true; }, { once: true });
    box.append(img);
  }
  return box;
}

function itemRow(workId, ref, index, { listKey, sortable = true } = {}) {
  const w = workOf(workId);
  const title = w?.title ?? workId;
  const li = h('li', { class: 'oe-item', 'data-work-id': workId });
  if (sortable) {
    li.append(h('button', { type: 'button', class: 'oe-handle', 'data-drag': 'item', 'aria-label': `${q(title)} を並べ替え（ドラッグ、または上下の矢印キー）` }, h('span', { 'aria-hidden': 'true', text: '⠿' })));
    li.append(h('span', { class: 'oe-item__rank', text: String(index + 1) }));
  } else {
    li.append(h('button', { type: 'button', class: 'oe-handle', 'data-drag': 'item', 'aria-label': `${q(title)} をグループへドラッグ` }, h('span', { 'aria-hidden': 'true', text: '⠿' })));
    li.append(h('span', { class: 'oe-item__rank', text: '–' }));
  }
  li.append(thumb(w));
  const body = h('span', { class: 'oe-item__body' }, h('span', { class: 'oe-item__title', text: title }));
  if (listKey && parseRef(ref).kind === 'group') {
    const others = groupsContaining(session.state, listKey, workId).filter((g) => `group:${listKey}:${g.id}` !== ref);
    if (others.length) body.append(h('span', { class: 'oe-item__also', text: `他のグループ：${others.map((g) => g.title.trim() || g.id).join('、')}` }));
  } else if (listKey && parseRef(ref).kind === 'all') {
    const gs = groupsContaining(session.state, listKey, workId);
    body.append(h('span', { class: 'oe-item__also', text: gs.length ? `グループ：${gs.map((g) => g.title.trim() || g.id).join('、')}` : 'グループ：なし（「その他」に表示）' }));
  }
  li.append(body);
  li.append(h('button', { type: 'button', class: 'oe-icon-btn', 'data-act': 'item-menu', 'aria-label': `${q(title)} の操作`, title: '操作' }, h('span', { 'aria-hidden': 'true', text: '⋯' })));
  return li;
}

function itemList(ref, ids, opts = {}) {
  const ol = h('ol', { class: 'oe-items', 'data-list': ref });
  ids.forEach((id, i) => ol.append(itemRow(id, ref, i, opts)));
  return ol;
}

function renderTop() {
  const frag = document.createDocumentFragment();
  frag.append(h('div', { class: 'oe-panel__head' },
    h('h2', { class: 'oe-panel__title', text: 'トップのピックアップ' }),
    h('p', { class: 'oe-panel__note', text: 'トップページの「その他の小説」に表示する作品です（「その他の小説」と「スピンオフ」の作品から選べます）。外しても作品データは削除されません。' }),
    h('p', { class: 'oe-panel__tools' }, h('button', { type: 'button', class: 'oe-btn oe-btn--small', 'data-act': 'preview' }, '公開順を確認'))));
  const ids = session.state.homePickups;
  const box = h('div', { class: 'oe-flat' });
  box.append(h('p', { class: 'oe-count', text: `${ids.length}作品` }));
  box.append(itemList('pickups', ids));
  if (!ids.length) box.append(h('p', { class: 'oe-empty', text: 'ピックアップ作品はありません。' }));
  box.append(h('button', { type: 'button', class: 'oe-add', 'data-act': 'add-work', 'data-ref': 'pickups' }, '＋ 作品を追加'));
  frag.append(box);
  return frag;
}

/** 作品ID一覧（参照用。編集はしない）。ブラウザのページ内検索で探せるよう、全作品をそのまま並べる */
function renderIds() {
  const label = { main: '人魚と姫・本編', spinoff: '人魚と姫・スピンオフ', other: 'その他の小説' };
  const frag = document.createDocumentFragment();
  frag.append(h('div', { class: 'oe-panel__head' },
    h('h2', { class: 'oe-panel__title', text: '作品ID一覧' }),
    h('p', { class: 'oe-panel__note', text: `公開中の全${pub.idList.length}作品の作品名と作品IDです（サイトの掲載順）。ブラウザのページ内検索で探せます。GitHub Actions の「トップのおすすめを更新」「作品情報を修正」などで使います。「内容」を押すと、「作品情報を修正」で変更できる項目の現在の内容（公開中のサイトの内容）を表示します。Actions で修正した直後は、サイトへの反映が終わるまで（1〜2分）修正前の内容が表示されます。` })));
  const table = h('table', { class: 'oe-ids' },
    h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: '作品名' }), h('th', { scope: 'col', text: '作品ID' }), h('th', { scope: 'col', text: '分類' }))));
  const tbody = h('tbody');
  pub.idList.forEach((w, i) => {
    const detailId = `oe-ids-detail-${i}`;
    const detail = h('tr', { class: 'oe-ids__detail', id: detailId, hidden: true }, h('td', { colspan: '3' }, workDetail(w)));
    const toggle = h('button', {
      type: 'button', class: 'oe-btn oe-btn--small oe-ids__toggle', 'aria-expanded': 'false', 'aria-controls': detailId,
      onclick: () => {
        const open = detail.hidden;
        detail.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        toggle.textContent = open ? '内容を閉じる' : '内容';
      },
    }, '内容');
    tbody.append(h('tr', {},
      h('td', { class: 'oe-ids__title' }, h('span', { text: w.title }), toggle),
      h('td', { class: 'oe-ids__id' }, h('code', { text: w.id })),
      h('td', { class: 'oe-ids__cat', text: label[w.category] ?? w.category })), detail);
  });
  table.append(tbody);
  frag.append(pub.idList.length ? table : h('p', { class: 'oe-empty', text: '作品がありません。' }));
  return frag;
}

/** 「作品情報を修正」で変更できる項目の現在の内容（Actions の入力欄の順）。各項目はコピーして入力欄に貼れる */
function workDetail(w) {
  const dl = h('dl', { class: 'oe-detail' });
  const copyBtn = (text, name) => h('button', {
    type: 'button', class: 'oe-btn oe-btn--small oe-detail__copy', 'aria-label': `${name}をコピー`,
    onclick: async () => toast(await copyText(text) ? `${name}をコピーしました` : 'コピーできませんでした。文字を選択してコピーしてください'),
  }, 'コピー');
  const row = (name, values, { note, copy = true } = {}) => {
    const dd = h('dd');
    if (!values.length) dd.append(h('span', { class: 'oe-detail__none', text: '（未登録）' }));
    for (const v of values) {
      dd.append(h('div', { class: 'oe-detail__value' },
        v.label ? h('span', { class: 'oe-detail__label', text: v.label }) : null,
        h('span', { class: 'oe-detail__text', text: v.text }),
        copy ? copyBtn(v.text, v.label ? `${name}（${v.label}）` : name) : null));
    }
    if (note) dd.append(h('p', { class: 'oe-detail__note', text: note }));
    dl.append(h('dt', { text: name }), dd);
  };
  const tags = Array.isArray(w.tags) ? w.tags : [];
  row('タイトル', [{ text: w.title }]);
  row('一行紹介', w.tagline ? [{ text: w.tagline }] : []);
  row('タグ', tags.length ? [{ text: tags.join('、') }] : [], { note: tags.length ? '読点（、）区切りでコピーします。そのまま入力欄に貼って、足したり消したりして使えます。' : '' });
  row('表紙の画像URL', w.cover ? [{ text: w.cover }] : []);
  for (const p of pub.platforms) {
    const list = Array.isArray(w.links?.[p.id]) ? w.links[p.id] : [];
    row(`${p.name}のURL`, list.map((l) => ({ text: l.url, label: list.length > 1 ? (l.label || '') : '' })),
      { note: list.length > 1 ? `${p.name}には複数のURLが登録されているため、「作品情報を修正」では変更できません（Claude Code に依頼してください）。` : '' });
  }
  const mp = pub.platforms.find((p) => p.id === w.mainPlatform);
  row('カードのメインにする投稿サイト', [{ text: mp ? mp.name : (w.mainPlatform || '指定なし（既定：Caita）') }], { copy: false });
  return dl;
}

/**
 * 登録済みのタグ・グループを選んで「、」区切りのテキストにし、コピーする（GitHub Actions の入力やチャットでの指示に使う）。
 * 選んだ順に並べる。選択は端末に保存せず、「選択をクリア」で解除する。公開中のデータ（order.json）が対象で、編集中の下書きは含めない。
 */
function renderCopy() {
  const frag = document.createDocumentFragment();
  frag.append(h('div', { class: 'oe-panel__head' },
    h('h2', { class: 'oe-panel__title', text: 'タグ・グループのコピー' }),
    h('p', { class: 'oe-panel__note', text: '登録済みのタグ・グループを押して選ぶと、選んだ順に「、」区切りのテキストになります。GitHub Actions の入力欄やチャットでの指示に貼り付けて使えます。グループは公開中の内容です（編集中の下書きは含みません）。' })));
  // タグは作品への登録順に合わせたグループ・順番（data/tags.json の order。メインジャンル → サブジャンル → … → 朗読配信）で並べる。色は配色カテゴリ
  const cats = ['relationship', 'genre', 'tone', 'format'];
  const tagBlocks = [];
  for (const t of pub.tagList) {
    const heading = t.group || 'その他';
    let block = tagBlocks.find((b) => b.heading === heading);
    if (!block) tagBlocks.push((block = { heading, items: [] }));
    block.items.push({ value: t.name, label: t.name, cls: `tag tag--${cats.includes(t.category) ? t.category : 'other'}` });
  }
  frag.append(pickSection('tags', 'タグ', tagBlocks));
  for (const [key, name] of [['spinoffGroups', 'スピンオフのグループ'], ['otherNovelGroups', 'その他の小説のグループ']]) {
    const groups = (pub.layout[key] ?? []).filter((g) => g && g.title);
    frag.append(pickSection(key, name, [{ items: groups.map((g) => ({ value: g.title, label: g.title, badge: g.unassigned ? '自動' : '' })) }]));
  }
  return frag;
}

function pickSection(key, name, blocks) {
  const chosen = picks[key];
  const valid = new Set(blocks.flatMap((b) => b.items.map((it) => it.value)));
  // 公開データの更新で無くなったものは選択から外す
  for (let i = chosen.length - 1; i >= 0; i--) if (!valid.has(chosen[i])) chosen.splice(i, 1);
  const text = chosen.join('、');
  const sec = h('section', { class: 'oe-pick', 'aria-label': name });
  sec.append(h('h3', { class: 'oe-pick__title' }, name, h('span', { class: 'oe-pick__count', text: `${chosen.length}件選択中` })));
  if (!valid.size) sec.append(h('p', { class: 'oe-empty', text: `登録済みの${name}はありません。` }));
  for (const b of blocks) {
    if (b.heading) sec.append(h('p', { class: 'oe-pick__heading', text: b.heading }));
    const ul = h('ul', { class: 'oe-pick__list' });
    for (const it of b.items) {
      const n = chosen.indexOf(it.value);
      ul.append(h('li', {}, h('button', {
        type: 'button', class: `oe-pick__chip ${it.cls ?? 'oe-pick__chip--group'}`, 'aria-pressed': String(n >= 0),
        onclick: () => {
          const i = chosen.indexOf(it.value);
          if (i >= 0) chosen.splice(i, 1); else chosen.push(it.value);
          render();
        },
      }, n >= 0 ? h('span', { class: 'oe-pick__no', 'aria-hidden': 'true', text: String(n + 1) }) : null,
      it.label, it.badge ? h('span', { class: 'oe-pick__badge', text: it.badge }) : null)));
    }
    sec.append(ul);
  }
  sec.append(h('div', { class: 'oe-pick__out' },
    h('output', { class: 'oe-pick__text', 'aria-live': 'polite', text: text || '（未選択）' }),
    h('div', { class: 'oe-pick__btns' },
      h('button', {
        type: 'button', class: 'oe-btn oe-btn--small oe-btn--primary', disabled: !chosen.length,
        onclick: async () => toast(await copyText(text) ? `${name}（${chosen.length}件）をコピーしました` : 'コピーできませんでした。テキストを選択してコピーしてください'),
      }, 'コピー'),
      h('button', {
        type: 'button', class: 'oe-btn oe-btn--small', disabled: !chosen.length,
        onclick: () => { chosen.length = 0; render(); toast(`${name}の選択をクリアしました`); },
      }, '選択をクリア'))));
  return sec;
}

function renderLists(key) {
  const frag = document.createDocumentFragment();
  const state = session.state;
  const allIds = state[ORDER_KEY[key]];
  const res = resolveListing(state, key, pub.works);
  const unlisted = res.unassigned;
  // 「その他」が設定されていない一覧では、公開ページと同じく末尾に自動の「その他」を表示する（編集はできない）
  const groups = res.groups;
  const normal = state[key].filter((g) => !g.unassigned);
  frag.append(h('div', { class: 'oe-panel__head' },
    h('h2', { class: 'oe-panel__title', text: `${LIST_LABEL[key]}` }),
    h('p', { class: 'oe-panel__note', text: `全${allIds.length}作品・通常グループ ${normal.length}${unlisted.length ? `・どの通常グループにも入っていない作品 ${unlisted.length}` : ''}` }),
    h('p', { class: 'oe-panel__tools' },
      h('button', { type: 'button', class: 'oe-btn oe-btn--small', 'data-act': 'preview' }, '公開順を確認'),
      groups.length > 1 ? h('button', { type: 'button', class: 'oe-btn oe-btn--small', 'data-act': 'collapse-all' }, groups.every((g) => ui.collapsed[g.id]) ? 'すべて展開' : 'すべて折りたたむ') : null)));

  // 「すべて」タブの掲載順（全作品。グループの順番とは独立）
  const allBox = h('section', { class: 'oe-flat oe-all', 'aria-labelledby': `oe-all-${key}` },
    h('h3', { class: 'oe-all__title', id: `oe-all-${key}` }, '「すべて」の掲載順', h('span', { class: 'oe-unlisted__count', text: `${allIds.length}作品` })),
    h('p', { class: 'oe-unlisted__note', text: '公開ページの「すべて」タブの並び順です（全作品を1回ずつ表示）。作品をグループへドラッグすると、そのグループにも追加されます（ここからは外れません）。' }));
  allBox.append(itemList(`all:${key}`, allIds, { listKey: key }));
  if (!allIds.length) allBox.append(h('p', { class: 'oe-empty', text: '作品がありません。' }));
  frag.append(allBox);

  frag.append(h('h3', { class: 'oe-groups__title', text: 'グループ（タブ）' }));
  frag.append(h('p', { class: 'oe-unlisted__note', text: 'タブの並び順（「すべて」の次から）とグループ内の作品の順番です。1つの作品を複数のグループに入れられます。作品のないグループは公開ページにタブを表示しません。' }));
  const ol = h('ol', { class: 'oe-groups', 'data-group-list': key });
  groups.forEach((g, gi) => {
    const auto = g.unassigned;
    const ref = auto ? `unlisted:${key}` : `group:${key}:${g.id}`;
    const collapsed = !!ui.collapsed[g.id];
    const li = h('li', { class: `oe-group${collapsed ? ' is-collapsed' : ''}${auto ? ' oe-group--auto' : ''}`, 'data-group-id': g.id, 'data-ref': ref });
    if (g.implicit) li.dataset.implicit = '1';
    const bodyId = `oe-group-body-${g.id}`;
    const count = auto ? unlisted.length : g.works.length;
    li.append(h('div', { class: 'oe-group__head', 'data-drop-group': ref },
      g.implicit
        ? h('span', { class: 'oe-handle oe-handle--group oe-handle--none', 'aria-hidden': 'true' })
        : h('button', { type: 'button', class: 'oe-handle oe-handle--group', 'data-drag': 'group', 'aria-label': `グループ${groupLabel(g)}を並べ替え（ドラッグ、または上下の矢印キー）` }, h('span', { 'aria-hidden': 'true', text: '⠿' })),
      h('button', { type: 'button', class: 'oe-group__toggle', 'data-act': 'toggle', 'aria-expanded': String(!collapsed), 'aria-controls': bodyId },
        h('span', { class: 'oe-group__rank', text: `${gi + 1}.` }),
        h('span', { class: `oe-group__title${g.title.trim() ? '' : ' is-untitled'}`, text: g.title.trim() || '（グループ名なし）' }),
        auto ? h('span', { class: 'oe-group__badge', text: '自動' }) : null,
        h('span', { class: 'oe-group__count', text: `${count}作品` }),
        h('span', { class: 'oe-group__chev', 'aria-hidden': 'true', text: collapsed ? '▸' : '▾' })),
      g.implicit
        ? h('span', { class: 'oe-icon-btn oe-icon-btn--none', 'aria-hidden': 'true' })
        : h('button', { type: 'button', class: 'oe-icon-btn', 'data-act': 'group-menu', 'aria-label': `グループ${groupLabel(g)}の操作`, title: 'グループの操作' }, h('span', { 'aria-hidden': 'true', text: '⋯' }))));
    const body = h('div', { class: 'oe-group__body', id: bodyId });
    if (g.description.trim()) body.append(h('p', { class: 'oe-group__desc', text: g.description }));
    if (auto) {
      body.append(h('p', { class: 'oe-group__desc', text: `どの通常グループにも入っていない作品が、「すべて」の順で自動的に表示されます（0作品のときはタブを表示しません）。グループへドラッグすると追加でき、グループの作品をここへドラッグするとそのグループから外せます。${g.implicit ? 'このグループは自動で追加されています（名前や位置を変えたい場合は Claude Code に依頼してください）。' : ''}` }));
      body.append(itemList(ref, unlisted, { sortable: false }));
      if (!unlisted.length) body.append(h('p', { class: 'oe-empty', text: '該当する作品はありません。' }));
    } else {
      body.append(itemList(ref, g.works, { listKey: key }));
      if (!g.works.length) body.append(h('p', { class: 'oe-empty', text: '作品がありません（公開ページにはタブを表示しません）。ここへドラッグするか「作品を追加」で追加できます。' }));
      body.append(h('button', { type: 'button', class: 'oe-add', 'data-act': 'add-work', 'data-ref': ref }, '＋ 作品を追加'));
    }
    li.append(body);
    ol.append(li);
  });
  frag.append(ol);
  frag.append(h('button', { type: 'button', class: 'oe-add oe-add--group', 'data-act': 'add-group', 'data-key': key }, '＋ グループを追加'));
  return frag;
}

// ---------------------------------------------------------------- ダイアログ
let dialogOpener = null;
function openDialog({ title, body, actions = [], wide = false, sheet = false, onClose }) {
  const dlg = h('dialog', { class: `oe-dialog${wide ? ' oe-dialog--wide' : ''}${sheet ? ' oe-dialog--sheet' : ''}`, 'aria-labelledby': 'oe-dialog-title' });
  const close = h('button', { type: 'button', class: 'oe-dialog__close', 'aria-label': '閉じる' }, h('span', { 'aria-hidden': 'true', text: '×' }));
  dlg.append(h('div', { class: 'oe-dialog__head' }, h('h2', { class: 'oe-dialog__title', id: 'oe-dialog-title', text: title }), close));
  const content = h('div', { class: 'oe-dialog__body' });
  content.append(...[].concat(body).filter(Boolean));
  dlg.append(content);
  if (actions.length) dlg.append(h('div', { class: 'oe-dialog__actions' }, ...actions));
  const opener = document.activeElement;
  close.addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => {
    dlg.remove();
    if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('is-dialog-open');
    onClose?.();
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    else if (dialogOpener) { const el = document.querySelector(dialogOpener); el?.focus({ preventScroll: true }); }
  });
  document.body.append(dlg);
  document.documentElement.classList.add('is-dialog-open');
  dlg.showModal();
  return dlg;
}

function confirmDialog({ title, lines, ok = 'OK', danger = false }) {
  return new Promise((resolve) => {
    let result = false;
    const okBtn = h('button', { type: 'button', class: `oe-btn ${danger ? 'oe-btn--danger' : 'oe-btn--primary'}` }, ok);
    const cancel = h('button', { type: 'button', class: 'oe-btn' }, 'キャンセル');
    const dlg = openDialog({ title, body: lines.map((l) => h('p', { text: l })), actions: [cancel, okBtn], onClose: () => resolve(result) });
    okBtn.addEventListener('click', () => { result = true; dlg.close(); });
    cancel.addEventListener('click', () => dlg.close());
    cancel.focus();
  });
}

function messageList(items, cls) {
  return items.length ? h('ul', { class: `oe-msgs ${cls}` }, ...items.map((m) => h('li', { text: m }))) : null;
}

/** 作品の「⋯」メニュー */
function itemMenu(workId, ref) {
  const r = parseRef(ref);
  const name = titleOf(workId);
  const btns = [];
  const act = (label, fn, { danger = false, disabled = false, note } = {}) => {
    const b = h('button', { type: 'button', class: `oe-menu__btn${danger ? ' is-danger' : ''}`, disabled }, h('span', { text: label }), note ? h('small', { text: note }) : null);
    b.addEventListener('click', () => { dlg.close(); fn(); });
    btns.push(b);
  };
  if (r.kind !== 'unlisted') {
    const arr = arrayOf(session.state, ref);
    const i = arr.indexOf(workId);
    act('一つ上へ', () => moveWork(workId, ref, ref, i - 1), { disabled: i <= 0 });
    act('一つ下へ', () => moveWork(workId, ref, ref, i + 1), { disabled: i >= arr.length - 1 });
    act('先頭へ', () => moveWork(workId, ref, ref, 0), { disabled: i <= 0 });
    act('末尾へ', () => moveWork(workId, ref, ref, arr.length - 1), { disabled: i >= arr.length - 1 });
  }
  if (r.kind === 'group') {
    act('別のグループへ移動…', () => chooseGroup(workId, ref, 'move'), { note: 'このグループからは外れます' });
    act('別のグループにも追加…', () => chooseGroup(workId, ref, 'add'), { note: 'このグループにも残ります' });
    act('このグループから外す', () => removeWork(workId, ref), { danger: true, note: '作品データは削除されません（「すべて」には残ります）' });
  } else if (r.kind === 'unlisted' || r.kind === 'all') {
    act('グループに追加…', () => chooseGroup(workId, ref, 'add'), { note: r.kind === 'all' ? '「すべて」の掲載順はそのままです' : '' });
  } else if (r.kind === 'pickups') {
    act('ピックアップから外す', () => removeWork(workId, ref), { danger: true, note: '作品データは削除されません' });
  }
  const dlg = openDialog({ title: name, body: h('div', { class: 'oe-menu' }, ...btns), sheet: true });
  btns.find((b) => !b.disabled)?.focus();
}

/** 移動先・追加先のグループを選ぶ（折りたたんだグループへの移動にも使う） */
function chooseGroup(workId, fromRef, mode) {
  const r = parseRef(fromRef);
  const key = r.key;
  const groups = session.state[key].filter((g) => !g.unassigned);
  const btns = groups.filter((g) => `group:${key}:${g.id}` !== fromRef).map((g) => {
    const has = g.works.includes(workId);
    const b = h('button', { type: 'button', class: 'oe-menu__btn', disabled: has },
      h('span', { text: g.title.trim() || g.id }), h('small', { text: has ? 'すでに入っています' : `${g.works.length}作品・先頭に${mode === 'move' ? '移動' : '追加'}` }));
    b.addEventListener('click', () => {
      dlg.close();
      const to = `group:${key}:${g.id}`;
      if (mode === 'move') moveWork(workId, fromRef, to, 0); else addWork(workId, to, 0);
    });
    return b;
  });
  const dlg = openDialog({
    title: mode === 'move' ? '移動先のグループ' : '追加するグループ',
    body: [h('p', { class: 'oe-dialog__lead', text: q(titleOf(workId)) }), btns.length ? h('div', { class: 'oe-menu' }, ...btns) : h('p', { text: '選べるグループがありません。先にグループを追加してください。' })],
    sheet: true,
  });
  btns.find((b) => !b.disabled)?.focus();
}

/** トップのピックアップの作品選択で、作品の分類を添える */
const PICKUP_LABEL = { other: 'その他の小説', spinoff: 'スピンオフ' };

/** 作品の追加（公開中の作品から選ぶ。タイトル検索つき） */
function pickWork(ref) {
  const r = parseRef(ref);
  // トップのピックアップは「その他の小説」と「スピンオフ」から選べる（分類ごとに、その他の小説 → スピンオフの順）
  const categories = r.kind === 'pickups' ? PICKUP_CATEGORIES : [LIST_CATEGORY[r.key]];
  const target = arrayOf(session.state, ref);
  // 追加できる作品を先に、掲載済みの作品を後に（それぞれ登録順）
  const all = categories.flatMap((c) => pub.works.filter((w) => w.category === c));
  const candidates = [...all.filter((w) => !target.includes(w.id)), ...all.filter((w) => target.includes(w.id))];
  const input = h('input', { type: 'text', class: 'oe-input', role: 'searchbox', inputmode: 'search', placeholder: 'タイトルで絞り込む', 'aria-label': 'タイトルで絞り込む', autocomplete: 'off' });
  const list = h('ul', { class: 'oe-pick' });
  const empty = h('p', { class: 'oe-empty', hidden: true, text: '該当する作品がありません。' });
  for (const w of candidates) {
    const has = target.includes(w.id);
    let note = has ? 'すでに掲載されています' : '';
    if (r.kind === 'pickups') note = [PICKUP_LABEL[w.category], note].filter(Boolean).join('・');
    if (!has && r.kind === 'group') {
      const others = groupsContaining(session.state, r.key, w.id);
      note = others.length ? `グループ：${others.map((g) => g.title.trim() || g.id).join('、')}` : 'グループなし（「その他」に表示）';
    }
    const b = h('button', { type: 'button', class: 'oe-pick__btn', disabled: has }, thumb(w), h('span', { class: 'oe-pick__text' }, h('span', { class: 'oe-pick__title', text: w.title }), note ? h('small', { text: note }) : null));
    b.addEventListener('click', () => { dlg.close(); addWork(w.id, ref, 0); });
    list.append(h('li', { 'data-key': norm(w.title) }, b));
  }
  input.addEventListener('input', () => {
    const v = norm(input.value);
    let n = 0;
    for (const li of list.children) { const ok = !v || li.dataset.key.includes(v); li.hidden = !ok; if (ok) n++; }
    empty.hidden = n > 0;
  });
  const dlg = openDialog({
    title: `${refLabel(session.state, ref)}に作品を追加`,
    body: [h('p', { class: 'oe-dialog__lead', text: '選んだ作品は先頭に追加されます。追加後にドラッグで並べ替えられます。' }), input, candidates.length ? list : h('p', { class: 'oe-empty', text: '追加できる作品がありません。' }), empty],
    wide: true,
  });
  if (matchMedia('(pointer: fine)').matches) input.focus();
}

/** グループの追加・編集 */
function editGroup(key, groupId) {
  const g = groupId ? session.state[key].find((x) => x.id === groupId) : null;
  const titleIn = h('input', { type: 'text', class: 'oe-input', id: 'oe-g-title', value: g?.title ?? '', maxlength: 80, autocomplete: 'off' });
  const descIn = h('textarea', { class: 'oe-input oe-textarea', id: 'oe-g-desc', rows: 3, maxlength: 400 });
  descIn.value = g?.description ?? '';
  const err = h('p', { class: 'oe-field-error', hidden: true, role: 'alert' });
  const id = g?.id ?? newGroupId(key);
  const save = h('button', { type: 'button', class: 'oe-btn oe-btn--primary' }, g ? '保存' : '追加');
  const cancel = h('button', { type: 'button', class: 'oe-btn' }, 'キャンセル');
  const dlg = openDialog({
    title: g ? 'グループを編集' : 'グループを追加',
    body: [
      h('div', { class: 'oe-field' }, h('label', { for: 'oe-g-title', text: 'グループ名（タブに表示する名前・必須）' }), titleIn, h('small', { text: '作品タグとは別の情報です。名前を変えても、作品のタグや所属は変わりません。' })),
      h('div', { class: 'oe-field' }, h('label', { for: 'oe-g-desc', text: 'グループの説明（任意。タブを選んだときに控えめに表示）' }), descIn),
      h('p', { class: 'oe-field-note', text: `グループID：${id}（名前を変えてもIDは変わりません）` }),
      err,
    ],
    actions: [cancel, save],
  });
  cancel.addEventListener('click', () => dlg.close());
  save.addEventListener('click', () => {
    const title = titleIn.value.trim();
    const description = descIn.value.trim();
    if (!title) { err.textContent = 'グループ名を入力してください。'; err.hidden = false; titleIn.focus(); return; }
    dlg.close();
    if (g) {
      commit((s) => { const t = s[key].find((x) => x.id === id); t.title = title; t.description = description; }, `グループ${title ? `「${title}」` : ''}を更新しました`);
    } else {
      ui.collapsed[id] = false; saveUi();
      commit((s) => { s[key].push({ id, title, description, works: [] }); }, `グループ${title ? `「${title}」` : ''}を末尾に追加しました`);
      requestAnimationFrame(() => panel.querySelector(`[data-group-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    }
  });
  titleIn.focus();
}

async function deleteGroup(key, groupId) {
  const g = session.state[key].find((x) => x.id === groupId);
  const lose = g.works.filter((id) => groupsContaining(session.state, key, id).length === 1);
  const lines = [`${groupLabel(g)}（${g.works.length}作品）を削除します。作品データは削除されません。`];
  if (g.works.length) {
    lines.push(lose.length
      ? `このグループだけに入っている ${lose.length}作品 は、どの通常グループにも入っていない状態になり、公開ページでは「すべて」と「その他」に表示されます。`
      : '所属する作品はすべて他のグループにも入っているため、そちらはそのままです。');
    lines.push('「すべて」の掲載順は変わりません。');
  }
  if (g.works.length && !(await confirmDialog({ title: 'グループを削除', lines, ok: '削除する', danger: true }))) return;
  commit((s) => { s[key] = s[key].filter((x) => x.id !== groupId); }, `${groupLabel(g)}を削除しました${lose.length ? `（「その他」に表示される作品：${lose.length}作品）` : ''}`);
}

function groupMenu(key, groupId) {
  const arr = session.state[key];
  const i = arr.findIndex((g) => g.id === groupId);
  const g = arr[i];
  const btns = [];
  const act = (label, fn, { danger = false, disabled = false, note } = {}) => {
    const b = h('button', { type: 'button', class: `oe-menu__btn${danger ? ' is-danger' : ''}`, disabled }, h('span', { text: label }), note ? h('small', { text: note }) : null);
    b.addEventListener('click', () => { dlg.close(); fn(); });
    btns.push(b);
  };
  act('名前・説明を編集', () => editGroup(key, groupId));
  if (!g.unassigned) act('作品を追加…', () => pickWork(`group:${key}:${groupId}`));
  act('一つ上へ', () => moveGroup(key, groupId, i - 1), { disabled: i <= 0 });
  act('一つ下へ', () => moveGroup(key, groupId, i + 1), { disabled: i >= arr.length - 1 });
  if (g.unassigned) act('グループを削除', () => {}, { disabled: true, note: 'どの通常グループにも入っていない作品の表示先のため、削除できません' });
  else act('グループを削除', () => deleteGroup(key, groupId), { danger: true, note: '作品データは削除されません（「すべて」には残ります）' });
  const dlg = openDialog({ title: g.title.trim() || g.id, body: h('div', { class: 'oe-menu' }, ...btns), sheet: true });
  btns[0].focus();
}

/** 公開順の確認（簡易プレビュー） */
function preview() {
  const s = session.state;
  const body = [];
  if (ui.tab === 'top') {
    body.push(h('p', { class: 'oe-dialog__lead', text: 'トップページ「その他の小説」に、この順で表示されます。' }));
    body.push(s.homePickups.length ? h('ol', { class: 'oe-preview__list' }, ...s.homePickups.map((id) => h('li', { text: titleOf(id) }))) : h('p', { text: 'ピックアップ作品はありません（案内文が表示されます）。' }));
  } else {
    const key = ui.tab;
    const res = resolveListing(s, key, pub.works);
    body.push(h('p', { class: 'oe-dialog__lead', text: `${LIST_LABEL[key]}の一覧ページのタブと、各タブの作品の並びです（作品のないグループのタブは表示されません）。作品検索の結果は「すべて」の順番で並びます。` }));
    body.push(h('p', { class: 'oe-preview__tabs', text: `タブ：${['すべて', ...res.visible.map((g) => g.title.trim() || g.id)].join(' ／ ')}` }));
    for (const g of [{ title: 'すべて', description: '', works: res.all }, ...res.visible]) {
      body.push(h('h3', { class: 'oe-preview__group', text: `${g.title.trim() || g.id}（${g.works.length}作品）` }));
      if (g.description.trim()) body.push(h('p', { class: 'oe-preview__desc', text: g.description }));
      body.push(g.works.length ? h('ol', { class: 'oe-preview__list' }, ...g.works.map((id) => h('li', { text: titleOf(id) }))) : h('p', { text: '作品はありません。' }));
    }
    const hidden = res.groups.filter((g) => !g.works.length);
    if (hidden.length) body.push(h('p', { class: 'oe-preview__desc', text: `作品がないため表示されないグループ：${hidden.map((g) => g.title.trim() || g.id).join('、')}` }));
    if (res.unassigned.length) body.push(h('p', { class: 'oe-preview__warn', text: `どの通常グループにも入っていない作品（「その他」に表示）：${res.unassigned.map((id) => q(titleOf(id))).join('、')}` }));
  }
  openDialog({ title: '公開順の確認', body, wide: true });
}

// ---------------------------------------------------------------- JSON 出力・読み込み・リセット
function exportFileName(d) {
  return `zovel-order-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.json`;
}

function exportJson(order = session.state, { base = session } = {}) {
  const now = new Date();
  const data = buildExport(order, { baseRevision: base.revision, baseOrder: base.baseOrder, works: pub.works, exportedAt: now.toISOString() });
  return { text: JSON.stringify(data, null, 2) + '\n', name: exportFileName(now) };
}

function download(text, name) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function copyText(text) {
  try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; } } catch { /* 下の方法を試す */ }
  const ta = h('textarea', { readonly: true, style: 'position:fixed;top:0;left:0;opacity:0' });
  ta.value = text;
  (document.querySelector('dialog[open]') || document.body).append(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

function openExport() {
  const order = normalizeOrder(session.state);
  const { errors, warnings } = validateOrder(order, pub.works);
  const body = [];
  if (errors.length) {
    body.push(h('p', { class: 'oe-msgs-title is-error', text: `問題が ${errors.length}件 あるため、JSONを出力できません。次の項目を修正してください。` }));
    body.push(messageList(errors, 'is-error'));
  } else {
    body.push(h('p', { class: 'oe-dialog__lead', text: '編集した掲載順を JSON として出力します。出力しただけでは公開サイトは変わりません。ファイルを保存するかコピーして、Claude Code に「掲載順を反映して」と渡してください。' }));
    if (!dirty()) body.push(h('p', { class: 'oe-msgs-title', text: '公開中の掲載順から変更はありません。' }));
  }
  if (warnings.length) {
    body.push(h('p', { class: 'oe-msgs-title', text: '確認事項（出力はできます）' }));
    body.push(messageList(warnings, 'is-warning'));
  }
  const result = h('p', { class: 'oe-export-result', role: 'status' });
  body.push(result);
  const actions = [];
  if (!errors.length) {
    const dl = h('button', { type: 'button', class: 'oe-btn oe-btn--primary' }, 'JSONファイルをダウンロード');
    const cp = h('button', { type: 'button', class: 'oe-btn oe-btn--primary' }, 'クリップボードにコピー');
    dl.addEventListener('click', () => {
      const { text, name } = exportJson();
      download(text, name);
      result.textContent = `「${name}」を出力しました。公開サイトへの反映は Claude Code に依頼してください。`;
      lastExported(name);
    });
    cp.addEventListener('click', async () => {
      const { text, name } = exportJson();
      if (await copyText(text)) {
        result.textContent = 'JSONをクリップボードにコピーしました。Claude Code に貼り付けて渡してください。';
        lastExported('クリップボード');
      } else {
        result.textContent = '自動でコピーできませんでした。下の内容をすべて選択してコピーしてください。';
        const ta = h('textarea', { class: 'oe-input oe-textarea oe-textarea--code', readonly: true, rows: 8, 'aria-label': `JSON（${name}）` });
        ta.value = text;
        result.after(ta);
        ta.focus(); ta.select();
      }
    });
    actions.push(cp, dl);
  }
  openDialog({ title: 'JSON出力', body, actions, wide: true });
}

function lastExported(where) {
  statusSub.textContent = `JSONを出力しました（${where}・${fmtTime(new Date().toISOString())}）。公開サイトにはまだ反映されていません。`;
}

function openImport() {
  const file = h('input', { type: 'file', accept: 'application/json,.json', class: 'oe-file', id: 'oe-import-file' });
  const ta = h('textarea', { class: 'oe-input oe-textarea oe-textarea--code', id: 'oe-import-text', rows: 6, placeholder: 'ここにJSONを貼り付けることもできます', spellcheck: 'false' });
  const out = h('div', { class: 'oe-import-out', role: 'status' });
  const go = h('button', { type: 'button', class: 'oe-btn oe-btn--primary' }, '内容を確認');
  const cancel = h('button', { type: 'button', class: 'oe-btn' }, 'キャンセル');
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { out.replaceChildren(h('p', { class: 'oe-msgs-title is-error', text: 'ファイルが大きすぎます（2MBまで）。' })); return; }
    ta.value = await f.text();
    check();
  });
  let pending = null;
  const check = () => {
    pending = null;
    go.textContent = '内容を確認';
    const { data, errors } = parseExport(ta.value);
    if (errors.length) { out.replaceChildren(h('p', { class: 'oe-msgs-title is-error', text: '読み込めません。' }), messageList(errors, 'is-error')); return; }
    // JSON そのものの重複・分類の混在（公開データに合わせる前の状態）を確認する
    const raw = normalizeOrder(data);
    const structural = structureErrors(raw, pub.works);
    if (structural.length) { out.replaceChildren(h('p', { class: 'oe-msgs-title is-error', text: 'このJSONには問題があるため読み込めません。' }), messageList(structural, 'is-error')); return; }
    const rb = rebaseOrder(raw, { knownWorks: data.knownWorks, baseOrder: data.baseOrder }, pub.works, pub.layout);
    const v = validateOrder(rb.order, pub.works);
    const nodes = [h('p', { class: 'oe-msgs-title', text: `出力日時：${fmtTime(data.exportedAt) || '不明'}／編集元：${data.baseRevision || '不明'}${data.baseRevision === pub.revision ? '（現在の公開データと同じ）' : '（現在の公開データとは異なります）'}` })];
    if (rb.newWorks.length) nodes.push(h('p', { class: 'oe-msgs-title', text: `このJSONの出力後に登録された作品：${rb.newWorks.map((id) => q(titleOf(id))).join('、')}` }));
    if (rb.conflicts.length) nodes.push(h('p', { class: 'oe-msgs-title is-error', text: '確認が必要な点' }), messageList(rb.conflicts, 'is-error'));
    if (rb.notes.length) nodes.push(h('p', { class: 'oe-msgs-title', text: '公開データに合わせて調整した点' }), messageList(rb.notes, 'is-warning'));
    if (v.errors.length) nodes.push(h('p', { class: 'oe-msgs-title is-error', text: '読み込んだ後に修正が必要な点（JSON出力前に直してください）' }), messageList(v.errors, 'is-error'));
    nodes.push(h('p', { text: '読み込むと、今の編集内容は置き換わります（「取り消し」で戻せます）。作品データは変わりません。' }));
    out.replaceChildren(...nodes);
    pending = rb.order;
    go.textContent = 'この内容で読み込む';
  };
  go.addEventListener('click', () => {
    if (!pending) { check(); return; }
    const order = pending;
    dlg.close();
    session.revision = pub.revision;
    session.knownWorks = pub.works.map((w) => w.id);
    session.baseOrder = clone(pub.layout);
    commit((s) => { Object.assign(s, clone(order)); }, 'JSONを読み込みました（この端末で編集中の内容として保存しました）');
  });
  ta.addEventListener('input', () => { pending = null; go.textContent = '内容を確認'; });
  cancel.addEventListener('click', () => dlg.close());
  const dlg = openDialog({
    title: 'JSONの読み込み',
    body: [
      h('p', { class: 'oe-dialog__lead', text: '以前このツールで出力したJSONを読み込んで、編集を再開できます。読み込んだJSONに含まれていない新しい作品も消えません。' }),
      h('div', { class: 'oe-field' }, h('label', { for: 'oe-import-file', text: 'JSONファイルを選ぶ' }), file),
      h('div', { class: 'oe-field' }, h('label', { for: 'oe-import-text', text: 'またはJSONを貼り付け' }), ta),
      out,
    ],
    actions: [cancel, go],
    wide: true,
  });
}

async function resetAll() {
  const ok = await confirmDialog({
    title: '公開中の掲載順にリセット',
    lines: ['編集中の変更をすべて破棄し、現在公開されている掲載順に戻します。', '必要なら先に「JSON出力」で保存してください。（リセットは「取り消し」で元に戻せます）'],
    ok: 'リセットする', danger: true,
  });
  if (!ok) return;
  session.revision = pub.revision;
  session.knownWorks = pub.works.map((w) => w.id);
  session.baseOrder = clone(pub.layout);
  if (!commit((s) => { Object.assign(s, clone(pub.layout)); }, '公開中の掲載順にリセットしました')) { persist(); render(); }
}

/** 編集中に公開データが更新されていた場合の選択 */
function resolveUpdate(draft) {
  const rb = rebaseOrder(draft.state, { knownWorks: draft.knownWorks, baseOrder: draft.baseOrder }, pub.works, pub.layout);
  const body = [
    h('p', { class: 'oe-dialog__lead', text: `この端末に保存されている編集内容（${fmtTime(draft.savedAt) || '日時不明'}）は、編集を始めた後に公開データが更新されています（作品の追加など）。古い編集内容をそのまま使うことはしません。どうするか選んでください。` }),
  ];
  if (rb.newWorks.length) body.push(h('p', { class: 'oe-msgs-title', text: `新しく登録された作品：${rb.newWorks.map((id) => q(titleOf(id))).join('、')}` }));
  if (rb.conflicts.length) body.push(h('p', { class: 'oe-msgs-title is-error', text: '確認が必要な点' }), messageList(rb.conflicts, 'is-error'));
  if (rb.notes.length) body.push(h('p', { class: 'oe-msgs-title', text: '再適用するときに調整される点' }), messageList(rb.notes, 'is-warning'));
  const reapply = h('button', { type: 'button', class: 'oe-btn oe-btn--primary' }, '新しい公開データに再適用する');
  const discard = h('button', { type: 'button', class: 'oe-btn oe-btn--danger' }, '編集内容を破棄して公開中の掲載順を読み込む');
  const save = h('button', { type: 'button', class: 'oe-btn' }, '古い編集内容をJSONで保存');
  let chosen = false;
  const dlg = openDialog({
    title: '公開データが更新されています',
    body: [...body, h('p', { text: '「再適用」では、新しい作品は公開中の位置（新作はグループの先頭）に入り、あなたが並べた順番はそのまま保たれます。' })],
    actions: [save, discard, reapply],
    wide: true,
    onClose: () => {
      if (chosen) return;
      // 選ばずに閉じた場合も古い内容は適用せず、公開中の掲載順で開く（下書きは保存したまま）
      session = freshSession();
      render();
      statusMain.textContent = '公開データが更新されています（保存されていた編集内容はまだ適用していません）';
      statusSub.textContent = 'ページを再読み込みすると、もう一度選べます。';
    },
  });
  dlg.addEventListener('cancel', (e) => e.preventDefault());
  reapply.addEventListener('click', () => {
    chosen = true;
    session = { revision: pub.revision, knownWorks: pub.works.map((w) => w.id), baseOrder: clone(pub.layout), state: rb.order, savedAt: null };
    undoStack = []; redoStack = [];
    persist(); dlg.close(); render();
    toast('編集内容を新しい公開データに再適用しました。内容を確認してください');
  });
  discard.addEventListener('click', () => {
    chosen = true;
    session = freshSession();
    undoStack = [JSON.stringify(normalizeOrder(rb.order))]; redoStack = [];
    persist(); dlg.close(); render();
    toast('公開中の掲載順を読み込みました（「取り消し」で破棄前の内容に戻せます）');
  });
  save.addEventListener('click', () => {
    const { text, name } = exportJson(draft.state, { base: draft });
    download(text, name);
    toast(`「${name}」を保存しました`);
  });
}

// ---------------------------------------------------------------- ドラッグ＆ドロップ（Pointer Events）
let drag = null;
const EDGE = 72; // 自動スクロールを始める画面端からの距離(px)

function toolbarHeight() { return document.querySelector('.oe-toolbar')?.getBoundingClientRect().height ?? 0; }
function headerHeight() { return document.querySelector('.oe-header')?.getBoundingClientRect().height ?? 0; }

function startDrag(e, handle) {
  const kind = handle.dataset.drag;
  const el = handle.closest(kind === 'group' ? '.oe-group' : '.oe-item');
  if (!el) return;
  e.preventDefault();
  window.getSelection()?.removeAllRanges();
  try { handle.setPointerCapture(e.pointerId); } catch { /* 非対応でも続行 */ }
  const list = el.parentElement;
  const rect = el.getBoundingClientRect();
  if (kind === 'group') document.body.classList.add('oe-dragging-groups');
  const ghostSrc = kind === 'group' ? el.querySelector('.oe-group__head') : el;
  const ghost = ghostSrc.cloneNode(true);
  ghost.classList.add('oe-ghost');
  if (kind === 'group') ghost.classList.add('oe-ghost--group');
  ghost.removeAttribute('id');
  ghost.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  ghost.style.width = `${rect.width}px`;
  document.body.append(ghost);
  el.classList.add('is-placeholder');
  // グループ移動中は中身を畳むので、つかんだグループが指の位置に来るようにスクロールを合わせる
  if (kind === 'group') {
    const r2 = el.getBoundingClientRect();
    window.scrollBy(0, r2.top - rect.top - (e.clientY - rect.top) + 22);
  }
  const grabOffset = kind === 'group' ? 22 : e.clientY - rect.top;
  drag = {
    kind, el, handle, pointerId: e.pointerId, ghost, grabOffset, left: rect.left,
    origin: { list, next: el.nextElementSibling },
    fromRef: kind === 'item' ? list.dataset.list : null,
    workId: el.dataset.workId,
    x: e.clientX, y: e.clientY, startY: e.clientY, armed: false, target: null, raf: 0, lastTime: performance.now(),
  };
  document.body.classList.add('oe-dragging');
  positionGhost();
  drag.raf = requestAnimationFrame(tick);
}

function positionGhost() {
  drag.ghost.style.transform = `translate(${drag.left}px, ${drag.y - drag.grabOffset}px)`;
}

function tick(now) {
  if (!drag) return;
  const dt = Math.min(48, now - drag.lastTime);
  drag.lastTime = now;
  // 画面の上下端に近づいたら自動スクロール（下端は操作バーの上から）
  const top = headerHeight() + EDGE;
  const bottom = window.innerHeight - toolbarHeight() - EDGE;
  let v = 0;
  if (drag.y < top) v = -Math.min(1, (top - drag.y) / EDGE);
  else if (drag.y > bottom) v = Math.min(1, (drag.y - bottom) / EDGE);
  // 画面端の近くでつかんだ直後に勝手にスクロールしないよう、一度端から離れるか、端に向かって動かしてから始める
  if (!drag.armed && (v === 0 || (v < 0 ? drag.startY - drag.y : drag.y - drag.startY) > 24)) drag.armed = v === 0 ? 'out' : true;
  if (drag.armed === 'out' && v !== 0) drag.armed = true;
  if (drag.armed !== true) v = 0;
  // 端に近いほど速く（px/ms）。長い一覧でも移動しやすいよう最低速度を持たせる
  if (v) window.scrollBy(0, Math.sign(v) * (0.35 + 1.25 * Math.abs(v) ** 1.5) * dt);
  hitTest();
  drag.raf = requestAnimationFrame(tick);
}

function restoreOrigin() {
  const { list, next } = drag.origin;
  if (drag.el.parentElement !== list || drag.el.nextElementSibling !== next) list.insertBefore(drag.el, next);
}

function setTarget(t) {
  if (drag.target?.highlight && drag.target.highlight !== t?.highlight) drag.target.highlight.classList.remove('is-drop-target', 'is-drop-invalid');
  drag.target = t;
  if (t?.highlight) {
    t.highlight.classList.toggle('is-drop-target', !!t.valid);
    t.highlight.classList.toggle('is-drop-invalid', !t.valid);
  }
  drag.ghost.classList.toggle('is-invalid', !!t && !t.valid);
}

function insertByY(list, selector) {
  const items = [...list.querySelectorAll(`:scope > ${selector}`)].filter((n) => n !== drag.el);
  const before = items.find((n) => { const r = n.getBoundingClientRect(); return drag.y < r.top + r.height / 2; }) ?? null;
  if (drag.el.parentElement !== list || drag.el.nextElementSibling !== before) list.insertBefore(drag.el, before);
}

function hitTest() {
  drag.ghost.style.visibility = 'hidden';
  const hit = document.elementFromPoint(Math.min(Math.max(drag.x, 1), window.innerWidth - 2), drag.y);
  drag.ghost.style.visibility = '';
  positionGhost();
  if (drag.kind === 'group') {
    const list = drag.origin.list;
    insertByY(list, '.oe-group');
    return setTarget({ valid: true });
  }
  if (!hit || !panel.contains(hit)) { restoreOrigin(); return setTarget(null); }
  // 折りたたんだグループの見出しの上：そのグループの先頭へ
  const head = hit.closest('[data-drop-group]');
  if (head && head.closest('.oe-group')?.classList.contains('is-collapsed')) {
    const ref = head.dataset.dropGroup;
    restoreOrigin();
    const dup = ref !== drag.fromRef && !!arrayOf(session.state, ref)?.includes(drag.workId);
    if (ref === drag.fromRef) return setTarget({ ref, valid: true, noop: true });
    if (parseRef(ref).kind === 'unlisted' && parseRef(drag.fromRef).kind !== 'group') return setTarget({ ref, valid: false, reason: 'unlisted', highlight: head.closest('.oe-group') });
    return setTarget({ ref, index: 0, collapsed: true, valid: !dup, reason: dup ? 'dup' : null, highlight: head.closest('.oe-group') });
  }
  let list = hit.closest('.oe-items');
  if (!list) {
    // グループの余白（説明文・追加ボタンなど）の上なら、そのグループの一覧として扱う
    const g = hit.closest('.oe-group:not(.is-collapsed)');
    const flat = hit.closest('.oe-flat');
    list = g?.querySelector('.oe-items') ?? flat?.querySelector('.oe-items') ?? null;
  }
  if (!list) { restoreOrigin(); return setTarget(null); }
  const ref = list.dataset.list;
  const to = parseRef(ref);
  const from = parseRef(drag.fromRef);
  const zone = list.closest('.oe-group, .oe-flat');
  // 「その他」同士の並べ替えはしない（「すべて」の順で自動表示）。トップと一覧の間、別の一覧の間は行き来しない
  if (to.kind === 'unlisted' && from.kind === 'unlisted') { restoreOrigin(); return setTarget({ ref, valid: true, noop: true }); }
  if ((to.kind === 'pickups') !== (from.kind === 'pickups') || (to.key !== from.key && to.kind !== 'pickups')) { restoreOrigin(); return setTarget(null); }
  // 「すべて」へは他から入れない（全作品が入っている）。「その他」へは通常グループからだけ（グループから外す）
  if (to.kind === 'all' && from.kind !== 'all') { restoreOrigin(); return setTarget({ ref, valid: false, highlight: zone, reason: 'all' }); }
  if (to.kind === 'unlisted' && from.kind !== 'group') { restoreOrigin(); return setTarget({ ref, valid: false, highlight: zone, reason: 'unlisted' }); }
  if (ref !== drag.fromRef && to.kind === 'group' && arrayOf(session.state, ref)?.includes(drag.workId)) {
    restoreOrigin();
    return setTarget({ ref, valid: false, highlight: zone, reason: 'dup' });
  }
  if (to.kind === 'unlisted') {
    restoreOrigin();
    return setTarget({ ref, index: 0, valid: true, highlight: zone });
  }
  insertByY(list, '.oe-item');
  return setTarget({ ref, valid: true, highlight: ref === drag.fromRef ? null : zone });
}

function endDrag(cancelled) {
  if (!drag) return;
  cancelAnimationFrame(drag.raf);
  const d = drag;
  drag = null;
  try { d.handle.releasePointerCapture(d.pointerId); } catch { /* 無視 */ }
  d.ghost.remove();
  document.body.classList.remove('oe-dragging', 'oe-dragging-groups');
  if (d.target?.highlight) d.target.highlight.classList.remove('is-drop-target', 'is-drop-invalid');
  d.el.classList.remove('is-placeholder');
  const t = d.target;
  const refocus = (sel) => requestAnimationFrame(() => panel.querySelector(sel)?.focus({ preventScroll: true }));
  if (cancelled || !t || !t.valid) {
    // 無効な場所：元に戻す
    const { list, next } = d.origin;
    list.insertBefore(d.el, next);
    if (t && t.reason === 'dup') toast(`${q(titleOf(d.workId))} はすでにそのグループに入っています（元の位置はそのままです）`);
    else if (t && t.reason === 'all') toast('「すべて」には全作品が入っています。「すべて」の並べ替えは「すべて」の中で行ってください');
    else if (t && t.reason === 'unlisted') toast('「その他」には、どの通常グループにも入っていない作品が自動で表示されます（ここへは追加できません）');
    else if (!cancelled && !t) toast('ここには移動できません。元の位置に戻しました');
    return;
  }
  if (t.noop) { render(); return; }
  if (d.kind === 'group') {
    const key = d.origin.list.dataset.groupList;
    const index = [...d.origin.list.children].indexOf(d.el);
    const before = session.state[key].findIndex((g) => g.id === d.el.dataset.groupId);
    if (index !== before) moveGroup(key, d.el.dataset.groupId, index); else render();
    refocus(`[data-group-id="${CSS.escape(d.el.dataset.groupId)}"] .oe-handle--group`);
    return;
  }
  const index = t.collapsed || parseRef(t.ref).kind === 'unlisted' ? t.index : [...d.el.parentElement.children].indexOf(d.el);
  const sameSpot = t.ref === d.fromRef && arrayOf(session.state, t.ref)?.indexOf(d.workId) === index;
  if (sameSpot) { render(); return; }
  moveWork(d.workId, d.fromRef, t.ref, index);
  if (parseRef(t.ref).kind !== 'unlisted') refocus(`[data-list="${CSS.escape(t.ref)}"] > .oe-item[data-work-id="${CSS.escape(d.workId)}"] .oe-handle`);
}

document.addEventListener('pointerdown', (e) => {
  const handle = e.target.closest('[data-drag]');
  if (!handle || drag || !session || !panel.contains(handle)) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  startDrag(e, handle);
});
document.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.pointerId) return;
  e.preventDefault();
  drag.x = e.clientX;
  drag.y = e.clientY;
}, { passive: false });
document.addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.pointerId) endDrag(false); });
document.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.pointerId) endDrag(true); });
document.addEventListener('keydown', (e) => { if (drag && e.key === 'Escape') endDrag(true); });
// ドラッグ中にタッチでページがスクロールしないように（ハンドルには touch-action: none も指定）
document.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => { if (e.target.closest?.('[data-drag]')) e.preventDefault(); });

// ---------------------------------------------------------------- 選択した作品のキーボード移動
// 作品の行（タイトル・表紙など、ボタン以外の部分）をクリックすると選択状態になり、↑↓キーで1つずつ移動できる。
// Home / End で先頭・末尾へ。Esc・もう一度クリック・一覧の外のクリックで選択を解除する。
const selectedEl = () => (selected
  ? panel.querySelector(`[data-list="${CSS.escape(selected.ref)}"] > .oe-item[data-work-id="${CSS.escape(selected.workId)}"]`)
  : null);

function applySelection() {
  for (const el of panel.querySelectorAll('.oe-item.is-selected')) { el.classList.remove('is-selected'); el.removeAttribute('aria-current'); }
  const el = selectedEl();
  if (!el) { selected = null; return; }
  el.classList.add('is-selected');
  el.setAttribute('aria-current', 'true');
}

function selectItem(li) {
  const ref = li.parentElement.dataset.list;
  const workId = li.dataset.workId;
  if (selected && selected.ref === ref && selected.workId === workId) { selected = null; applySelection(); return; }
  selected = { ref, workId };
  applySelection();
  if (parseRef(ref).kind === 'unlisted') toast(`${q(titleOf(workId))} を選択しました（「その他」は自動表示のため並べ替えできません）`);
  else toast(`${q(titleOf(workId))} を選択しました。↑↓キーで移動できます（Home・Endで先頭・末尾、Escで選択解除）`);
}

panel.addEventListener('click', (e) => {
  if (drag) return;
  const li = e.target.closest('.oe-item');
  // ボタン（ハンドル・⋯）の上のクリックは各ボタンの操作のみ
  if (li && !e.target.closest('button, a, input, textarea')) { selectItem(li); return; }
  if (!li && selected) { selected = null; applySelection(); }
});

document.addEventListener('keydown', (e) => {
  if (!selected || e.defaultPrevented || drag || e.altKey || e.ctrlKey || e.metaKey) return;
  if (document.querySelector('dialog[open]') || e.target.closest?.('input, textarea, select')) return;
  if (e.key === 'Escape') { selected = null; applySelection(); return; }
  if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
  const { ref, workId } = selected;
  const arr = arrayOf(session.state, ref);
  if (!arr || !selectedEl()) { selected = null; applySelection(); return; }
  e.preventDefault();
  const i = arr.indexOf(workId);
  const j = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : e.key === 'Home' ? 0 : arr.length - 1;
  if (i < 0 || j < 0 || j >= arr.length || j === i) return;
  moveWork(workId, ref, ref, j);
  selectedEl()?.scrollIntoView({ block: 'nearest' });
});

// ハンドルのキーボード操作：上下の矢印キーで1つずつ移動
panel.addEventListener('keydown', (e) => {
  const handle = e.target.closest('[data-drag]');
  if (!handle || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  const delta = e.key === 'ArrowUp' ? -1 : 1;
  if (handle.dataset.drag === 'group') {
    const g = handle.closest('.oe-group');
    const key = g.parentElement.dataset.groupList;
    const i = session.state[key].findIndex((x) => x.id === g.dataset.groupId);
    const j = i + delta;
    if (j < 0 || j >= session.state[key].length) return;
    moveGroup(key, g.dataset.groupId, j);
    panel.querySelector(`[data-group-id="${CSS.escape(g.dataset.groupId)}"] .oe-handle--group`)?.focus();
  } else {
    const li = handle.closest('.oe-item');
    const ref = li.parentElement.dataset.list;
    if (parseRef(ref).kind === 'unlisted') return;
    const arr = arrayOf(session.state, ref);
    const j = arr.indexOf(li.dataset.workId) + delta;
    if (j < 0 || j >= arr.length) return;
    moveWork(li.dataset.workId, ref, ref, j);
    panel.querySelector(`[data-list="${CSS.escape(ref)}"] > .oe-item[data-work-id="${CSS.escape(li.dataset.workId)}"] .oe-handle`)?.focus();
  }
});

// ---------------------------------------------------------------- クリック操作
panel.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  const group = b.closest('.oe-group');
  const key = group?.parentElement.dataset.groupList ?? ui.tab;
  if (act === 'item-menu') {
    const li = b.closest('.oe-item');
    itemMenu(li.dataset.workId, li.parentElement.dataset.list);
  } else if (act === 'toggle') {
    const id = group.dataset.groupId;
    ui.collapsed[id] = !ui.collapsed[id];
    saveUi(); render();
    panel.querySelector(`[data-group-id="${CSS.escape(id)}"] .oe-group__toggle`)?.focus({ preventScroll: true });
  } else if (act === 'collapse-all') {
    const groups = resolveListing(session.state, key, pub.works).groups;
    const all = groups.every((g) => ui.collapsed[g.id]);
    for (const g of groups) ui.collapsed[g.id] = !all;
    saveUi(); render();
  } else if (act === 'group-menu') groupMenu(key, group.dataset.groupId);
  else if (act === 'add-work') pickWork(b.dataset.ref);
  else if (act === 'add-group') editGroup(b.dataset.key);
  else if (act === 'preview') preview();
});

document.querySelector('.oe-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-oe-tab]');
  if (!b || !session) return;
  ui.tab = b.dataset.oeTab; saveUi(); render();
});
document.querySelector('.oe-tabs').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const tabs = [...document.querySelectorAll('[data-oe-tab]')];
  const i = tabs.findIndex((t) => t.dataset.oeTab === ui.tab);
  const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
  ui.tab = next.dataset.oeTab; saveUi(); render(); next.focus();
});

cmdButtons.undo.addEventListener('click', undo);
cmdButtons.redo.addEventListener('click', redo);
cmdButtons.reset.addEventListener('click', resetAll);
cmdButtons.import.addEventListener('click', openImport);
cmdButtons.export.addEventListener('click', openExport);
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || e.target.closest?.('input, textarea')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
});

// 開いている間に公開データが更新されたら知らせる（タブに戻ったときに確認）
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !pub || document.querySelector('dialog[open]')) return;
  try {
    const next = await fetchPublic();
    if (next.revision === pub.revision) return;
    const draft = { ...session, savedAt: session.savedAt || new Date().toISOString() };
    pub = next;
    if (sameOrder(draft.state, draft.baseOrder)) { session = freshSession(); undoStack = []; redoStack = []; persist(); render(); toast('公開データが更新されたため、最新の掲載順を読み込みました'); }
    else resolveUpdate(draft);
  } catch { /* 取得できなければ何もしない */ }
});

// ---------------------------------------------------------------- 起動
(async () => {
  if (!['top', ...LIST_KEYS, 'ids', 'copy'].includes(ui.tab)) ui.tab = 'top';
  try {
    pub = await fetchPublic();
  } catch (err) {
    statusMain.textContent = '公開中の掲載順を読み込めませんでした。';
    statusSub.textContent = `通信状態を確認して、ページを再読み込みしてください。（${err.message}）`;
    statusBox.classList.add('is-error');
    return;
  }
  const draft = readDraft();
  if (draft && draft.revision === pub.revision) {
    session = { revision: draft.revision, knownWorks: draft.knownWorks, baseOrder: draft.baseOrder, state: draft.state, savedAt: draft.savedAt };
    render();
    if (dirty()) toast(`この端末に保存されていた編集内容（${fmtTime(draft.savedAt)}）を復元しました`);
  } else if (draft) {
    session = freshSession();
    render();
    resolveUpdate(draft);
  } else {
    session = freshSession();
    render();
  }
})();
