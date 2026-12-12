// GitHub Actions（手動実行）から管理データを修正するスクリプト。
//   node scripts/edit-data.mjs pickups   … トップページのおすすめ（layout.json の homePickups）を更新
//   node scripts/edit-data.mjs work      … 作品情報（works.json）を修正
// 入力は環境変数で受け取る（ワークフローの入力値をシェルに直接埋め込まないため）。
// 修正後に通常の検証を行い、エラーがあればファイルを書き換えずに終了コード 1 で終わる。
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, loadData } from './lib/data.mjs';
import { validate, report } from './lib/validate.mjs';

const CLEAR = '-'; // 項目を削除するときの入力
const env = (k) => (process.env[k] ?? '').trim();
const splitList = (s) => s.split(/[,，、\n]/).map((x) => x.trim()).filter(Boolean);
const changes = [];

function fail(msg) {
  console.error(`::error::${msg}`);
  summary(`### ❌ 実行を中止しました\n\n${msg}\n\nデータは変更していません。`);
  process.exit(1);
}

function summary(md) {
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
}

const file = (name) => path.join(DATA_DIR, name);
const readJson = (name) => JSON.parse(fs.readFileSync(file(name), 'utf8'));
const show = (v) => (v == null ? '（なし）' : Array.isArray(v) ? v.join('、') || '（なし）' : String(v));

function editPickups(layout) {
  const ids = splitList(env('INPUT_WORKS'));
  if (JSON.stringify(layout.homePickups ?? []) === JSON.stringify(ids)) return;
  changes.push(['トップのおすすめ', show(layout.homePickups), show(ids)]);
  layout.homePickups = ids;
}

function editWork(works, platforms) {
  const id = env('INPUT_WORK_ID');
  if (!id) fail('作品IDを入力してください。');
  const work = works.works.find((w) => w.id === id);
  if (!work) fail(`作品ID「${id}」の作品が見つかりません。IDは data/works.json の "id" です。`);

  const set = (label, key, value) => {
    if (JSON.stringify(work[key]) === JSON.stringify(value)) return;
    changes.push([label, show(work[key]), show(value)]);
    if (value === undefined) delete work[key];
    else work[key] = value;
  };

  // タイトル（必須項目のため削除不可）
  const title = env('INPUT_TITLE');
  if (title === CLEAR) fail('タイトルは削除できません。');
  if (title) set('タイトル', 'title', title);

  const tagline = env('INPUT_TAGLINE');
  if (tagline) set('一行紹介', 'tagline', tagline === CLEAR ? undefined : tagline);

  // タグ（入力した順に表示。区切りはカンマ・読点・改行）
  const tags = env('INPUT_TAGS');
  if (tags) set('タグ', 'tags', tags === CLEAR ? undefined : [...new Set(splitList(tags))]);

  const cover = env('INPUT_COVER');
  if (cover) set('表紙', 'cover', cover === CLEAR ? undefined : cover);

  // 投稿サイトのURL（1サイト1件の作品のみ。複数URLのサイトは誤って消さないよう対象外）
  for (const p of platforms) {
    const v = env(`INPUT_URL_${p.id.toUpperCase()}`);
    if (!v) continue;
    const list = work.links?.[p.id] ?? [];
    if (list.length > 1) fail(`「${work.title}」の${p.name}には複数のURLが登録されているため、この Action では変更できません（章ごとのラベルなどを保つため）。`);
    const before = list[0]?.url;
    if (v === CLEAR) {
      if (!list.length) continue;
      changes.push([`${p.name}のURL`, before, '（削除）']);
      delete work.links[p.id];
      if (!Object.keys(work.links).length) delete work.links;
    } else if (v !== before) {
      changes.push([`${p.name}のURL`, show(before), v]);
      work.links ??= {};
      work.links[p.id] = [{ ...(list[0] ?? {}), url: v }];
    }
  }

  // メインの投稿サイト（「変更しない」以外が選ばれたとき）
  const mp = env('INPUT_MAIN_PLATFORM');
  if (mp && mp !== '変更しない') {
    if (mp === '指定を外す（既定：Caita）') set('メインの投稿サイト', 'mainPlatform', undefined);
    else {
      const p = platforms.find((x) => x.name === mp || x.id === mp);
      if (!p) fail(`投稿サイト「${mp}」は登録されていません。`);
      set('メインの投稿サイト', 'mainPlatform', p.id);
    }
  }
  return work;
}

// --- 実行 ---
const mode = process.argv[2];
const site = readJson('site.json');
const works = readJson('works.json');
const layout = readJson('layout.json');
let target;
if (mode === 'pickups') { editPickups(layout); target = 'layout.json'; }
else if (mode === 'work') { editWork(works, site.platforms ?? []); target = 'works.json'; }
else fail('使い方: node scripts/edit-data.mjs pickups|work');

if (!changes.length) {
  console.log('変更はありませんでした（入力が空欄、または現在の内容と同じです）。');
  summary('### 変更はありませんでした\n\n入力が空欄、または現在の内容と同じです。');
  process.exit(0);
}

// 書き換え後のデータで通常の検証を行う（エラーがあれば保存しない）
const originals = { 'works.json': fs.readFileSync(file('works.json'), 'utf8'), 'layout.json': fs.readFileSync(file('layout.json'), 'utf8') };
fs.writeFileSync(file(target), JSON.stringify(target === 'works.json' ? works : layout, null, 2) + '\n');
const result = validate(loadData());
report(result);
if (result.errors.length) {
  fs.writeFileSync(file(target), originals[target]);
  fail(`入力内容に問題があります。\n\n${result.errors.map((e) => `- ${e}`).join('\n')}`);
}

const table = ['| 項目 | 変更前 | 変更後 |', '|---|---|---|', ...changes.map((c) => `| ${c.map((x) => String(x).replace(/\|/g, '｜')).join(' | ')} |`)].join('\n');
console.log(changes.map(([k, a, b]) => `${k}: ${a} → ${b}`).join('\n'));
summary(`### ✅ 変更内容\n\n${table}${result.warnings.length ? `\n\n#### 警告（公開は続行します）\n\n${result.warnings.map((w) => `- ${w}`).join('\n')}` : ''}`);
// コミットメッセージ用
if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `changed=true\nmessage<<__EOF__\n${changes.map(([k, a, b]) => `- ${k}: ${a} → ${b}`).join('\n')}\n__EOF__\n`);
}
