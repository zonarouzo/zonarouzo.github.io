// 掲載順マネージャーで出力した JSON を data/layout.json に反映する（Claude Code が使う）
//   npm run apply-order -- <JSONファイル> [--check]
//     --check … 検証と変更内容の表示だけ行い、ファイルは書き換えない
//
// - 反映するのは掲載順とグループ構成だけ（layout.json の homePickups / spinoffOrder / spinoffGroups / otherNovelOrder / otherNovelGroups）。
//   works.json（作品情報）と layout.json の featured などは変更しない。
// - JSON 出力後に登録された作品は消さない（公開中の位置＝新作は「すべて」・グループの先頭のまま残す）。
// - 作者の意図を確定できない競合（新作の掲載先グループが削除されている／編集開始後に掲載順が別に変更されている）や
//   検証エラーがあれば、何も書き換えずに終了する（終了コード 1：エラー、2：競合）。
import fs from 'node:fs';
import path from 'node:path';
import { loadData, DATA_DIR, orderWorks, orderRevision } from './lib/data.mjs';
import {
  LIST_KEYS, LIST_LABEL, ORDER_KEY, normalizeOrder, sameOrder, parseExport, structureErrors, rebaseOrder, validateOrder, toLayoutGroups,
} from '../static/assets/js/order-core.mjs';

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const file = args.find((a) => !a.startsWith('--'));
if (!file) {
  console.error('使い方: npm run apply-order -- <掲載順マネージャーで出力したJSON> [--check]');
  process.exit(1);
}

const fail = (title, list, code = 1) => {
  console.error(`\n${title}`);
  for (const m of list) console.error(`  - ${m}`);
  console.error('\nlayout.json は変更していません。');
  process.exit(code);
};

const { data: raw, errors: parseErrors } = parseExport(fs.readFileSync(path.resolve(file), 'utf8'));
if (parseErrors.length) fail('JSON の形式に問題があります:', parseErrors);

const data = loadData();
const works = orderWorks(data);
const title = (id) => works.find((w) => w.id === id)?.title ?? id;
const current = normalizeOrder(data.layout);
const revision = orderRevision(data);

console.log(`JSON: ${path.basename(file)}（出力 ${raw.exportedAt ?? '不明'}・編集元 ${raw.baseRevision ?? '不明'}）`);
console.log(`現在の公開データ: ${revision}${raw.baseRevision === revision ? '（編集元と同じ）' : '（編集元から更新されています）'}`);

const input = normalizeOrder(raw);
const structural = structureErrors(input, works);
if (structural.length) fail('JSON の内容に問題があります:', structural);

const rb = rebaseOrder(input, { knownWorks: raw.knownWorks, baseOrder: raw.baseOrder }, works, current);
if (rb.newWorks.length) console.log(`\nJSON 出力後に登録された作品: ${rb.newWorks.map((id) => `『${title(id)}』`).join('、')}`);
if (rb.notes.length) { console.log('\n公開データに合わせて調整した点:'); for (const n of rb.notes) console.log(`  - ${n}`); }
if (rb.conflicts.length) fail('作者の意図を確定できない競合があります（作者に確認してください）:', rb.conflicts, 2);

const { errors, warnings } = validateOrder(rb.order, works);
if (warnings.length) { console.log('\n確認事項:'); for (const w of warnings) console.log(`  - ${w}`); }
if (errors.length) fail('検証エラーがあります:', errors);

// ---- 変更内容の表示 ----
const names = (ids) => (ids.length ? ids.map((id) => title(id)).join(' / ') : '（なし）');
const changes = [];
if (JSON.stringify(current.homePickups) !== JSON.stringify(rb.order.homePickups)) {
  changes.push(`トップのピックアップ: ${names(current.homePickups)}  →  ${names(rb.order.homePickups)}`);
}
for (const key of LIST_KEYS) {
  const before = current[key];
  const after = rb.order[key];
  const label = LIST_LABEL[key];
  const gName = (g) => (g.title ? `「${g.title}」` : `（グループ名なし: ${g.id}）`);
  const bo = current[ORDER_KEY[key]];
  const ao = rb.order[ORDER_KEY[key]];
  if (JSON.stringify(bo) !== JSON.stringify(ao)) changes.push(`${label}: 「すべて」の掲載順  ${names(ao)}`);
  for (const g of after) if (!before.some((b) => b.id === g.id)) changes.push(`${label}: グループ${gName(g)}を追加（${g.unassigned ? '「その他」：未分類作品を自動表示' : `${g.works.length}作品`}）`);
  for (const g of before) if (!after.some((a) => a.id === g.id)) changes.push(`${label}: グループ${gName(g)}を削除`);
  const common = (list, other) => list.filter((g) => other.some((o) => o.id === g.id)).map((g) => g.id);
  if (JSON.stringify(common(before, after)) !== JSON.stringify(common(after, before))) {
    changes.push(`${label}: グループの順番  ${after.map(gName).join(' → ')}`);
  }
  for (const g of after) {
    const b = before.find((x) => x.id === g.id);
    if (!b) continue;
    if (b.title !== g.title) changes.push(`${label}: グループ名 ${gName(b)} → ${gName(g)}`);
    if (b.description !== g.description) changes.push(`${label}: ${gName(g)}の説明文を変更`);
    if (JSON.stringify(b.works) !== JSON.stringify(g.works)) changes.push(`${label}: ${gName(g)}の作品  ${names(g.works)}`);
  }
}
console.log(changes.length ? `\n変更内容（${changes.length}件）:` : '\n変更はありません（公開中の掲載順と同じです）。');
for (const c of changes) console.log(`  - ${c}`);

if (checkOnly) { console.log('\n--check のため、ファイルは書き換えていません。'); process.exit(0); }
if (sameOrder(current, rb.order)) process.exit(0);

// layout.json の該当項目だけを置き換える（featured など他の項目・キーの順序はそのまま）
const layoutFile = path.join(DATA_DIR, 'layout.json');
const layout = JSON.parse(fs.readFileSync(layoutFile, 'utf8'));
layout.homePickups = [...rb.order.homePickups];
for (const key of LIST_KEYS) {
  layout[ORDER_KEY[key]] = [...rb.order[ORDER_KEY[key]]];
  layout[key] = toLayoutGroups(rb.order[key]);
}
fs.writeFileSync(layoutFile, JSON.stringify(layout, null, 2) + '\n');
console.log('\ndata/layout.json を更新しました。npm run build で検証し、公開ページと検索の並び順を確認してください。');
