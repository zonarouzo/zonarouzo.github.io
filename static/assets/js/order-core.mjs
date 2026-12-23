// ZOvel 掲載順マネージャーの共通ロジック（ブラウザと Node.js の両方で使う ES モジュール）。
//   - ブラウザ：static/assets/js/order-editor.js（管理ツール tools/order-editor/）
//   - Node.js ：scripts/apply-order.mjs（出力された JSON を data/layout.json に反映）・ビルド時の公開データ生成
// 扱うのは掲載順とグループ構成（layout.json の homePickups / spinoffOrder / spinoffGroups / otherNovelOrder / otherNovelGroups）だけ。
// 作品情報（タイトル・タグ・URL など）はここでは一切変更しない。
//
// 一覧ページ（スピンオフ・その他の小説）のデータ構造：
//   - *Order  … 「すべて」タブの掲載順（そのページの全作品。作者が指定）
//   - *Groups … グループ（タブ）の掲載順。各グループは固有の id・title（タブ名）・任意の description と、
//               所属作品の ID と掲載順（works）を持つ。1つの作品が複数のグループに所属できる。
//               "unassigned": true のグループ（「その他」）は works を持たず、通常グループに入っていない作品を自動で表示する。
// グループと作品タグは独立した情報（タグからグループや所属を決めない）。

export const SCHEMA_VERSION = 2;
export const TOOL_NAME = 'ZOvel 掲載順マネージャー';

/** 編集対象の一覧と、そこに掲載できる作品の分類 */
export const LIST_KEYS = ['spinoffGroups', 'otherNovelGroups'];
export const LIST_CATEGORY = { spinoffGroups: 'spinoff', otherNovelGroups: 'other' };
export const LIST_LABEL = { spinoffGroups: 'スピンオフ', otherNovelGroups: 'その他の小説' };
/** 各一覧の「すべて」タブの掲載順を持つキー */
export const ORDER_KEY = { spinoffGroups: 'spinoffOrder', otherNovelGroups: 'otherNovelOrder' };
/** 「その他」グループ（未分類作品の自動収容先）が設定されていない場合に使う既定値 */
export const UNASSIGNED_DEFAULT = { id: 'others', title: 'その他' };
/** トップのピックアップに掲載できる分類（その他の小説・スピンオフ。本編はトップのメイン連載カードで紹介するため対象外） */
export const PICKUP_CATEGORIES = ['other', 'spinoff'];

export const ID_RE = /^[a-z0-9][a-z0-9-]*$/;

const str = (v) => (typeof v === 'string' ? v : '');
const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);

/** 掲載順データを比較・出力しやすい形にそろえる（未知のキーは捨てる。順序は変えない） */
export function normalizeOrder(src) {
  const o = isObj(src) ? src : {};
  const ids = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []);
  const out = { homePickups: ids(o.homePickups) };
  for (const key of LIST_KEYS) {
    out[ORDER_KEY[key]] = ids(o[ORDER_KEY[key]]);
    out[key] = (Array.isArray(o[key]) ? o[key] : []).filter(isObj).map((g) => ({
      id: str(g.id),
      title: str(g.title),
      description: str(g.description),
      unassigned: g.unassigned === true,
      works: g.unassigned === true ? [] : ids(g.works),
    }));
  }
  return out;
}

export const sameOrder = (a, b) => JSON.stringify(normalizeOrder(a)) === JSON.stringify(normalizeOrder(b));

