// 作品のリンクカード画像（OGP画像・1200×630）をビルド時に自動生成する。
// - 内容：サイトロゴ・作品タイトル・一言紹介文・作品タグ（作品データから自動。Caita の表紙など外部画像は使わない）
// - 作者が用意した画像（作品の ogImage）がある作品は生成しない（その画像を使う）
// - 依存パッケージなし：インストール済みの Chrome / Chromium をヘッドレスで起動し、DevTools Protocol（Node 標準の WebSocket）で撮影する
// - 日本語フォントは Google Fonts（Noto Serif JP / Noto Sans JP）を読み込む。読み込めない場合は生成しない（失敗扱い）
// - Chrome が見つからない・生成に失敗した場合：OGP_REQUIRED=1（GitHub Actions）ならビルドを止め、それ以外は警告して共通のOGP画像を使う
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { STATIC_DIR, workTagNames } from './data.mjs';

export const OGP_WIDTH = 1200;
export const OGP_HEIGHT = 630;
/** 生成した画像の公開パス（_site からの相対） */
export const ogpPathOf = (work) => `images/ogp/works/${work.id}.png`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** タグの配色（style.css の --tag-* と同じ値） */
const TAG_COLORS = {
  relationship: ['#f5e3ef', '#963d70'],
  genre: ['#eae5f8', '#65469a'],
  tone: ['#f5eedb', '#82652d'],
  format: ['#e3edf9', '#315f96'],
  other: ['#eceef2', '#4c5160'],
};

function chromePath() {
  const list = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/pw-browsers/chromium'];
  return list.find((p) => p && fs.existsSync(p)) || null;
}

/** 1作品分の画像用HTML */
function cardHtml(data, work, logoDataUri) {
  const tags = workTagNames(work).map((t) => {
    const [bg, fg] = TAG_COLORS[data.tagMap?.get(t)] ?? TAG_COLORS.other;
    return `<span class="tag" style="background:${bg};color:${fg}">${esc(t)}</span>`;
  }).join('');
  return `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@500&family=Noto+Serif+JP:wght@600&display=block">
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${OGP_WIDTH}px;height:${OGP_HEIGHT}px;overflow:hidden}
body{font-family:"Noto Sans JP",sans-serif;color:#2d2a26;background:linear-gradient(135deg,#fffdf8 0%,#faf6ee 55%,#f3ebdf 100%);padding:26px}
.frame{position:relative;width:100%;height:100%;border:2px solid #dbe4f3;border-radius:28px;background:rgba(255,255,255,.55);padding:40px 64px 44px;display:flex;flex-direction:column}
.frame::before{content:"";position:absolute;left:64px;right:64px;top:0;height:6px;border-radius:0 0 6px 6px;background:linear-gradient(90deg,#9db8e6,#c7b5ea,#f0bfd5)}
.logo{height:96px;align-self:flex-start;margin-left:-10px}
.logo img{height:100%;width:auto;display:block}
.main{flex:1;display:flex;flex-direction:column;justify-content:center;min-height:0;padding:10px 0}
.title{font-family:"Noto Serif JP",serif;font-weight:600;color:#493a30;line-height:1.3;letter-spacing:.03em;font-size:68px}
.tagline{margin-top:22px;font-size:32px;line-height:1.6;color:#4a443d;letter-spacing:.02em}
.tags{display:flex;flex-wrap:wrap;gap:10px 12px;max-height:104px;overflow:hidden}
.tag{font-size:23px;line-height:1;padding:11px 18px;border-radius:8px;white-space:nowrap}
</style></head>
<body><div class="frame">
<div class="logo"><img src="${logoDataUri}" alt=""></div>
<div class="main"><h1 class="title">${esc(work.title)}</h1>${work.tagline ? `<p class="tagline">${esc(work.tagline)}</p>` : ''}</div>
${tags ? `<div class="tags">${tags}</div>` : ''}
</div>
<script>
// 長いタイトル・紹介文は文字を小さくして枠に収める（タイトル2行・紹介文3行まで。それでも収まらなければ末尾を省略）
window.__fit = () => {
  const main = document.querySelector('.main'), t = document.querySelector('.title'), g = document.querySelector('.tagline');
  const lines = (el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
  let ts = 68; while (ts > 44 && lines(t) > 2) { ts -= 2; t.style.fontSize = ts + 'px'; }
  if (g) {
    let gs = 32; while (gs > 24 && (lines(g) > 3 || main.scrollHeight > main.clientHeight)) { gs -= 1; g.style.fontSize = gs + 'px'; }
    if (lines(g) > 3 || main.scrollHeight > main.clientHeight) { g.style.display = '-webkit-box'; g.style.webkitBoxOrient = 'vertical'; g.style.webkitLineClamp = '3'; g.style.overflow = 'hidden'; }
  }
  const tags = document.querySelector('.tags');
  if (tags) { const kids = [...tags.children]; while (kids.length && tags.scrollHeight > tags.clientHeight + 1) kids.pop().remove(); }
  return document.fonts.check('600 40px "Noto Serif JP"', 'あ') && document.fonts.check('500 20px "Noto Sans JP"', 'あ');
};
</script>
</body></html>`;
}

