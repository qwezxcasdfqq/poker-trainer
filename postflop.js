// ============================================================
//  ПОСТФЛОП (100bb): флоп — из библиотеки, тёрн и ривер — солвер в телефоне
// ============================================================
// Игрок 0 в солвере — OOP (это BB), игрок 1 — IP (это SB/баттон).

// Типы банков. path — префлоп-действия хедз-апа; log — готовая история для 6-max (там баттон и SB — разные игроки, SB уже сбросил).
const KINDS = {
  srp: { title: "Обычный банк", stack: 100, path: [["SB_OPEN", "raise"], ["BB_VS_RAISE", "call"]] },
  "3bp": { title: "3-бет банк", stack: 100, path: [["SB_OPEN", "raise"], ["BB_VS_RAISE", "3bet"], ["SB_VS_3BET", "call"]] },
  "4bp": { title: "4-бет банк", stack: 100, path: [["SB_OPEN", "raise"], ["BB_VS_RAISE", "3bet"], ["SB_VS_3BET", "4bet"], ["BB_VS_4BET", "call"]] },
  "40srp": { title: "Обычный банк 40bb", stack: 40, path: [["SB_OPEN", "raise"], ["BB_VS_RAISE", "call"]] },
  "40-3bp": { title: "3-бет банк 40bb", stack: 40, path: [["SB_OPEN", "raise"], ["BB_VS_RAISE", "3bet"], ["SB_VS_3BET", "call"]] },
  "6srp": { title: "6-max: BTN против BB, обычный банк", stack: 100, six: true, log: [["SB", "Рейз 2.5bb"], ["BB", "Колл 2.5bb"]] },
  "6-3bp": { title: "6-max: BTN против BB, 3-бет банк", stack: 100, six: true, log: [["SB", "Рейз 2.5bb"], ["BB", "3-бет 11bb"], ["SB", "Колл 11bb"]] },
};
// Какой банк получается, если этот колл закончил префлоп
const kindAfter = (stack, spotId) => Object.keys(KINDS).find((k) => { const d = KINDS[k], l = d.path && d.path[d.path.length - 1]; return l && d.stack === stack && l[0] === spotId && l[1] === "call"; });
// Кто последним повышал до флопа: он «ведёт» раздачу
function preLead(kind) {
  const d = KINDS[kind], r = d.path ? d.path.filter(([, a]) => /raise|bet/.test(a)).pop()[0] : null;
  return d.path ? r.slice(0, 2) : d.log.filter(([, l]) => /Рейз|бет/.test(l)).pop()[0];
}
// Имя места: внутри приложения баттон всегда "SB", в 6-max показываем BTN
const posName = (pos) => (pos === "SB" && state.cur && state.cur.six ? "BTN" : pos);

// Размеры ставок для солвера в телефоне: [улица, рейз, ривер, рейз на ривере]. Ривер пересчитывается отдельно, поэтому на тёрне он упрощён.
const BET_SETS = {
  old: ["33%, 75%", "2.5x", "33%, 75%", "2.5x"], // раздачи, сохранённые до появления новых размеров
  turn: ["33%, 75%, 125%", "2.5x", "75%", ""],
  river: ["33%, 75%, 125%, 200%", "2.5x", "33%, 75%, 125%, 200%", "2.5x"],
};

const POST = { index: null, cache: {}, worker: null, reqId: 0, pending: {}, seen: Object.fromEntries(Object.keys(KINDS).map((k) => [k, new Set()])) };
const RANK_UP = "23456789TJQKA", SUIT_UP = "cdhs";
const STREET_NAME = { flop: "Флоп", turn: "Тёрн", river: "Ривер" };
const HAND_NAME = ["Старшая карта", "Пара", "Две пары", "Сет/трипс", "Стрит", "Флеш", "Фулл-хаус", "Каре", "Стрит-флеш"];

