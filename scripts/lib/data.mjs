// 管理データ（data/*.json）の読み込みと参照用ヘルパー
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { revisionSource, resolveListing } from '../../static/assets/js/order-core.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const DATA_DIR = path.join(ROOT, 'data');
export const STATIC_DIR = path.join(ROOT, 'static');
export const OUT_DIR = path.join(ROOT, '_site');

function readJson(name, { optional = false } = {}) {
  if (optional && !fs.existsSync(path.join(DATA_DIR, name))) return {};
  const file = path.join(DATA_DIR, name);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`data/${name} を読み込めません: ${e.message}`);
  }
}

export function loadData() {
  const site = readJson('site.json');
  const mermaid = readJson('mermaid.json');
  const works = readJson('works.json').works ?? [];
  const layout = readJson('layout.json');
  // タグと配色カテゴリの対応表（サイト全体で共通。作品データとは分離）
  const tagDefs = readJson('tags.json', { optional: true });

  // 環境変数 SITE_URL があれば優先（GitHub Actions で実際の公開URLを渡す）
  let siteUrl = process.env.SITE_URL || site.siteUrl || 'http://localhost:8000/';
  if (!siteUrl.endsWith('/')) siteUrl += '/';
  site.siteUrl = siteUrl;
  // 作者名は site.json の author.name で一元管理（各ページでは site.authorName として参照）
  site.authorName = site.author?.name ?? site.authorName;

  const workMap = new Map();
  for (const w of works) if (w && w.id && !workMap.has(w.id)) workMap.set(w.id, w);
  const platformMap = new Map((site.platforms ?? []).map((p) => [p.id, p]));

  const tagMap = new Map(Object.entries(tagDefs.tags ?? {}));
  // タグの並び順（掲載順マネージャーの「コピー」タブ用。作品へのタグの登録順に合わせたグループと順番）
  const tagOrder = Array.isArray(tagDefs.order) ? tagDefs.order : [];

  return { site, mermaid, works, layout, workMap, platformMap, tagMap, tagOrder };
}

/** タグの配色カテゴリ（data/tags.json の値として使えるもの。作者の指示なく増やさない） */
export const TAG_CATEGORIES = ['relationship', 'genre', 'tone', 'format'];

/**
 * 作品の全タグを表示順で返す：tags（作者指定の順）→ length → status。
 * 同じ名前が重複した場合は最初の1つだけ。
 */
/**
 * 作品PV（作品の pvs。YouTube 動画の配列。配列の順＝表示順）。文字列の URL か { url, title, description, start } で登録できる。
 * 動画IDを読み取れないものは除く。未登録なら空配列（作品PVのセクションごと出さない）
 */
export function pvsOf(work) {
  return (Array.isArray(work?.pvs) ? work.pvs : [])
    .map((v) => (typeof v === 'string' ? { url: v } : v))
    .filter((v) => v && typeof v.url === 'string' && youtubeId(v.url));
}

export function workTagNames(work) {
  const names = [...(work?.tags ?? []), work?.length, work?.status]
    .filter((t) => typeof t === 'string' && t.trim() !== '');
  return [...new Set(names)];
}

/**
 * 作品一覧のカードに出すタグ：listTags があればそれ、なければ登録されている全タグ。
 * （一般作品は個別ページがなく、カードで紹介が完結するため、既定で全タグを表示する）
 */
export function workListTagNames(work) {
  if (Array.isArray(work?.listTags) && work.listTags.length) return [...new Set(work.listTags)];
  return workTagNames(work);
}

/**
 * 受賞歴・実績の種別。kind を省略した場合は "award"（受賞）。
 * - award：受賞（大賞・優秀賞・特別賞など）。「受賞作品」の検索対象になる
 * - achievement：受賞以外の実績（入選・最終選考通過・特別選出など、作者が受賞として扱わないもの）。表示はするが「受賞作品」の検索対象にならない
 */
export const AWARD_KINDS = ['award', 'achievement'];

/** 作品の受賞歴・実績（作者指定の順のまま。コンテスト名・賞名のないものは除く） */
export function awardsOf(work) {
  return (Array.isArray(work?.awards) ? work.awards : [])
    .filter((a) => a && typeof a === 'object' && typeof a.contest === 'string' && a.contest.trim() && typeof a.prize === 'string' && a.prize.trim())
    .map((a) => ({ ...a, kind: AWARD_KINDS.includes(a.kind) ? a.kind : 'award' }));
}

/** 受賞作品か（受賞歴のうち kind が award のものが1件以上ある）。検索の「受賞作品」はこの判定だけを使う */
export const isAwarded = (work) => awardsOf(work).some((a) => a.kind === 'award');

