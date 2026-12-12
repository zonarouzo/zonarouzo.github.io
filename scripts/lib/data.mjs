// 管理データ（data/*.json）の読み込みと参照用ヘルパー
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { revisionSource } from '../../static/assets/js/order-core.mjs';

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

  return { site, mermaid, works, layout, workMap, platformMap, tagMap };
}

/** タグの配色カテゴリ（data/tags.json の値として使えるもの。作者の指示なく増やさない） */
export const TAG_CATEGORIES = ['relationship', 'genre', 'tone', 'format'];

/**
 * 作品の全タグを表示順で返す：tags（作者指定の順）→ length → status。
 * 同じ名前が重複した場合は最初の1つだけ。
 */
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

/** 作品ページのサイト内パス（末尾スラッシュ付き、先頭スラッシュなし） */
export function workPath(work) {
  if (work.category === 'main' && work.series === 'mermaid') return 'mermaid/';
  return `works/${work.id}/`;
}

/**
 * 作品の特設ページ（works.json の specialPage）。
 * - true … このサイト内に特設ページ（works/{id}/）を生成する
 * - "https://〜" … 外部の特設ページへリンクする
 * 未設定なら null（一般作品は詳細ページを作らず、一覧カードから投稿サイトへ直接誘導する）
 */
export function specialPageOf(work) {
  if (!work || work.category === 'main') return null;
  if (work.specialPage === true) return { internal: true, href: workPath(work) };
  if (typeof work.specialPage === 'string' && /^https?:\/\//i.test(work.specialPage)) return { internal: false, href: work.specialPage };
  return null;
}

/** サイト内に特設ページを生成する作品か */
export const hasInternalPage = (work) => specialPageOf(work)?.internal === true;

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
 * 作品検索の対象作品（作品単位・重複なし）を、作者指定の掲載順で返す：
 * 『人魚と姫』本編 → スピンオフ（spinoffGroups の順。複数グループの作品は最初の位置）→ グループ未登録のスピンオフ（登録順）
 * → その他の小説（otherNovelGroups の順）→ グループ未登録のその他の小説（登録順）
 */
export function searchOrder(data) {
  const seen = new Set();
  const out = [];
  const add = (w) => { if (w && !seen.has(w.id)) { seen.add(w.id); out.push(w); } };
  data.works.filter((w) => w.category === 'main').forEach(add);
  const fromGroups = (groups, cat) => {
    for (const g of groups ?? []) for (const id of g.works ?? []) { const w = data.workMap.get(id); if (w?.category === cat) add(w); }
    data.works.filter((w) => w.category === cat).forEach(add);
  };
  fromGroups(data.layout.spinoffGroups, 'spinoff');
  fromGroups(data.layout.otherNovelGroups, 'other');
  return out;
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