const cardId = ([r, s]) => RANK_UP.indexOf(r) * 4 + SUIT_UP.indexOf(s);
const idCard = (id) => [RANK_UP[id >> 2], SUIT_UP[id & 3]];
const sameCard = (a, b) => a[0] === b[0] && a[1] === b[1];
const strCards = (str) => str.match(/../g).map((c) => [c[0], c[1]]);
const comboKey = (cards) => cards.map(cardId).sort((a, b) => a - b).join("-");
const posOfP = (p) => (p === 0 ? "BB" : "SB");
const pOfPos = (pos) => (pos === "BB" ? 0 : 1);
const bbOf = (chips) => Math.round(chips) / 10;

// Класс руки ("AKs") по комбо ("AhKh")
function classOf(combo) {
  const [a, b] = strCards(combo);
  const ia = RANKS.indexOf(a[0]), ib = RANKS.indexOf(b[0]);
  if (ia === ib) return a[0] + b[0];
  const [hi, lo] = ia < ib ? [a, b] : [b, a];
  return hi[0] + lo[0] + (a[1] === b[1] ? "s" : "o");
}

async function postInit() {
  try {
    const r = await fetch("library/index.json", { cache: "no-cache" });
    if (r.ok) POST.index = await r.json();
  } catch {}
  // уже встречавшиеся флопы (чтобы сначала раздавать новые и показывать прогресс)
  await Promise.all(Object.keys(POST.seen).map(async (kind) => {
    const v = await Store.get("seen_" + kind);
    if (v) POST.seen[kind] = new Set(v.split(","));
  }));
}
function markSeen(kind, flop) {
  const seen = POST.seen[kind];
  if (seen.has(flop)) return;
  seen.add(flop);
  Store.set("seen_" + kind, [...seen].join(","));
}
// Прогресс по новым флопам: { seen, total } по обоим типам банка (только флопы, что есть в библиотеке)
function flopProgress() {
  if (!POST.index) return null;
  let seen = 0, total = 0;
  for (const kind of Object.keys(POST.seen)) {
    const list = POST.index[kind] || [];
    total += list.length;
    seen += list.filter((f) => POST.seen[kind].has(f)).length;
  }
  return total ? { seen, total } : null;
}
const postAvailable = (kind) => !!(POST.index && POST.index[kind] && POST.index[kind].length);

async function loadLib(flop, kind) {
  const k = flop + "_" + kind;
  if (!POST.cache[k]) POST.cache[k] = fetch(`library/${k}.json?v=${POST.index.v || 1}`).then((r) => r.json());
  return POST.cache[k];
}

// ---------- Солвер в фоновом потоке ----------
function ask(msg, onProgress) {
  if (!POST.worker) {
    POST.worker = new Worker(`solver/worker.js?v=${(POST.index && POST.index.v) || 1}`, { type: "module" });
    POST.worker.onmessage = (e) => {
      const m = e.data, p = POST.pending[m.id];
      if (!p) return;
      if (m.progress) return p.onProgress && p.onProgress(m.progress);
      delete POST.pending[m.id];
      if (m.error) p.reject(new Error(m.error)); else p.resolve(m);
    };
  }
  const id = ++POST.reqId;
  return new Promise((resolve, reject) => {
    POST.pending[id] = { resolve, reject, onProgress };
    POST.worker.postMessage({ ...msg, id });
  });
}

// Новый поток = чистая память (WebAssembly не отдаёт память обратно, на iPhone это тормозит)
function postResetWorker() {
  if (!POST.worker) return;
  POST.worker.terminate();
  POST.worker = null;
  for (const id of Object.keys(POST.pending)) POST.pending[id].reject(new Error("остановлено"));
  POST.pending = {};
}
// Вызывается при новой раздаче: если идёт расчёт для старой — останавливаем
function postAbort() {
  if (Object.keys(POST.pending).length) postResetWorker();
}

