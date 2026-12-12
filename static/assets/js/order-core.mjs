// ZOvel 掲載順マネージャーの共通ロジック（ブラウザと Node.js の両方で使う ES モジュール）。
//   - ブラウザ：static/assets/js/order-editor.js（管理ツール tools/order-editor/）
//   - Node.js ：scripts/apply-order.mjs（出力された JSON を data/layout.json に反映）・ビルド時の公開データ生成
// 扱うのは掲載順とグループ構成（layout.json の homePickups / spinoffGroups / otherNovelGroups）だけ。
// 作品情報（タイトル・タグ・URL など）はここでは一切変更しない。

export const SCHEMA_VERSION = 1;
export const TOOL_NAME = 'ZOvel 掲載順マネージャー';

/** 編集対象の一覧と、そこに掲載できる作品の分類 */
export const LIST_KEYS = ['spinoffGroups', 'otherNovelGroups'];
export const LIST_CATEGORY = { spinoffGroups: 'spinoff', otherNovelGroups: 'other' };
export const LIST_LABEL = { spinoffGroups: 'スピンオフ', otherNovelGroups: 'その他の小説' };
/** トップのピックアップに掲載できる分類（既存仕様：その他の小説のみ） */
export const PICKUP_CATEGORY = 'other';

export const ID_RE = /^[a-z0-9][a-z0-9-]*$/;

const str = (v) => (typeof v === 'string' ? v : '');
const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);

