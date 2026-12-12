// 管理データ（data/*.json）の読み込みと参照用ヘルパー
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

/** 作品一覧のカードに出すタグ：listTags があればそれ、なければ全タグの先頭から最大5個 */
export const LIST_TAG_LIMIT = 5;
export function workListTagNames(work) {
  if (Array.isArray(work?.listTags) && work.listTags.length) return [...new Set(work.listTags)];
  return workTagNames(work).slice(0, LIST_TAG_LIMIT);
}

/** 作品ページのサイト内パス（末尾スラッシュ付き、先頭スラッシュなし） */
export function workPath(work) {
  if (work.category === 'main' && work.series === 'mermaid') return 'mermaid/';
  return `works/${work.id}/`;
}
