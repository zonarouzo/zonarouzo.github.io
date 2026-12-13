// 作品一覧のグループタブ（スピンオフ一覧・その他の小説一覧で共通。components.mjs の groupTabs()）
// - 作品カードは「すべて」の掲載順で1回だけ出力されている。タブを選ぶと、そのグループの作品だけを
//   グループ内の掲載順（作者指定）に並べ替えて表示する（カードを複製・再生成しないので、リンクやシェアはそのまま動く）
// - 選択中のグループは URL の ?group=<グループID> で表す。未指定・存在しないIDは「すべて」。戻る・進むに対応
// - タブ操作：クリック／Enter・Space、←→（Home・End）で移動して選択。選択状態は aria-selected で伝える
(() => {
  'use strict';
  const root = document.querySelector('[data-group-tabs]');
  if (!root) return;
  const bar = root.querySelector('[data-group-tabs-bar]');
  const panel = root.querySelector('[data-group-panel]');
  const list = panel.querySelector('.work-list');
  const countEl = root.querySelector('[data-group-count]');
  const descEl = root.querySelector('[data-group-desc]');
  let data;
  try { data = JSON.parse(root.querySelector('[data-group-data]').textContent); } catch { return; }
  if (!bar || !list) return;

  const tabs = [...bar.querySelectorAll('[role="tab"]')];
  const cards = [...list.children];
  const allOrder = cards.map((li) => li.dataset.workId);
  const cardOf = new Map(cards.map((li) => [li.dataset.workId, li]));
  const groups = new Map((data.groups || []).map((g) => [g.id, g]));

  const groupFromUrl = () => {
    const id = new URLSearchParams(location.search).get('group') || '';
    return groups.has(id) ? id : '';
  };

  function show(id) {
    const g = groups.get(id);
    const ids = g ? g.works.filter((w) => cardOf.has(w)) : allOrder;
    const shown = new Set(ids);
    // 表示する作品を掲載順に並べ、それ以外は後ろで非表示にする
    for (const w of ids) list.append(cardOf.get(w));
    for (const w of allOrder) {
      const li = cardOf.get(w);
      li.hidden = !shown.has(w);
      if (!shown.has(w)) list.append(li);
    }
    for (const t of tabs) {
      const on = t.dataset.group === id;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    }
    const current = tabs.find((t) => t.dataset.group === id) || tabs[0];
    panel.setAttribute('aria-labelledby', current.id);
    countEl.textContent = `${ids.length}作品`;
    const desc = g && g.description ? g.description : '';
    descEl.textContent = desc;
    descEl.hidden = !desc;
  }

  // クリックは履歴に積む（戻るで前のグループへ）。矢印キーでの移動は履歴を増やさず置き換える
  function select(id, { replace = false } = {}) {
    const url = new URL(location.href);
    if (id) url.searchParams.set('group', id); else url.searchParams.delete('group');
    if (url.href !== location.href) history[replace ? 'replaceState' : 'pushState']({ group: id }, '', url);
    show(id);
  }

  bar.addEventListener('click', (e) => {
    const t = e.target.closest('[role="tab"]');
    if (!t || t.getAttribute('aria-selected') === 'true') return;
    select(t.dataset.group);
  });
  bar.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    let j = null;
    if (e.key === 'ArrowRight') j = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = tabs.length - 1;
    if (j == null) return;
    e.preventDefault();
    tabs[j].focus();
    select(tabs[j].dataset.group, { replace: true });
  });
  window.addEventListener('popstate', () => show(groupFromUrl()));

  panel.setAttribute('role', 'tabpanel');
  bar.hidden = false;
  // 存在しないグループIDが指定されていたら、URL から外して「すべて」を表示する
  const initial = groupFromUrl();
  if (!initial && new URLSearchParams(location.search).has('group')) {
    const url = new URL(location.href);
    url.searchParams.delete('group');
    history.replaceState(null, '', url);
  }
  show(initial);
})();