// ---------- Оценка руки (7 карт) ----------
function evalHand(cards) {
  const v = cards.map(([r, s]) => [RANK_UP.indexOf(r) + 2, s]);
  const cnt = {}, bySuit = {};
  for (const [r, s] of v) { cnt[r] = (cnt[r] || 0) + 1; (bySuit[s] = bySuit[s] || []).push(r); }
  const straightHigh = (ranks) => {
    const u = [...new Set(ranks)].sort((a, b) => b - a);
    if (u.includes(14)) u.push(1);
    let run = 1;
    for (let i = 1; i < u.length; i++) {
      if (u[i] === u[i - 1] - 1) { if (++run >= 5) return u[i] + 4; } else run = 1;
    }
    return 0;
  };
  for (const s in bySuit) if (bySuit[s].length >= 5) { const sf = straightHigh(bySuit[s]); if (sf) return [8, sf]; }
  const g = Object.entries(cnt).map(([r, c]) => [c, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const desc = v.map((x) => x[0]).sort((a, b) => b - a);
  const kick = (ex, n) => desc.filter((r) => !ex.includes(r)).slice(0, n);
  if (g[0][0] === 4) return [7, g[0][1], ...kick([g[0][1]], 1)];
  if (g[0][0] === 3 && g[1] && g[1][0] >= 2) return [6, g[0][1], g[1][1]];
  for (const s in bySuit) if (bySuit[s].length >= 5) return [5, ...bySuit[s].sort((a, b) => b - a).slice(0, 5)];
  const st = straightHigh(desc);
  if (st) return [4, st];
  if (g[0][0] === 3) return [3, g[0][1], ...kick([g[0][1]], 2)];
  if (g[0][0] === 2 && g[1][0] === 2) return [2, g[0][1], g[1][1], ...kick([g[0][1], g[1][1]], 1)];
  if (g[0][0] === 2) return [1, g[0][1], ...kick([g[0][1]], 3)];
  return [0, ...desc.slice(0, 5)];
}
function cmpHand(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0);
  return 0;
}

// ---------- Названия и цвета действий ----------
function postLabel(a, P) {
  const n = +a.slice(1);
  if (a === "f") return "Фолд";
  if (a === "x") return "Чек";
  if (a === "c") return "Колл";
  if (a[0] === "b") return `Ставка ${bbOf(n)}bb (${Math.round((n / P.potStreet) * 100)}%)`;
  if (a[0] === "r") return `Рейз до ${bbOf(n)}bb`;
  if (a[0] === "a") return `Олл-ин ${bbOf(n)}bb`;
  return a;
}
const shortName = (a) => ({ f: "Фолд", x: "Чек", c: "Колл", b: "Ставка", r: "Рейз", a: "Олл-ин" })[a[0]] || a;
function postColor(a, acts) {
  if (a === "f") return "#5b6b7a";
  if (a === "x" || a === "c") return "#2e9e5b";
  if (a[0] === "a") return "#a3195b";
  if (a[0] === "r") return "#d6336c";
  const bets = acts.filter((x) => x[0] === "b");
  return bets.indexOf(a) === 0 ? "#e8892b" : "#e05a3a";
}

// ---------- Колода ----------
function usedCards(cur) {
  return [...cur.cards, ...cur.botCards, ...cur.post.board];
}
function randomCard(cur, allowed = null) {
  const used = usedCards(cur).map(cardId);
  const free = [];
  for (let id = 0; id < 52; id++) if (!used.includes(id) && (!allowed || allowed(id))) free.push(id);
  return idCard(free[Math.floor(Math.random() * free.length)]);
}

// ---------- Старт постфлопа ----------
async function startPostflop(kind) {
  const cur = state.cur;
  const seed = cur.postSeed && cur.postSeed.kind === kind ? cur.postSeed : null;
  cur.phase = "busy"; cur.busyText = "Раздаю флоп…";
  render();
  const used = [...cur.cards, ...cur.botCards];
  let flop, perm, board;
  if (seed) ({ flop, perm } = seed);
  for (let t = 0; t < 300; t++) {
    if (!seed || t > 0) {
      const all = POST.index[kind];
      let fresh = all.filter((f) => !POST.seen[kind].has(f));
      if (!fresh.length) { POST.seen[kind].clear(); Store.remove("seen_" + kind); fresh = all; } // всё увидели — новый круг
      const list = t < 100 ? fresh : all;
      flop = list[Math.floor(Math.random() * list.length)];
      const sh = SUIT_UP.split("").sort(() => Math.random() - 0.5);
      perm = { c: sh[0], d: sh[1], h: sh[2], s: sh[3] };
    }
    board = strCards(flop).map(([r, s]) => [r, perm[s]]);
    if (!board.some((c) => used.some((u) => sameCard(c, u)))) break;
    board = null;
  }
  if (!board) return false;
  let lib;
  try { lib = await loadLib(flop, kind); } catch { return false; }
  if (state.cur !== cur) return true;
  markSeen(kind, flop);

  const mapCombo = (h) => strCards(h).map(([r, s]) => r + perm[s]).join("");
  const hands = lib.hands.map((list) => list.map(mapCombo));
  const keys = hands.map((list) => list.map((h) => comboKey(strCards(h))));
  const heroP = pOfPos(cur.heroPos), botP = 1 - heroP;
  const idx = [];
  idx[heroP] = keys[heroP].indexOf(comboKey(cur.cards));
  idx[botP] = keys[botP].indexOf(comboKey(cur.botCards));
  if (idx[0] < 0 || idx[1] < 0) return false; // рука вне диапазона солвера — так не должно быть

  // seed — чтобы «Сыграть заново» повторило борд и прежние случайные выборы бота
  // rv — версия набора ставок: старые раздачи доигрываются со старыми размерами
  const rv = seed && seed.turn ? seed.rv || 1 : 2;
  cur.postSeed = { kind, rv, run: seed ? seed.run : null, flop, perm, turn: seed && seed.turn, river: seed && seed.river, rolls: seed ? seed.rolls : [] };
  cur.post = {
    kind, lib, hands, idx, heroP, botP, board,
    w: hands.map((list) => new Float32Array(list.length).fill(1)),
    street: "flop", path: [], hist: [], base: 0, tree: 0, lead: preLead(kind), agg: null, node: null, botK: 0,
    steps: { SB: [], BB: [] }, // шаги диапазонов на постфлопе для панелей
    thands: null, tw: null,     // руки и веса на тёрне/ривере (порядок как в солвере)
    pot0: lib.pot, stack0: lib.stack, potStreet: lib.pot, bets: { SB: 0, BB: 0 },
  };
  cur.inv = { SB: 0, BB: 0 };
  cur.bubbles = {};
  cur.log.push({ street: `Флоп ${board.map(cardText).join(" ")} · банк ${bbOf(lib.pot)}bb` });
  postNext();
  return true;
}

const cardText = ([r, s]) => (r === "T" ? "10" : r) + SUIT_SYMBOL[s];

// Запрос узла тёрна или ривера: ривер посчитан отдельным деревом, его история начинается с P.base
const nodeMsg = (P, ...next) => ({ cmd: "node", tree: P.tree, hist: [...P.hist.slice(P.base), ...next] });

// ---------- Следующий узел ----------
async function postNext() {
  const cur = state.cur, P = cur.post;
  let node;
  if (P.street === "flop") {
    const key = P.path.join("-");
    const nd = P.lib.nodes[key];
    if (!nd) {
      if (key in P.lib.ends) return startTurn(P.lib.ends[key]);
      return postEnd();
    }
    node = { p: nd.p, a: nd.a, s: nd.s, scale: 100, hands: P.hands[nd.p], w: P.w[nd.p], heroIdx: P.idx[P.heroP], botIdx: P.idx[P.botP] };
  } else {
    let nd;
    try { nd = (await ask(nodeMsg(P))).node; } catch (e) { if (state.cur !== cur) return; return postFail(e); }
    if (state.cur !== cur) return;
    if (nd.t === "end") return postEnd();
    if (nd.t === "chance") return dealRiver(BigInt(nd.mask));
    const keys = nd.hands.map((h) => comboKey(strCards(h)));
    node = { p: nd.p, a: nd.a, s: nd.s, scale: 1000, hands: nd.hands, w: nd.w,
      heroIdx: keys.indexOf(comboKey(cur.cards)), botIdx: keys.indexOf(comboKey(cur.botCards)) };
  }
  P.node = node;
  const pos = posOfP(node.p);
  // Ситуация по сценарию: действия до нужного решения делаются сами
  const sc = cur.script, q = sc && (P.street === "flop" ? sc.flop : sc.hist);
  if (q && q.length) {
    const x = q.shift(), ai = P.street === "flop" ? node.a.indexOf(x) : x;
    if (ai >= 0 && ai < node.a.length) return postApply(ai, pos === cur.heroPos ? "hero" : "bot", true);
  }
  if (pos === cur.heroPos) {
    cur.phase = "hero"; cur.answered = null; cur.turnAt = Date.now();
    render();
  } else {
    cur.phase = "bot";
    render();
    botTimer = setTimeout(() => {
      // Случайный выбор по частотам; при повторе раздачи — тот же «бросок», что и в прошлый раз
      const rolls = cur.postSeed.rolls, k = P.botK++;
      if (rolls[k] === undefined) rolls[k] = Math.random();
      const probs = node.a.map((_, i) => node.s[i][node.botIdx]);
      const total = probs.reduce((a, b) => a + b, 0);
      let r = rolls[k] * total, i = 0;
      while (i < probs.length - 1 && (r -= probs[i]) > 0) i++;
      while (probs[i] === 0 && i > 0) i--;
      postApply(i, "bot");
    }, cur.single ? 350 : BOT_DELAY);
  }
}

function postApply(ai, who, scripted = false) {
  const cur = state.cur, P = cur.post, node = P.node;
  const a = node.a[ai], pos = posOfP(node.p), opp = other(pos);
  const label = postLabel(a, P);
  if (a === "c") P.bets[pos] = P.bets[opp];
  else if ("bra".includes(a[0])) P.bets[pos] = +a.slice(1);
  if (isAggr(a)) P.agg = pos;
  cur.inv[pos] = P.bets[pos] / 10;
  cur.bubbles[pos] = label.replace(/ \(.*\)/, "").replace("bb", "");
  cur.log.push(scripted ? { who, pos, label, pre: true } : { who, pos, label });
  // Шаги для панелей диапазонов: как разошёлся диапазон и что осталось после действия
  const street = STREET_NAME[P.street];
  const hands = P.street === "flop" ? P.hands[node.p] : P.thands[node.p];
  const w = P.street === "flop" ? P.w[node.p] : P.tw[node.p];
  P.steps[pos].push({ type: "post", chip: `${street}: ${posName(pos)}`, title: `${street}: куда уходят руки ${posName(pos)}`, html: postGridHTML(node, P) });
  for (let h = 0; h < w.length; h++) w[h] *= node.s[ai][h] / node.scale;
  const pct = pctW(w);
  P.steps[pos].push({ type: "post", chip: `${shortName(a)} · ${pct}%`, title: `${posName(pos)}: ${label.replace(/ \(.*\)/, "").toLowerCase()} · ${pct}% рук`,
    html: rangeGridHTML(hands, w, postColor(a, node.a)) });
  if (P.street === "flop") P.path.push(a);
  else P.hist.push(ai);
  if (a === "f") return postEnd(pos);
  postNext();
}

// ---------- Ответ героя ----------
function answerPost(ai) {
  const cur = state.cur, P = cur.post, node = P.node;
  if (cur.phase !== "hero" || cur.answered !== null) return;
  const f = node.a.map((_, i) => node.s[i][node.heroIdx] / node.scale);
  const best = f.indexOf(Math.max(...f));
  const ok = f[ai] >= 0.2 || ai === best;
  cur.answered = ai;
  const title = `${STREET_NAME[P.street]}: ${posName(posOfP(node.p))}`;
  cur.decisions.push({
    post: true, title, ok, chosen: node.a[ai], correctName: shortName(node.a[best]),
    freqs: node.a.map((a, i) => ({ code: a, label: postLabel(a, P), color: postColor(a, node.a), f: f[i] })),
    grid: postGridHTML(node, P),
    rangeMix: rangeMixOf(node, P),
    facts: decisionFacts(cur),
  });
  addThinkFacts(cur, cur.decisions[cur.decisions.length - 1]);
  state.session.t++;
  if (ok) state.session.c++;
  if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred(ok ? "success" : "error");
  learnRecord(cur, ok, { chosen: postLabel(node.a[ai], P), best: postLabel(node.a[best], P), f: f[ai], title });
  if (cur.single) {
    // Режим одного решения: сразу показываем ответ
    cur.log.push({ who: "hero", pos: cur.heroPos, label: postLabel(node.a[ai], P) });
    cur.endText = ok ? `Верно! Солвер играет так в ${Math.round(f[ai] * 100)}% случаев`
      : `Ошибка: «${postLabel(node.a[ai], P)}» — солвер так играет в ${Math.round(f[ai] * 100)}% случаев`;
    cur.phase = "done"; cur.revealed = true; cur.sel = cur.decisions.length - 1;
    return render();
  }
  if (!ok) {
    cur.log.push({ who: "hero", pos: cur.heroPos, label: postLabel(node.a[ai], P) });
    cur.endText = `Ошибка: ${STREET_NAME[P.street].toLowerCase()}, «${postLabel(node.a[ai], P)}» — так солвер почти не играет`;
    cur.phase = "done"; cur.revealed = true; cur.sel = cur.decisions.length - 1;
    return render();
  }
  postApply(ai, "hero");
}

// Как солвер играет весь диапазон в этом узле (для ИИ-тренера)
function rangeMixOf(node, P) {
  const m = node.a.map(() => 0); let all = 0;
  node.hands.forEach((h, k) => { const w = node.w[k]; if (w <= 0) return; all += w; node.a.forEach((_, i) => { m[i] += w * node.s[i][k] / node.scale; }); });
  return node.a.map((a, i) => ({ label: postLabel(a, P), f: all ? m[i] / all : 0 }));
}

// Сетка: для каждого класса рук — смесь действий по комбо с учётом весов
function postGridHTML(node, P) {
  const mix = {}, tot = new Array(node.a.length).fill(0);
  let all = 0;
  node.hands.forEach((h, k) => {
    const w = node.w[k];
    if (w <= 0) return;
    const c = classOf(h);
    if (!mix[c]) mix[c] = { w: 0, a: new Array(node.a.length).fill(0) };
    mix[c].w += w;
    node.a.forEach((_, i) => { const v = w * node.s[i][k] / node.scale; mix[c].a[i] += v; tot[i] += v; });
    all += w;
  });
  const colors = node.a.map((a) => postColor(a, node.a));
  const grid = gridHTML((h) => {
    const m = mix[h];
    if (!m || m.w < 1e-6) return DIM;
    let x = 0;
    const stops = m.a.map((v, i) => { const s = x; x += (v / m.w) * 100; return `${colors[i]} ${s.toFixed(1)}% ${x.toFixed(1)}%`; });
    return { bg: `linear-gradient(90deg, ${stops.join(", ")})` };
  });
  const legend = '<div class="legend">' + node.a.map((a, i) =>
    `<span><i style="background:${colors[i]}"></i>${shortName(a)}${a[0] === "b" ? " " + Math.round((+a.slice(1) / P.potStreet) * 100) + "%" : ""} ${all ? Math.round((tot[i] / all) * 100) : 0}%</span>`).join("") + "</div>";
  return grid + legend;
}

// Сетка «что осталось в диапазоне»: яркость клетки = доля комбо этой руки
const pctW = (w) => Math.round((w.reduce((a, b) => a + b, 0) / 1326) * 100);
const hexA = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a.toFixed(2)})`;
function rangeGridHTML(hands, w, color) {
  const sum = {}, cnt = {};
  hands.forEach((h, k) => { const c = classOf(h); cnt[c] = (cnt[c] || 0) + 1; sum[c] = (sum[c] || 0) + w[k]; });
  return gridHTML((h) => {
    const f = cnt[h] ? sum[h] / cnt[h] : 0;
    return f < 0.01 ? DIM : { bg: hexA(color, 0.3 + 0.7 * Math.min(1, f)) };
  }) + simpleLegend([[color, "в диапазоне (ярче — больше комбо руки)"], [DIM.bg, "нет в диапазоне"]]);
}

// ---------- Тёрн ----------
async function startTurn(endPot) {
  const cur = state.cur, P = cur.post;
  P.lead = P.agg; P.agg = null; // кто ставил последним на прошлой улице
  P.potStreet = endPot; P.bets = { SB: 0, BB: 0 }; cur.inv = { SB: 0, BB: 0 }; cur.bubbles = {};
  const seedTurn = cur.postSeed.turn;
  const turn = seedTurn && !usedCards(cur).some((c) => sameCard(c, seedTurn)) ? seedTurn : randomCard(cur);
  cur.postSeed.turn = turn;
  P.board.push(turn);
  P.street = "turn";
  cur.log.push({ street: `Тёрн ${cardText(turn)} · банк ${bbOf(endPot)}bb` });
  const stack = P.stack0 - (endPot - P.pot0) / 2;
  if (stack <= 0) return runout();

  // Диапазоны к тёрну: исходные × частоты действий на флопе
  const tId = cardId(turn);
  const rangeStr = (p) => P.hands[p].map((h, k) => {
    let w = P.w[p][k];
    if (k === P.idx[p] && w < 0.001) w = 0.001;
    if (w < 0.0005 || strCards(h).some((c) => cardId(c) === tId)) return null;
    return `${h}:${Math.min(1, w).toFixed(4)}`;
  }).filter(Boolean).join(",");

  if (!seedTurn) postResetWorker(); // новая раздача — чистый поток; при повторе — оставляем запомненные расчёты
  cur.phase = "busy"; cur.busyText = "Солвер считает тёрн и ривер…";
  render();
  let res;
  try {
    res = await ask({
      cmd: "solve", oop: rangeStr(0), ip: rangeStr(1),
      board: P.board.map((c) => c.join("")).join(""), pot: Math.round(endPot), stack: Math.round(stack), z: cur.postSeed.rv === 2 ? BET_SETS.turn : BET_SETS.old,
    }, (pr) => {
      if (state.cur !== cur) return;
      cur.busyText = `Солвер считает тёрн и ривер… ${(pr.t / 1000).toFixed(0)} c, точность ${pr.expl.toFixed(1)}% банка`;
      const w = document.querySelector("#actions .waiting");
      if (w) w.textContent = cur.busyText;
    });
  } catch (e) { if (state.cur !== cur) return; return postFail(e); }
  if (state.cur !== cur) return;
  // Веса на тёрне продолжают флопные (в порядке рук солвера)
  P.thands = res.hands;
  P.tw = [0, 1].map((p) => {
    const at = new Map(P.hands[p].map((h, k) => [comboKey(strCards(h)), k]));
    return new Float32Array(res.hands[p].map((h) => { const k = at.get(comboKey(strCards(h))); return k === undefined ? 0 : P.w[p][k]; }));
  });
  P.hist = []; P.base = 0; P.tree = res.tree;
  postNext();
}

async function dealRiver(mask) {
  const cur = state.cur, P = cur.post;
  P.lead = P.agg; P.agg = null;
  P.potStreet += P.bets.SB + P.bets.BB; P.bets = { SB: 0, BB: 0 }; cur.inv = { SB: 0, BB: 0 }; cur.bubbles = {};
  const ok = (id) => ((mask >> BigInt(id)) & 1n) === 1n;
  const sr = cur.postSeed.river;
  const river = sr && ok(cardId(sr)) && !usedCards(cur).some((c) => sameCard(c, sr)) ? sr : randomCard(cur, ok);
  cur.postSeed.river = river;
  P.board.push(river);
  P.riverAt = P.hist.length; // где в истории солвера стоит карта ривера
  P.hist.push(cardId(river));
  const rv = cardId(river);
  for (let p = 0; p < 2; p++) P.thands[p].forEach((h, k) => { if (strCards(h).some((c) => cardId(c) === rv)) P.tw[p][k] = 0; });
  P.street = "river";
  cur.log.push({ street: `Ривер ${cardText(river)} · банк ${bbOf(P.potStreet)}bb` });
  if (cur.postSeed.rv === 2 && !(await solveRiver(cur))) return;
  postNext();
}

// Ривер считается заново по дошедшим диапазонам: это доли секунды, зато размеров ставок больше
async function solveRiver(cur) {
  const P = cur.post, keysOf = (l) => l.map((h) => comboKey(strCards(h)));
  const range = (p) => {
    const w = P.tw[p], max = Math.max(...w) || 1, own = comboKey(p === P.heroP ? cur.cards : cur.botCards), keys = keysOf(P.thands[p]);
    return P.thands[p].map((h, k) => { const v = keys[k] === own ? Math.max(w[k] / max, 0.001) : w[k] / max; return v < 0.0005 ? null : `${h}:${Math.min(1, v).toFixed(4)}`; }).filter(Boolean).join(",");
  };
  cur.phase = "busy"; cur.busyText = "Солвер считает ривер…"; render();
  let res;
  try {
    res = await ask({ cmd: "solve", oop: range(0), ip: range(1), board: P.board.map((c) => c.join("")).join(""),
      pot: Math.round(P.potStreet), stack: Math.round(P.stack0 - (P.potStreet - P.pot0) / 2), z: BET_SETS.river });
  } catch (e) { if (state.cur === cur) postFail(e); return false; }
  if (state.cur !== cur) return false;
  P.tw = [0, 1].map((p) => { const at = new Map(keysOf(P.thands[p]).map((x, k) => [x, P.tw[p][k]])); return new Float32Array(keysOf(res.hands[p]).map((x) => at.get(x) || 0)); });
  P.thands = res.hands; P.tree = res.tree; P.base = P.hist.length;
  return true;
}

// Открывает оставшиеся карты после олл-ина; при повторе раздачи выпадают те же
function fillBoard(cur) {
  const P = cur.post, run = cur.postSeed.run || (cur.postSeed.run = {});
  while (P.board.length < 5) {
    const k = P.board.length, c = run[k];
    P.board.push(run[k] = c && !usedCards(cur).some((x) => sameCard(x, c)) ? c : randomCard(cur));
  }
}

function runout() {
  const cur = state.cur, P = cur.post;
  fillBoard(cur);
  cur.log.push({ street: `Доезд: ${P.board.slice(3).map(cardText).join(" ")}` });
  postEnd();
}

// ---------- Конец раздачи ----------
function postEnd(foldedPos = null) {
  const cur = state.cur, P = cur.post;
  const pot = bbOf(P.potStreet + P.bets.SB + P.bets.BB);
  if (foldedPos) {
    cur.endText = foldedPos === cur.heroPos ? `Ты сбросил. Бот забирает банк ${pot}bb` : `Бот сбросил — ты забираешь банк ${pot}bb 💰`;
  } else {
    fillBoard(cur);
    const h = evalHand([...cur.cards, ...P.board]), b = evalHand([...cur.botCards, ...P.board]);
    const c = cmpHand(h, b);
    const desc = `у тебя ${HAND_NAME[h[0]].toLowerCase()}, у бота ${HAND_NAME[b[0]].toLowerCase()}`;
    cur.endText = c > 0 ? `Вскрытие: ты выиграл банк ${pot}bb 💰 (${desc})`
      : c < 0 ? `Вскрытие: бот выиграл банк ${pot}bb (${desc})` : `Вскрытие: делёж банка ${pot}bb (${desc})`;
  }
  cur.phase = "done"; cur.revealed = true; cur.sel = cur.decisions.length - 1;
  render();
}

function postFail(e) {
  const cur = state.cur;
  cur.endText = "Солвер не смог посчитать: " + e.message;
  cur.phase = "done"; cur.revealed = true; cur.sel = cur.decisions.length - 1;
  render();
}