/** 掲載順データを比較・出力しやすい形にそろえる（未知のキーは捨てる。順序は変えない） */
export function normalizeOrder(src) {
  const o = isObj(src) ? src : {};
  const ids = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []);
  const out = { homePickups: ids(o.homePickups) };
  for (const key of LIST_KEYS) {
    out[key] = (Array.isArray(o[key]) ? o[key] : []).filter(isObj).map((g) => ({
      id: str(g.id),
      title: str(g.title),
      description: str(g.description),
      works: ids(g.works),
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

/** 分類ごとに、どのグループにも入っていない作品（登録順） */
export function unlistedWorks(order, works) {
  const out = {};
  for (const key of LIST_KEYS) {
    const listed = new Set(order[key].flatMap((g) => g.works));
    out[key] = works.filter((w) => w.category === LIST_CATEGORY[key] && !listed.has(w.id)).map((w) => w.id);
  }
  return out;
}

/**
 * 掲載順データの検証。
 * @param order  normalizeOrder 済みのデータ
 * @param works  公開中の作品（{id, title, category}）
 * @param base   編集元（公開中）の掲載順。指定すると「公開中は一覧に載っていたのに掲載先を失った作品」をエラーにする
 * @returns {{errors: string[], warnings: string[]}}  同じ作品を別々のグループに載せるのは正常な仕様なので指摘しない
 */
export function validateOrder(order, works, base = null) {
  const errors = [];
  const warnings = [];
  const map = new Map(works.map((w) => [w.id, w]));
  const name = (id) => (map.has(id) ? `『${map.get(id).title}』` : `"${id}"`);

  const pickups = order.homePickups;
  const seenPick = new Set();
  for (const id of pickups) {
    const w = map.get(id);
    if (!w) errors.push(`トップ：存在しない作品ID "${id}" が含まれています`);
    else if (w.category !== PICKUP_CATEGORY) errors.push(`トップ：${name(id)} は「その他の小説」の作品ではないため、ピックアップに載せられません`);
    if (seenPick.has(id)) errors.push(`トップ：${name(id)} が重複しています`);
    seenPick.add(id);
  }
  if (!pickups.length) warnings.push('トップ：ピックアップ作品が0件です（トップページには案内文が表示されます）');

  const groupIds = new Set();
  for (const key of LIST_KEYS) {
    const label = LIST_LABEL[key];
    const groups = order[key];
    groups.forEach((g, i) => {
      const gName = g.title ? `「${g.title}」` : `${i + 1}番目のグループ（見出しなし）`;
      if (!g.id) errors.push(`${label}：${gName} にグループIDがありません`);
      else if (!ID_RE.test(g.id)) errors.push(`${label}：${gName} のグループID "${g.id}" に使えない文字があります`);
      else if (groupIds.has(g.id)) errors.push(`${label}：グループID "${g.id}" が重複しています`);
      groupIds.add(g.id);
      // 見出しなしの一覧はグループが1つだけのときに使える（複数あると公開ページで区別できない）
      if (!g.title.trim() && groups.length > 1) errors.push(`${label}：${gName} にグループ名を入力してください（グループが複数あるときは必須です）`);
      const seen = new Set();
      for (const id of g.works) {
        const w = map.get(id);
        if (!w) errors.push(`${label}：${gName} に存在しない作品ID "${id}" が含まれています`);
        else if (w.category !== LIST_CATEGORY[key]) errors.push(`${label}：${gName} の ${name(id)} は${label}の作品ではありません`);
        if (seen.has(id)) errors.push(`${label}：${gName} に ${name(id)} が重複しています`);
        seen.add(id);
      }
      if (!g.works.length) warnings.push(`${label}：${gName} に作品がありません（公開ページには表示されません）`);
    });
  }

  const unlisted = unlistedWorks(order, works);
  const baseUnlisted = base ? unlistedWorks(normalizeOrder(base), works) : null;
  for (const key of LIST_KEYS) {
    for (const id of unlisted[key]) {
      const wasUnlisted = baseUnlisted ? baseUnlisted[key].includes(id) : true;
      if (wasUnlisted) warnings.push(`${LIST_LABEL[key]}：${name(id)} はどのグループにも入っていません（公開中と同じく、一覧ページには表示されません）`);
      else errors.push(`${LIST_LABEL[key]}：${name(id)} の掲載先がなくなっています。いずれかのグループに追加してください（このままでは一覧ページから消えます）`);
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
    if (w.category !== cat) { notes.push(`${where}：${name(id)} は分類が変わったため外しました`); return false; }
    return true;
  });
  order.homePickups = keepIf(order.homePickups, PICKUP_CATEGORY, 'トップ');
  for (const key of LIST_KEYS) {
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
    if (cur.homePickups.includes(id) && w.category === PICKUP_CATEGORY) {
      insertLike(order.homePickups, cur.homePickups, id);
      notes.push(`トップ：新しく登録された ${name(id)} をピックアップに加えました（公開中の位置）`);
    }
    for (const key of LIST_KEYS) {
      for (const cg of cur[key].filter((g) => g.works.includes(id))) {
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
  if (!known) notes.push('このデータには編集時点の作品一覧（knownWorks）がないため、新しく登録された作品を判別できません。未分類作品を確認してください');

  // 3. 編集元と現在の公開中の掲載順の違い（新作の追加・削除された作品を除く）
  if (baseOrder) {
    const strip = (o) => {
      const n = normalizeOrder(o);
      const ok = (id) => map.has(id) && !newWorks.includes(id);
      n.homePickups = n.homePickups.filter(ok);
      for (const key of LIST_KEYS) for (const g of n[key]) g.works = g.works.filter(ok);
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
    if (w && w.category !== PICKUP_CATEGORY) errors.push(`トップのピックアップに『${w.title}』（「その他の小説」以外の作品）が含まれています`);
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
    spinoffGroups: n.spinoffGroups,
    otherNovelGroups: n.otherNovelGroups,
    // 参考情報：どのグループにも入っていない作品（一覧ページには表示されない）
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
  if (data.schemaVersion !== SCHEMA_VERSION) errors.push(`対応していない形式です（schemaVersion: ${JSON.stringify(data.schemaVersion)}。対応しているのは ${SCHEMA_VERSION}）`);
  if (!Array.isArray(data.homePickups)) errors.push('homePickups（トップのピックアップ）がありません');
  for (const key of LIST_KEYS) {
    if (!Array.isArray(data[key])) { errors.push(`${key}（${LIST_LABEL[key]}のグループ）がありません`); continue; }
    data[key].forEach((g, i) => {
      if (!isObj(g)) return errors.push(`${key}[${i}] がグループの形式ではありません`);
      if (typeof g.id !== 'string') errors.push(`${key}[${i}] にグループIDがありません`);
      if (!Array.isArray(g.works) || g.works.some((x) => typeof x !== 'string')) errors.push(`${key}[${i}] の works が作品IDの配列ではありません`);
      for (const f of ['title', 'description']) if (g[f] != null && typeof g[f] !== 'string') errors.push(`${key}[${i}] の ${f} が文字列ではありません`);
    });
  }
  if (data.knownWorks != null && !Array.isArray(data.knownWorks)) errors.push('knownWorks が配列ではありません');
  return { data, errors };
}

/** layout.json に書き込む形（空のタイトル・説明は項目ごと省略する） */
export function toLayoutGroups(groups) {
  return groups.map((g) => {
    const o = { id: g.id };
    if (g.title.trim()) o.title = g.title;
    if (g.description.trim()) o.description = g.description;
    o.works = [...g.works];
    return o;
  });
}