/** 公開データの識別情報の元になる文字列（作品の ID・分類と掲載順。作品情報の文言の修正では変わらない） */
export function revisionSource(works, layout) {
  const list = works.map((w) => [w.id, w.category]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return JSON.stringify({ works: list, order: normalizeOrder(layout) });
}

/** 分類ごとに、どの通常グループにも入っていない作品（「すべて」の掲載順。公開ページでは「その他」に自動で表示される） */
export function unlistedWorks(order, works) {
  const out = {};
  for (const key of LIST_KEYS) out[key] = resolveListing(order, key, works).unassigned;
  return out;
}

/**
 * 一覧ページの表示内容を決める（ビルド・管理ツールで共通）。
 * - all：「すべて」の作品（*Order の順。重複・存在しない作品・別の分類の作品は除く。
 *        掲載順に入っていない作品は末尾に登録順で加え、missing として返す）
 * - groups：グループ（作者指定の順）。works はそのグループの作品（作者指定の順）。
 *        「その他」（unassigned）は、通常グループに入っていない作品を「すべて」の順で持つ。
 *        設定されていなければ末尾に既定の「その他」を加える（implicit: true）
 * - visible：作品が1件以上あるグループ（公開ページのタブ。「すべて」は別に常に表示する）
 * @param order  normalizeOrder 済み、または layout.json そのもの
 */
export function resolveListing(order, key, works) {
  const n = normalizeOrder(order);
  const pool = works.filter((w) => w.category === LIST_CATEGORY[key]).map((w) => w.id);
  const ok = new Set(pool);
  const all = [];
  for (const id of n[ORDER_KEY[key]]) if (ok.has(id) && !all.includes(id)) all.push(id);
  const missing = pool.filter((id) => !all.includes(id));
  all.push(...missing);
  const assigned = new Set();
  const groups = [];
  let un = null;
  for (const g of n[key]) {
    if (g.unassigned) {
      if (!un) { un = { ...g, works: [] }; groups.push(un); }
      continue;
    }
    const ws = [];
    for (const id of g.works) if (ok.has(id) && !ws.includes(id)) ws.push(id);
    ws.forEach((id) => assigned.add(id));
    groups.push({ ...g, works: ws });
  }
  if (!un) {
    const used = new Set(n[key].map((g) => g.id));
    let id = UNASSIGNED_DEFAULT.id;
    for (let i = 2; used.has(id); i++) id = `${UNASSIGNED_DEFAULT.id}-${i}`;
    un = { id, title: UNASSIGNED_DEFAULT.title, description: '', unassigned: true, implicit: true, works: [] };
    groups.push(un);
  }
  un.works = all.filter((id) => !assigned.has(id));
  return { all, missing, unassigned: un.works, groups, visible: groups.filter((g) => g.works.length) };
}

/**
 * 掲載順データの検証。
 * @param order  normalizeOrder 済みのデータ
 * @param works  公開中の作品（{id, title, category}）
 * @returns {{errors: string[], warnings: string[]}}  同じ作品を別々のグループに載せるのは正常な仕様なので指摘しない
 */
export function validateOrder(order, works) {
  const errors = [];
  const warnings = [];
  const map = new Map(works.map((w) => [w.id, w]));
  const name = (id) => (map.has(id) ? `『${map.get(id).title}』` : `"${id}"`);

  const pickups = order.homePickups;
  const seenPick = new Set();
  for (const id of pickups) {
    const w = map.get(id);
    if (!w) errors.push(`トップ：存在しない作品ID "${id}" が含まれています`);
    else if (!PICKUP_CATEGORIES.includes(w.category)) errors.push(`トップ：${name(id)} は「その他の小説」「スピンオフ」の作品ではないため、ピックアップに載せられません`);
    if (seenPick.has(id)) errors.push(`トップ：${name(id)} が重複しています`);
    seenPick.add(id);
  }
  if (!pickups.length) warnings.push('トップ：ピックアップ作品が0件です（トップページには案内文が表示されます）');

  const groupIds = new Set();
  for (const key of LIST_KEYS) {
    const label = LIST_LABEL[key];
    const cat = LIST_CATEGORY[key];
    // 「すべて」の掲載順
    const all = order[ORDER_KEY[key]];
    const seenAll = new Set();
    for (const id of all) {
      const w = map.get(id);
      if (!w) errors.push(`${label}：「すべて」の掲載順に存在しない作品ID "${id}" が含まれています`);
      else if (w.category !== cat) errors.push(`${label}：「すべて」の掲載順の ${name(id)} は${label}の作品ではありません`);
      if (seenAll.has(id)) errors.push(`${label}：「すべて」の掲載順で ${name(id)} が重複しています`);
      seenAll.add(id);
    }
    for (const w of works) {
      if (w.category === cat && !seenAll.has(w.id)) errors.push(`${label}：「すべて」の掲載順に ${name(w.id)} がありません`);
    }
    // グループ
    const groups = order[key];
    let unCount = 0;
    groups.forEach((g, i) => {
      const gName = g.title.trim() ? `「${g.title}」` : `${i + 1}番目のグループ`;
      if (!g.id) errors.push(`${label}：${gName} にグループIDがありません`);
      else if (!ID_RE.test(g.id)) errors.push(`${label}：${gName} のグループID "${g.id}" に使えない文字があります`);
      else if (groupIds.has(g.id)) errors.push(`${label}：グループID "${g.id}" が重複しています`);
      groupIds.add(g.id);
      if (!g.title.trim()) errors.push(`${label}：${gName} にグループ名（タブに表示する名前）を入力してください`);
      if (g.unassigned) { unCount++; return; }
      const seen = new Set();
      for (const id of g.works) {
        const w = map.get(id);
        if (!w) errors.push(`${label}：${gName} に存在しない作品ID "${id}" が含まれています`);
        else if (w.category !== cat) errors.push(`${label}：${gName} の ${name(id)} は${label}の作品ではありません`);
        if (seen.has(id)) errors.push(`${label}：${gName} に ${name(id)} が重複しています`);
        seen.add(id);
      }
      if (!g.works.length) warnings.push(`${label}：${gName} に作品がありません（公開ページにはタブを表示しません）`);
    });
    if (unCount > 1) errors.push(`${label}：「その他」（未分類作品の自動表示）のグループは1つだけにしてください`);
  }

  const unlisted = unlistedWorks(order, works);
  for (const key of LIST_KEYS) {
    for (const id of unlisted[key]) {
      warnings.push(`${LIST_LABEL[key]}：${name(id)} はどの通常グループにも入っていません（公開ページでは「すべて」と「その他」に表示されます）`);
    }
  }
  return { errors, warnings };
}

/**
 * 古い編集内容（ローカル保存・読み込んだ JSON）を、現在の公開データに合わせる。
 * - 公開データから消えた作品・分類が変わった作品の参照を取り除く
 * - 編集開始後に登録された作品（knownWorks にない作品）は、公開中のグループ内の位置（新作は先頭）を保って追加する
 *   （そのグループが編集内容で削除されている場合は競合として報告し、作品は未分類として残す。作品が消えることはない）
 * - 編集元の掲載順（baseOrder）と現在の公開中の掲載順に、新作以外の違いがあれば競合として報告する
 * @returns {{order, notes: string[], conflicts: string[], newWorks: string[]}}
 */
export function rebaseOrder(srcOrder, { knownWorks, baseOrder }, works, current) {
  const order = normalizeOrder(srcOrder);
  const cur = normalizeOrder(current);
  const map = new Map(works.map((w) => [w.id, w]));
  const name = (id) => (map.has(id) ? `『${map.get(id).title}』` : `"${id}"`);
  const notes = [];
  const conflicts = [];

  // 1. 存在しない作品・分類の合わない作品の参照を外す
  const keepIf = (ids, cat, where) => ids.filter((id) => {
    const w = map.get(id);
    if (!w) { notes.push(`${where}：公開データにない作品ID "${id}" を外しました`); return false; }
    if (Array.isArray(cat) ? !cat.includes(w.category) : w.category !== cat) { notes.push(`${where}：${name(id)} は分類が変わったため外しました`); return false; }
    return true;
  });
  order.homePickups = keepIf(order.homePickups, PICKUP_CATEGORIES, 'トップ');
  for (const key of LIST_KEYS) {
    order[ORDER_KEY[key]] = keepIf(order[ORDER_KEY[key]], LIST_CATEGORY[key], `${LIST_LABEL[key]}「すべて」`);
    for (const g of order[key]) g.works = keepIf(g.works, LIST_CATEGORY[key], `${LIST_LABEL[key]}「${g.title || g.id}」`);
  }

  // 2. 編集開始後に登録された作品を、公開中の位置のまま加える
  const known = Array.isArray(knownWorks) ? new Set(knownWorks) : null;
  const newWorks = known ? works.filter((w) => !known.has(w.id)).map((w) => w.id) : [];
  const insertLike = (target, curList, id) => {
    if (target.includes(id)) return;
    const at = Math.min(curList.indexOf(id), target.length);
    target.splice(at < 0 ? target.length : at, 0, id);
  };
  for (const id of newWorks) {
    const w = map.get(id);
    if (cur.homePickups.includes(id) && PICKUP_CATEGORIES.includes(w.category)) {
      insertLike(order.homePickups, cur.homePickups, id);
      notes.push(`トップ：新しく登録された ${name(id)} をピックアップに加えました（公開中の位置）`);
    }
    for (const key of LIST_KEYS) {
      if (w.category === LIST_CATEGORY[key]) {
        insertLike(order[ORDER_KEY[key]], cur[ORDER_KEY[key]], id);
        notes.push(`${LIST_LABEL[key]}：新しく登録された ${name(id)} を「すべて」に加えました（公開中の位置）`);
      }
      for (const cg of cur[key].filter((g) => !g.unassigned && g.works.includes(id))) {
        const g = order[key].find((x) => x.id === cg.id);
        if (g) {
          insertLike(g.works, cg.works, id);
          notes.push(`${LIST_LABEL[key]}：新しく登録された ${name(id)} を「${g.title || g.id}」に加えました（公開中の位置）`);
        } else {
          conflicts.push(`${LIST_LABEL[key]}：新しく登録された ${name(id)} の掲載先「${cg.title || cg.id}」が、編集内容では削除されています`);
        }
      }
    }
  }
  // 「すべて」の掲載順にない作品（新作以外）も、公開中の位置で加える（作品が一覧から消えないように）
  for (const key of LIST_KEYS) {
    const list = order[ORDER_KEY[key]];
    for (const w of works) {
      if (w.category !== LIST_CATEGORY[key] || list.includes(w.id)) continue;
      insertLike(list, cur[ORDER_KEY[key]], w.id);
      notes.push(`${LIST_LABEL[key]}：「すべて」の掲載順になかった ${name(w.id)} を公開中の位置に加えました`);
    }
  }
  if (!known) notes.push('このデータには編集時点の作品一覧（knownWorks）がないため、新しく登録された作品を判別できません。未分類作品を確認してください');

  // 3. 編集元と現在の公開中の掲載順の違い（新作の追加・削除された作品を除く）
  if (baseOrder) {
    const strip = (o) => {
      const n = normalizeOrder(o);
      const ok = (id) => map.has(id) && !newWorks.includes(id);
      n.homePickups = n.homePickups.filter(ok);
      for (const key of LIST_KEYS) {
        n[ORDER_KEY[key]] = n[ORDER_KEY[key]].filter(ok);
        for (const g of n[key]) g.works = g.works.filter(ok);
      }
      return n;
    };
    if (!sameOrder(strip(baseOrder), strip(cur))) {
      conflicts.push('編集を始めた後に、公開中の掲載順・グループ構成が別に変更されています（新作の追加以外の変更）。この編集内容を使うと、その変更は上書きされます');
    }
  }
  return { order, notes, conflicts, newWorks };
}

/**
 * 読み込んだデータそのものの不整合（グループIDの重複・同じグループ内の重複・別の分類の作品の混在）。
 * 公開データに合わせて調整する前に確認し、問題があれば反映しない。
 */
export function structureErrors(order, works) {
  const map = new Map(works.map((w) => [w.id, w]));
  const errors = [];
  const ids = new Set();
  for (const key of LIST_KEYS) {
    const all = order[ORDER_KEY[key]];
    if (new Set(all).size !== all.length) errors.push(`${LIST_LABEL[key]}の「すべて」の掲載順で同じ作品が重複しています`);
    for (const id of all) {
      const w = map.get(id);
      if (w && w.category !== LIST_CATEGORY[key]) errors.push(`${LIST_LABEL[key]}の「すべて」の掲載順に『${w.title}』（別の分類の作品）が含まれています`);
    }
    if (order[key].filter((g) => g.unassigned).length > 1) errors.push(`${LIST_LABEL[key]}に「その他」（未分類作品の自動表示）のグループが複数あります`);
    for (const g of order[key]) {
      const gName = g.title || g.id;
      if (ids.has(g.id)) errors.push(`グループID "${g.id}" が重複しています`);
      ids.add(g.id);
      if (new Set(g.works).size !== g.works.length) errors.push(`グループ「${gName}」の中で同じ作品が重複しています`);
      for (const id of g.works) {
        const w = map.get(id);
        if (w && w.category !== LIST_CATEGORY[key]) errors.push(`${LIST_LABEL[key]}のグループ「${gName}」に『${w.title}』（別の分類の作品）が含まれています`);
      }
    }
  }
  if (new Set(order.homePickups).size !== order.homePickups.length) errors.push('トップのピックアップに同じ作品が重複しています');
  for (const id of order.homePickups) {
    const w = map.get(id);
    if (w && !PICKUP_CATEGORIES.includes(w.category)) errors.push(`トップのピックアップに『${w.title}』（「その他の小説」「スピンオフ」以外の作品）が含まれています`);
  }
  return errors;
}

/** 出力する JSON（作品情報は含めない。作品は ID で参照する） */
export function buildExport(order, { baseRevision, baseOrder, works, exportedAt }) {
  const n = normalizeOrder(order);
  return {
    schemaVersion: SCHEMA_VERSION,
    tool: TOOL_NAME,
    baseRevision,
    exportedAt,
    homePickups: n.homePickups,
    spinoffOrder: n.spinoffOrder,
    spinoffGroups: toLayoutGroups(n.spinoffGroups),
    otherNovelOrder: n.otherNovelOrder,
    otherNovelGroups: toLayoutGroups(n.otherNovelGroups),
    // 参考情報：どの通常グループにも入っていない作品（一覧ページでは「すべて」と「その他」に表示される）
    unlisted: Object.fromEntries(Object.entries(unlistedWorks(n, works)).map(([k, v]) => [LIST_CATEGORY[k], v])),
    // 編集時点で公開されていた作品ID（後から登録された作品を判別するため）
    knownWorks: works.map((w) => w.id),
    // 編集元の掲載順（反映時に、別の変更と競合していないか確かめるため）
    baseOrder: normalizeOrder(baseOrder),
  };
}

/**
 * 読み込んだ JSON テキストの形式チェック。
 * @returns {{data, errors: string[]}}  data は normalize 前の生データ
 */
export function parseExport(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { return { data: null, errors: [`JSONとして読み取れません（${e.message}）`] }; }
  const errors = [];
  if (!isObj(data)) return { data: null, errors: ['JSONの形式が正しくありません（オブジェクトではありません）'] };
  if (data.schemaVersion === 1) errors.push('グループのタブ表示（2026-12）より前の形式の JSON です。お手数ですが、掲載順マネージャーを開き直して、もう一度編集・出力してください');
  else if (data.schemaVersion !== SCHEMA_VERSION) errors.push(`対応していない形式です（schemaVersion: ${JSON.stringify(data.schemaVersion)}。対応しているのは ${SCHEMA_VERSION}）`);
  if (!Array.isArray(data.homePickups)) errors.push('homePickups（トップのピックアップ）がありません');
  for (const key of LIST_KEYS) {
    const ok = ORDER_KEY[key];
    if (!Array.isArray(data[ok]) || data[ok].some((x) => typeof x !== 'string')) errors.push(`${ok}（${LIST_LABEL[key]}の「すべて」の掲載順）が作品IDの配列ではありません`);
    if (!Array.isArray(data[key])) { errors.push(`${key}（${LIST_LABEL[key]}のグループ）がありません`); continue; }
    data[key].forEach((g, i) => {
      if (!isObj(g)) return errors.push(`${key}[${i}] がグループの形式ではありません`);
      if (typeof g.id !== 'string') errors.push(`${key}[${i}] にグループIDがありません`);
      if (g.unassigned != null && typeof g.unassigned !== 'boolean') errors.push(`${key}[${i}] の unassigned が true / false ではありません`);
      if (g.unassigned !== true && (!Array.isArray(g.works) || g.works.some((x) => typeof x !== 'string'))) errors.push(`${key}[${i}] の works が作品IDの配列ではありません`);
      for (const f of ['title', 'description']) if (g[f] != null && typeof g[f] !== 'string') errors.push(`${key}[${i}] の ${f} が文字列ではありません`);
    });
  }
  if (data.knownWorks != null && !Array.isArray(data.knownWorks)) errors.push('knownWorks が配列ではありません');
  return { data, errors };
}

/** layout.json に書き込む形（空の説明は項目ごと省略する。「その他」は works を持たない） */
export function toLayoutGroups(groups) {
  return groups.map((g) => {
    const o = { id: g.id };
    if (g.title.trim()) o.title = g.title;
    if (g.description.trim()) o.description = g.description;
    if (g.unassigned) o.unassigned = true;
    else o.works = [...g.works];
    return o;
  });
}