/** Chrome を起動して DevTools の WebSocket URL を得る */
function launch(exe, userDir) {
  return new Promise((resolve, reject) => {
    const args = ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
      '--remote-debugging-port=0', `--user-data-dir=${userDir}`, 'about:blank'];
    const proc = spawn(exe, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let buf = '';
    const timer = setTimeout(() => reject(new Error('Chrome の起動がタイムアウトしました')), 30000);
    proc.stderr.on('data', (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(timer); resolve({ proc, ws: m[1] }); }
    });
    proc.on('error', (e) => { clearTimeout(timer); reject(e); });
    proc.on('exit', (code) => { clearTimeout(timer); reject(new Error(`Chrome が終了しました（${code}）`)); });
  });
}

/** 最小限の DevTools Protocol クライアント（ページ1枚） */
async function openPage(browserWs) {
  const port = new URL(browserWs).port;
  const res = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
  const target = await res.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('DevTools に接続できません')); });
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else if (msg.method && listeners.has(msg.method)) {
      for (const fn of listeners.get(msg.method).splice(0)) fn(msg.params);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
  const once = (method, ms = 30000) => new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${method} を待てませんでした`)), ms);
    if (!listeners.has(method)) listeners.set(method, []);
    listeners.get(method).push((p) => { clearTimeout(t); resolve(p); });
  });
  return { send, once, close: () => ws.close() };
}

/**
 * 作者画像（ogImage）のない作品のリンクカード画像を outDir/images/ogp/works/ に生成する。
 * 戻り値：生成できた作品IDの Set（失敗時は空。OGP_REQUIRED=1 なら例外）
 */
export async function generateOgpImages(data, outDir, { log = console.log } = {}) {
  const required = process.env.OGP_REQUIRED === '1';
  const done = new Set();
  const targets = data.works.filter((w) => !w.ogImage);
  if (!targets.length) return done;
  const fail = (msg) => {
    if (required) throw new Error(`リンクカード画像を生成できませんでした: ${msg}`);
    log(`⚠ リンクカード画像を生成できませんでした（共通のOGP画像を使います）: ${msg}`);
    return new Set();
  };
  const exe = chromePath();
  if (!exe) return fail('Chrome / Chromium が見つかりません（環境変数 CHROME_PATH で指定できます）');
  if (typeof WebSocket !== 'function') return fail('Node.js の WebSocket が使えません（Node.js 22 以降が必要です）');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zovel-ogp-'));
  const logo = fs.readFileSync(path.join(STATIC_DIR, 'images/site/logo.webp')).toString('base64');
  const logoUri = `data:image/webp;base64,${logo}`;
  let chrome;
  try {
    chrome = await launch(exe, path.join(tmp, 'profile'));
    const page = await openPage(chrome.ws);
    await page.send('Page.enable');
    await page.send('Emulation.setDeviceMetricsOverride', { width: OGP_WIDTH, height: OGP_HEIGHT, deviceScaleFactor: 1, mobile: false });
    fs.mkdirSync(path.join(outDir, 'images/ogp/works'), { recursive: true });
    for (const work of targets) {
      const file = path.join(tmp, `${work.id}.html`);
      fs.writeFileSync(file, cardHtml(data, work, logoUri));
      const loaded = page.once('Page.loadEventFired');
      await page.send('Page.navigate', { url: `file://${file}` });
      await loaded;
      const r = await page.send('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => window.__fit())', awaitPromise: true, returnByValue: true });
      if (r.result?.value !== true) throw new Error('日本語フォント（Google Fonts）を読み込めませんでした');
      const shot = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: OGP_WIDTH, height: OGP_HEIGHT, scale: 1 } });
      fs.writeFileSync(path.join(outDir, ogpPathOf(work)), Buffer.from(shot.data, 'base64'));
      done.add(work.id);
    }
    page.close();
  } catch (e) {
    return fail(e.message);
  } finally {
    if (chrome) {
      chrome.proc.removeAllListeners('exit');
      const exited = new Promise((r) => { if (chrome.proc.exitCode !== null) r(); else chrome.proc.once('exit', r); });
      chrome.proc.kill('SIGKILL');
      await exited;
    }
    try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 }); } catch { /* 一時ファイルの削除失敗は無視 */ }
  }
  log(`リンクカード画像: ${done.size} 件を生成しました`);
  return done;
}