/** 作品ページのサイト内パス（末尾スラッシュ付き、先頭スラッシュなし） */
export function workPath(work) {
  if (work.category === 'main' && work.series === 'mermaid') return 'mermaid/';
  return `works/${work.id}/`;
}

/**
 * 作品の特集ページ（works.json の specialPage）。
 * - true … このサイト内に特集ページ（works/{id}/）を生成する（関連コンテンツは feature）。false や削除で非公開
 * - "https://〜" … 外部の特集ページへリンクする
 * 未設定なら null（一般作品は詳細ページを作らず、一覧カードから投稿サイトへ直接誘導する）
 */
export function specialPageOf(work) {
  if (!work || work.category === 'main') return null;
  if (work.specialPage === true) return { internal: true, href: workPath(work) };
  if (typeof work.specialPage === 'string' && /^https?:\/\//i.test(work.specialPage)) return { internal: false, href: work.specialPage };
  return null;
}

/**
 * サイト内に作品ページ（works/{id}/）を生成する作品か。『人魚と姫』本編（シリーズページ mermaid/）以外の全作品。
 * 特集ページ（specialPage: true）のない作品のページは、共有（リンクカード）・検索からの入口。作品カードのリンク先は変えない。
 */
export const hasWorkPage = (work) => !!work && !(work.category === 'main' && work.series === 'mermaid');

/** サイト内に特集ページを生成する作品か（作品カードのメイン領域が特集ページへのリンクになる） */
export const hasInternalPage = (work) => specialPageOf(work)?.internal === true;

/**
 * スピンオフの親作品。関係は1か所だけで管理し、逆方向は自動で求める（重複登録しない）。
 * - 『人魚と姫』のスピンオフ（category: spinoff・series）：同じシリーズの本編
 * - それ以外：親作品の `spinoffs`（作品IDの配列）に入っている作品
 */
export function parentOf(data, work) {
  if (!work) return null;
  if (work.category === 'spinoff' && work.series) return data.works.find((w) => w.category === 'main' && w.series === work.series) ?? null;
  return data.works.find((w) => w.id !== work.id && Array.isArray(w.spinoffs) && w.spinoffs.includes(work.id)) ?? null;
}

/** 親作品の `spinoffs` に登録したスピンオフ作品（配列の順＝特集ページでの掲載順。公開中の作品だけ） */
export function spinoffsOf(data, work) {
  return (Array.isArray(work?.spinoffs) ? work.spinoffs : []).map((id) => data.workMap.get(id)).filter((w) => w && w.id !== work.id);
}

/**
 * 特集ページの関連コンテンツ（works.json の作品の feature.sections）。
 * 見出し（title）ごとのまとまりを作者指定の順のまま返す。中身のない見出しは除く（表示しない）。
 * 各コンテンツ（items）は type で区別する：
 * - "work"     … ZOvel に登録済みの作品（workId）。共通の作品カードで表示する（作品情報は複製しない）
 * - "external" … 外部コンテンツのリンクカード（朗読配信など。title・url 必須。description・image・imageAlt・imageShape・platform・siteName・action は任意）
 * - "youtube"  … YouTube 動画（url 必須。title・description・start（再生開始時間）は任意）
 * - "version"  … 作品の別バージョン（声劇台本版など）。作品の versions のうち label が一致するものをリンクカードで表示
 */
export const FEATURE_ITEM_TYPES = ['work', 'external', 'youtube', 'version', 'spinoffs'];

/**
 * 作品の別バージョン（works.json の作品の versions。声劇台本版など）。
 * ZOvel では独立した作品にせず（一覧・検索・作品数に入れない）、元の作品の付加コンテンツとして扱う。
 * 返す値：{ label, title, url, p（投稿サイト）, cover（省略時は作品の表紙）, description, showOnCard（省略時 true） }
 */
export function versionsOf(data, work) {
  const list = Array.isArray(work?.versions) ? work.versions : [];
  return list
    .map((v) => ({ v, p: (data.site.platforms ?? []).find((x) => x.id === v?.platform) }))
    .filter(({ v, p }) => v && p && typeof v.url === 'string' && v.url && typeof v.label === 'string' && v.label)
    .map(({ v, p }) => ({ label: v.label, title: v.title || `${work.title}（${v.label}）`, url: v.url, p, cover: v.cover || work.cover, description: v.description || '', showOnCard: v.showOnCard !== false }));
}
/** 外部コンテンツのサムネイルの形（portrait＝表紙 3:4、wide＝配信・動画のサムネイル 16:9） */
export const FEATURE_IMAGE_SHAPES = ['portrait', 'wide'];
export function featureSections(work) {
  const sections = Array.isArray(work?.feature?.sections) ? work.feature.sections : [];
  return sections
    .filter((s) => s && typeof s.title === 'string' && s.title.trim())
    .map((s) => ({ ...s, items: (Array.isArray(s.items) ? s.items : []).filter((it) => it && FEATURE_ITEM_TYPES.includes(it.type)) }))
    .filter((s) => s.items.length);
}

/** YouTube の URL から動画IDを取り出す（watch?v= / youtu.be / live / embed / shorts）。取り出せなければ null */
export function youtubeId(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  const host = u.hostname.replace(/^(www|m)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else {
      const m = u.pathname.match(/^\/(?:live|embed|shorts)\/([^/]+)/);
      if (m) id = m[1];
    }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/** 再生開始時間を秒に変換する（数値の秒、または "1:23:45" / "23:45" 形式の文字列）。未指定・不正なら null */
export function parseStart(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isInteger(v) && v >= 0 ? v : null;
  if (typeof v !== 'string' || !/^\d+(:\d{1,2}){0,2}$/.test(v.trim())) return null;
  const parts = v.trim().split(':').map(Number);
  if (parts.slice(1).some((n) => n >= 60)) return null;
  return parts.reduce((t, n) => t * 60 + n, 0);
}

/**
 * 作品の読書リンクを「メイン」と「サブ」に振り分ける。
 * - メインの投稿サイト：mainPlatform（作品ごとの指定）→ Caita → site.json の platforms の順で最初にURLがあるサイト
 * - 代表URL：メインの投稿サイトの中で "main": true のリンク、なければ先頭
 * - サブ：代表URL以外のすべてのリンク（site.json の platforms の順、同じサイト内は登録順）
 * @returns {{ main: {p, l} | null, subs: {p, l}[], all: {p, l}[] }}  all は全リンク（platforms の順・サイト内は登録順）
 */
export function readLinksOf(data, work) {
  const entries = [];
  for (const p of data.site.platforms ?? []) {
    const list = work?.links?.[p.id];
    if (!Array.isArray(list)) continue;
    for (const l of list) if (l && typeof l.url === 'string' && l.url) entries.push({ p, l });
  }
  if (!entries.length) return { main: null, subs: [], all: [] };
  const has = (pid) => entries.some((e) => e.p.id === pid);
  const mainPid = [work.mainPlatform, 'caita'].find((pid) => pid && has(pid)) ?? entries[0].p.id;
  const ofMain = entries.filter((e) => e.p.id === mainPid);
  const main = ofMain.find((e) => e.l.main === true) ?? ofMain[0];
  return { main, subs: entries.filter((e) => e !== main), all: entries };
}

/**
 * 一覧ページ（spinoffGroups / otherNovelGroups）の表示内容：「すべて」の作品・グループ（タブ）。
 * 作品は作品オブジェクトで返す。詳しくは order-core.mjs の resolveListing。
 */
export function listing(data, key) {
  const r = resolveListing(data.layout, key, data.works);
  const toWorks = (ids) => ids.map((id) => data.workMap.get(id)).filter(Boolean);
  return {
    all: toWorks(r.all),
    missing: r.missing,
    groups: r.groups.map((g) => ({ ...g, items: toWorks(g.works) })),
    visible: r.visible.map((g) => ({ ...g, items: toWorks(g.works) })),
  };
}

/**
 * 作品検索の対象作品（作品単位・重複なし）を、作者指定の掲載順で返す：
 * 『人魚と姫』本編 → スピンオフ（「すべて」の掲載順 spinoffOrder）→ その他の小説（otherNovelOrder）
 * （掲載順に入っていない作品は、それぞれの末尾に登録順で続く）
 */
export function searchOrder(data) {
  return [
    ...data.works.filter((w) => w.category === 'main'),
    ...listing(data, 'spinoffGroups').all,
    ...listing(data, 'otherNovelGroups').all,
  ].filter((w, i, arr) => arr.findIndex((x) => x.id === w.id) === i);
}

/**
 * 掲載順マネージャーで扱う作品（スピンオフ・その他の小説）。作品情報は ID・タイトル・分類・表紙だけ。
 * 『人魚と姫』本編は管理対象外。
 */
export const orderWorks = (data) =>
  data.works.filter((w) => w.category === 'spinoff' || w.category === 'other')
    .map((w) => ({ id: w.id, title: w.title, category: w.category, cover: w.cover || '' }));

/** 公開中の掲載順データの識別情報（作品の追加・分類変更・掲載順の変更で変わる。作品の文言修正では変わらない） */
export function orderRevision(data) {
  return crypto.createHash('sha256').update(revisionSource(orderWorks(data), data.layout)).digest('hex').slice(0, 12);
}
