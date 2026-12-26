// ============================================================
//  HU Preflop Trainer — логика приложения
// ============================================================

const RANKS = "AKQJT98765432";
const SUITS = ["s", "h", "d", "c"];
const SUIT_SYMBOL = { s: "♠", h: "♥", d: "♦", c: "♣" };

// ---------- Действия: название и цвет ----------
const ACTIONS = {
  fold:  { name: "Фолд",    color: "#5b6b7a" },
  check: { name: "Чек",     color: "#2e9e5b" },
  call:  { name: "Колл",    color: "#2e9e5b" },
  limp:  { name: "Лимп",    color: "#2bb3a8" },
  raise: { name: "Рейз",    color: "#e8892b" },
  "3bet":{ name: "3-бет",   color: "#e05a3a" },
  "4bet":{ name: "4-бет",   color: "#d6336c" },
  allin: { name: "Олл-ин",  color: "#a3195b" },
};

// ---------- Все 169 рук ----------
function handAt(i, j) {
  if (i === j) return RANKS[i] + RANKS[j];
  if (i < j) return RANKS[i] + RANKS[j] + "s";
  return RANKS[j] + RANKS[i] + "o";
}
const ALL_HANDS = [];
for (let i = 0; i < 13; i++) for (let j = 0; j < 13; j++) ALL_HANDS.push(handAt(i, j));

function combos(hand) {
  if (hand.length === 2) return 6;
  return hand[2] === "s" ? 4 : 12;
}

// ---------- Парсер записи диапазонов ----------
function expandToken(tok) {
  tok = tok.trim();
  if (!tok) return [];
  const out = [];
  const r = (c) => RANKS.indexOf(c);

  if (tok.includes("-")) {
    const [a, b] = tok.split("-").map((s) => s.trim());
    if (a[0] === a[1]) { // пары 55-99
      const lo = Math.min(r(a[0]), r(b[0])), hi = Math.max(r(a[0]), r(b[0]));
      for (let k = lo; k <= hi; k++) out.push(RANKS[k] + RANKS[k]);
    } else { // A5s-A2s
      const first = r(a[0]), suf = a.slice(2);
      const lo = Math.min(r(a[1]), r(b[1])), hi = Math.max(r(a[1]), r(b[1]));
      for (let k = lo; k <= hi; k++) out.push(...withSuffix(RANKS[first] + RANKS[k], suf));
    }
  } else if (tok.endsWith("+")) {
    const t = tok.slice(0, -1);
    if (t[0] === t[1]) { // 22+
      for (let k = r(t[0]); k >= 0; k--) out.push(RANKS[k] + RANKS[k]);
    } else { // A2s+, T8o+
      const first = r(t[0]), suf = t.slice(2);
      for (let k = r(t[1]); k > first; k--) out.push(...withSuffix(RANKS[first] + RANKS[k], suf));
    }
  } else {
    if (tok[0] === tok[1]) out.push(tok.slice(0, 2));
    else out.push(...withSuffix(tok.slice(0, 2), tok.slice(2)));
  }
  return out;
}
function withSuffix(base, suf) {
  return suf ? [base + suf] : [base + "s", base + "o"];
}
function parseRange(str) {
  const set = new Set();
  str.split(",").forEach((t) => expandToken(t).forEach((h) => set.add(h)));
  return set;
}

// Стратегия: рука -> действие
function buildStrategy(def) {
  const sets = def.order.map(([act, str]) => [act, parseRange(str)]);
  const strat = {};
  for (const h of ALL_HANDS) {
    strat[h] = def.rest;
    for (const [act, set] of sets) if (set.has(h)) { strat[h] = act; break; }
  }
  return strat;
}


// ---------- Описание спотов ----------
// hero — кто принимает решение в споте.
// history — действия до этого спота по порядку: [спот, действие].
// Из history же строится дерево полной раздачи: последнее действие в history ведёт в этот спот.
const F = ["fold", "Фолд"];
const SPOT_DEFS = {
  100: [
    { id: "SB_OPEN", title: "SB открывает", hero: "SB", heroInv: 0.5, oppInv: 1,
      actions: [F, ["raise", "Рейз 2.5bb"]] },
    { id: "BB_VS_RAISE", title: "BB против рейза", hero: "BB", heroInv: 1, oppInv: 2.5,
      oppBubble: "Рейз 2.5", actions: [F, ["call", "Колл 2.5bb"], ["3bet", "3-бет 10bb"]],
      history: [["SB_OPEN", "raise"]] },
    { id: "SB_VS_3BET", title: "SB против 3-бета", hero: "SB", heroInv: 2.5, oppInv: 10,
      heroBubble: "Рейз 2.5", oppBubble: "3-бет 10",
      actions: [F, ["call", "Колл 10bb"], ["4bet", "4-бет 22bb"]],
      history: [["SB_OPEN", "raise"], ["BB_VS_RAISE", "3bet"]] },
    { id: "BB_VS_4BET", title: "BB против 4-бета", hero: "BB", heroInv: 10, oppInv: 22,
      heroBubble: "3-бет 10", oppBubble: "4-бет 22",
      actions: [F, ["call", "Колл 22bb"], ["allin", "Олл-ин 100bb"]],
      history: [["SB_OPEN", "raise"], ["BB_VS_RAISE", "3bet"], ["SB_VS_3BET", "4bet"]] },
    { id: "SB_VS_5BET", title: "SB против 5-бет пуша", hero: "SB", heroInv: 22, oppInv: 100,
      heroBubble: "4-бет 22", oppBubble: "Олл-ин 100",
      actions: [F, ["call", "Колл 100bb"]],
      history: [["SB_OPEN", "raise"], ["BB_VS_RAISE", "3bet"], ["SB_VS_3BET", "4bet"], ["BB_VS_4BET", "allin"]] },
  ],
  40: [
    { id: "SB_OPEN", title: "SB открывает", hero: "SB", heroInv: 0.5, oppInv: 1,
      actions: [F, ["limp", "Лимп 1bb"], ["raise", "Рейз 2.2bb"]] },
    { id: "BB_VS_RAISE", title: "BB против рейза", hero: "BB", heroInv: 1, oppInv: 2.2,
      oppBubble: "Рейз 2.2", actions: [F, ["call", "Колл 2.2bb"], ["3bet", "3-бет 8bb"]],
      history: [["SB_OPEN", "raise"]] },
    { id: "BB_VS_LIMP", title: "BB против лимпа", hero: "BB", heroInv: 1, oppInv: 1,
      oppBubble: "Лимп", actions: [["check", "Чек"], ["raise", "Рейз 4bb"]],
      history: [["SB_OPEN", "limp"]] },
    { id: "SB_VS_3BET", title: "SB против 3-бета", hero: "SB", heroInv: 2.2, oppInv: 8,
      heroBubble: "Рейз 2.2", oppBubble: "3-бет 8",
      actions: [F, ["call", "Колл 8bb"], ["allin", "Олл-ин 40bb"]],
      history: [["SB_OPEN", "raise"], ["BB_VS_RAISE", "3bet"]] },
    { id: "SB_LIMP_VS_ISO", title: "SB лимп против изоляции", hero: "SB", heroInv: 1, oppInv: 4,
      heroBubble: "Лимп", oppBubble: "Рейз 4",
      actions: [F, ["call", "Колл 4bb"], ["allin", "Олл-ин 40bb"]],
      history: [["SB_OPEN", "limp"], ["BB_VS_LIMP", "raise"]] },
    { id: "BB_VS_3BET_JAM", title: "BB: 3-бет против пуша", hero: "BB", heroInv: 8, oppInv: 40,
      heroBubble: "3-бет 8", oppBubble: "Олл-ин 40",
      actions: [F, ["call", "Колл 40bb"]],
      history: [["SB_OPEN", "raise"], ["BB_VS_RAISE", "3bet"], ["SB_VS_3BET", "allin"]] },
    { id: "BB_ISO_VS_JAM", title: "BB: изоляция против пуша", hero: "BB", heroInv: 4, oppInv: 40,
      heroBubble: "Рейз 4", oppBubble: "Олл-ин 40",
      actions: [F, ["call", "Колл 40bb"]],
      history: [["SB_OPEN", "limp"], ["BB_VS_LIMP", "raise"], ["SB_LIMP_VS_ISO", "allin"]] },
  ],
  20: [
    { id: "SB_OPEN", title: "SB открывает", hero: "SB", heroInv: 0.5, oppInv: 1,
      actions: [F, ["limp", "Лимп 1bb"], ["raise", "Рейз 2bb"], ["allin", "Олл-ин 20bb"]] },
    { id: "BB_VS_RAISE", title: "BB против рейза", hero: "BB", heroInv: 1, oppInv: 2,
      oppBubble: "Рейз 2", actions: [F, ["call", "Колл 2bb"], ["allin", "Олл-ин 20bb"]],
      history: [["SB_OPEN", "raise"]] },
    { id: "BB_VS_LIMP", title: "BB против лимпа", hero: "BB", heroInv: 1, oppInv: 1,
      oppBubble: "Лимп", actions: [["check", "Чек"], ["raise", "Рейз 3.5bb"], ["allin", "Олл-ин 20bb"]],
      history: [["SB_OPEN", "limp"]] },
    { id: "BB_VS_JAM", title: "BB против пуша", hero: "BB", heroInv: 1, oppInv: 20,
      oppBubble: "Олл-ин 20", actions: [F, ["call", "Колл 20bb"]],
      history: [["SB_OPEN", "allin"]] },
    { id: "SB_LIMP_VS_ISO", title: "SB лимп против изоляции", hero: "SB", heroInv: 1, oppInv: 3.5,
      heroBubble: "Лимп", oppBubble: "Рейз 3.5",
      actions: [F, ["call", "Колл 3.5bb"], ["allin", "Олл-ин 20bb"]],
      history: [["SB_OPEN", "limp"], ["BB_VS_LIMP", "raise"]] },
    { id: "SB_VS_JAM", title: "SB: рейз против пуша", hero: "SB", heroInv: 2, oppInv: 20,
      heroBubble: "Рейз 2", oppBubble: "Олл-ин 20", actions: [F, ["call", "Колл 20bb"]],
      history: [["SB_OPEN", "raise"], ["BB_VS_RAISE", "allin"]] },
    { id: "SB_LIMP_VS_JAM", title: "SB: лимп против пуша", hero: "SB", heroInv: 1, oppInv: 20,
      heroBubble: "Лимп", oppBubble: "Олл-ин 20", actions: [F, ["call", "Колл 20bb"]],
      history: [["SB_OPEN", "limp"], ["BB_VS_LIMP", "allin"]] },
    { id: "BB_ISO_VS_JAM", title: "BB: изоляция против пуша", hero: "BB", heroInv: 3.5, oppInv: 20,
      heroBubble: "Рейз 3.5", oppBubble: "Олл-ин 20", actions: [F, ["call", "Колл 20bb"]],
      history: [["SB_OPEN", "limp"], ["BB_VS_LIMP", "raise"], ["SB_LIMP_VS_ISO", "allin"]] },
  ],
};

const other = (pos) => (pos === "SB" ? "BB" : "SB");

// Шаги сужения диапазона игрока pos по фактическим действиям path
function buildSteps(stack, pos, path) {
  let r = ALL_HANDS.slice();
  const steps = [{ type: "start", range: r }];
  for (const [id, act] of path) {
    const ref = SPOTS[stack][id];
    if (ref.hero !== pos) continue;
    steps.push({ type: "decision", ref, range: r });
    r = r.filter((h) => ref.strat[h] === act);
    steps.push({ type: "chosen", ref, act, range: r });
  }
  return steps;
}

// Готовим стратегии, диапазоны и дерево раздачи
const SPOTS = {};
const NEXT = {}; // NEXT[stack]["SPOT:действие"] = следующий спот
for (const stack of Object.keys(SPOT_DEFS)) {
  SPOTS[stack] = {}; NEXT[stack] = {};
  for (const def of SPOT_DEFS[stack]) {
    SPOTS[stack][def.id] = { ...def, history: def.history || [], stack: +stack, strat: buildStrategy(RANGES[stack][def.id]) };
  }
  for (const spot of Object.values(SPOTS[stack])) {
    spot.oppPos = other(spot.hero);
    const heroSteps = buildSteps(stack, spot.hero, spot.history);
    spot.heroRange = heroSteps[heroSteps.length - 1].range;
    spot.heroNarrowed = heroSteps.length > 1;
    spot.oppSteps = buildSteps(stack, spot.oppPos, spot.history);
    spot.facingAllin = (spot.oppBubble || "").startsWith("Олл-ин");
    const last = spot.history[spot.history.length - 1];
    if (last) NEXT[stack][last[0] + ":" + last[1]] = spot.id;
  }
}

// ---------- Хранилище: Telegram CloudStorage или localStorage ----------
const tg = window.Telegram && window.Telegram.WebApp;
const useCloud = !!(tg && tg.CloudStorage && tg.isVersionAtLeast && tg.isVersionAtLeast("6.9"));

const Store = {
  get(key) {
    return new Promise((res) => {
      if (useCloud) tg.CloudStorage.getItem(key, (err, v) => res(err ? null : v || null));
      else { try { res(localStorage.getItem(key)); } catch { res(null); } }
    });
  },
  set(key, val) {
    if (useCloud) tg.CloudStorage.setItem(key, val, () => {});
    else { try { localStorage.setItem(key, val); } catch {} }
  },
  remove(key) {
    if (useCloud) tg.CloudStorage.removeItem(key, () => {});
    else { try { localStorage.removeItem(key); } catch {} }
  },
};

// ---------- Состояние ----------
// mode: "play" — раздача с самого начала; "spot" — раздача с выбранного спота (дальше тоже доигрывается)
const state = {
  stack: 100,
  mode: "play",
  playPos: "RANDOM", // RANDOM / SB / BB
  spotFilter: "ALL",
  showOpp: false,
  showMe: false,
  showBk: false,
  weakMode: false,
  oppStep: 0,
  oppStepsLen: 0,
  stats: {},
  cur: null,
  session: { c: 0, t: 0 },
};
const isPlay = () => state.mode === "play";

const statKey = (stack, id) => `${stack}_${id}`;
function statOf(stack, id) {
  const k = statKey(stack, id);
  if (!state.stats[k]) state.stats[k] = { c: 0, t: 0, m: {} };
  return state.stats[k];
}
function saveStat(stack, id) {
  Store.set("st_" + statKey(stack, id), JSON.stringify(statOf(stack, id)));
}
function saveSettings() {
  Store.set("settings2", JSON.stringify({
    stack: state.stack, mode: state.mode, playPos: state.playPos, spotFilter: state.spotFilter, showOpp: state.showOpp, showMe: state.showMe, showBk: state.showBk, weakMode: state.weakMode,
  }));
}

async function loadAll() {
  const s = await Store.get("settings2");
  if (s) { try { Object.assign(state, JSON.parse(s)); } catch {} }
  if (!SPOT_DEFS[state.stack]) state.stack = 100;
  if (state.spotFilter !== "ALL" && !SPOTS[state.stack][state.spotFilter]) state.spotFilter = "ALL";
  if (!["RANDOM", "SB", "BB"].includes(state.playPos)) state.playPos = "RANDOM";
  if (!["play", "spot", "quick", "learn"].includes(state.mode)) state.mode = "play";
  const jobs = [];
  for (const stack of Object.keys(SPOTS)) for (const id of Object.keys(SPOTS[stack])) {
    jobs.push(Store.get("st_" + statKey(stack, id)).then((v) => {
      if (v) { try { state.stats[statKey(stack, id)] = JSON.parse(v); } catch {} }
    }));
  }
  await Promise.all(jobs);
}

// ---------- Карты ----------
function weightedPick(items, weightFn) {
  const total = items.reduce((s, x) => s + weightFn(x), 0);
  let r = Math.random() * total;
  for (const x of items) { r -= weightFn(x); if (r <= 0) return x; }
  return items[items.length - 1];
}

function makeCards(hand, used = []) {
  for (let t = 0; t < 30; t++) {
    const sh = SUITS.slice().sort(() => Math.random() - 0.5);
    const a = hand[0], b = hand[1];
    const cards = hand.length === 2 || hand[2] === "o"
      ? [[a, sh[0]], [b, sh[1]]]
      : [[a, sh[0]], [b, sh[0]]];
    if (!cards.some(([r, s]) => used.some(([r2, s2]) => r === r2 && s === s2))) return cards;
  }
  return null; // не нашлось масти без пересечения
}

// ---------- Раздача: отдельный спот ----------
function availableSpots() {
  const all = Object.values(SPOTS[state.stack]);
  return state.spotFilter === "ALL" ? all : all.filter((s) => s.id === state.spotFilter);
}

function deal(replay = false) {
  stopPlay();
  clearTimeout(botTimer);
  const prev = replay && state.cur ? state.cur : null;
  if (!prev) postAbort();
  if (prev && prev.mode === "play") {
    dealPlay(prev);
    Object.assign(state.cur, { stopAt: prev.stopAt, single: prev.single }); // переигровка курса — тоже до той же ситуации
    return render();
  }
  if (prev && prev.mode === "spot") return startSpot(prev.startSpot, prev.hand, prev.cards, prev);
  if (prev && prev.mode === "sit") return startSituation(prev.sit, { single: prev.single, courseLevel: prev.courseLevel, postSeed: prev.single ? null : prev.postSeed });
  if (learnDeal()) return;
  if (isPlay()) return dealPlay();

  const spots = availableSpots();
  let spot, hand;
  if (state.weakMode) {
    const cands = [];
    for (const sp of spots) {
      const m = statOf(state.stack, sp.id).m;
      for (const [h, n] of Object.entries(m)) if (n > 0 && sp.heroRange.includes(h)) cands.push([sp, h, n]);
    }
    if (cands.length) [spot, hand] = weightedPick(cands, (x) => x[2]);
    else toast("Ошибок для повторения нет — раздаю обычные руки");
  }
  if (!spot) {
    spot = spots[Math.floor(Math.random() * spots.length)];
    hand = weightedPick(spot.heroRange, combos);
  }
  startSpot(spot, hand, makeCards(hand));
}

// Раздача с середины: действия до спота уже сделаны, бот держит руку из своего диапазона на этот момент
function startSpot(spot, hand, cards, prev = null) {
  const heroPos = spot.hero, stack = spot.stack;
  let botHand, botCards;
  if (prev) ({ botHand, botCards } = prev);
  else {
    const oppRange = spot.oppSteps[spot.oppSteps.length - 1].range;
    do { botHand = weightedPick(oppRange, combos); botCards = makeCards(botHand, cards); } while (!botCards);
  }
  const cur = state.cur = {
    mode: "spot", startSpot: spot, stack, heroPos, hand, cards, botHand, botCards,
    spot, phase: "hero", answered: null,
    inv: { SB: 0.5, BB: 1 }, bubbles: {}, path: [], log: [], decisions: [], sel: 0,
    revealed: false, endText: "", postSeed: prev ? prev.postSeed : null,
  };
  // Восстанавливаем, что было до спота
  for (const [id, act] of spot.history) {
    const ref = SPOTS[stack][id];
    const label = labelOf(ref, act);
    const amt = amountOf(label);
    if (amt !== null) cur.inv[ref.hero] = amt;
    cur.bubbles[ref.hero] = label.replace("bb", "");
    cur.path.push([id, act]);
    cur.log.push({ who: ref.hero === heroPos ? "hero" : "bot", pos: ref.hero, label, pre: true });
  }
  PANELS.opp.len = PANELS.me.len = 0;
  render();
}

// ---------- Раздача: полная (играешь с начала) ----------
let botTimer = null;
const BOT_DELAY = 800; // пауза перед ходом бота, мс

// prev — прошлая раздача, если играем её заново
function dealPlay(prev = null) {
  const stack = prev ? prev.stack : state.stack;
  let heroPos, hand, cards, botHand, botCards;
  if (prev) {
    ({ heroPos, hand, cards, botHand, botCards } = prev);
  } else {
    heroPos = state.playPos !== "RANDOM" ? state.playPos : (Math.random() < 0.5 ? "SB" : "BB");
    do {
      hand = weightedPick(ALL_HANDS, combos);
      cards = makeCards(hand);
      botHand = weightedPick(ALL_HANDS, combos);
      botCards = makeCards(botHand, cards);
    } while (!botCards);
  }

  state.cur = {
    mode: "play", stack, heroPos, hand, cards, botHand, botCards,
    spot: null, phase: "bot", answered: null,
    inv: { SB: 0.5, BB: 1 }, bubbles: {}, path: [], log: [], decisions: [], sel: 0,
    revealed: false, endText: "", postSeed: prev ? prev.postSeed : null,
  };
  PANELS.opp.len = PANELS.me.len = 0;
  goTo(SPOTS[stack].SB_OPEN, true);
}

// Переход к споту: решает герой или бот
function goTo(spot, first = false) {
  const cur = state.cur;
  if (spot.hero === cur.heroPos) {
    cur.spot = spot; cur.phase = "hero"; cur.turnAt = Date.now(); cur.answered = null;
    render();
  } else {
    cur.phase = "bot";
    render();
    botTimer = setTimeout(() => {
      const act = spot.strat[cur.botHand];
      // Если бот на SB сбрасывает сразу — для тебя нет решения, раздаём заново
      if (first && act === "fold") return dealPlay();
      applyAction(spot, act, "bot");
    }, first ? 400 : BOT_DELAY);
  }
}

function labelOf(spot, act) { return spot.actions.find((a) => a[0] === act)[1]; }
const amountOf = (label) => { const m = label.match(/([\d.]+)bb/); return m ? +m[1] : null; };

function applyAction(spot, act, who) {
  const cur = state.cur;
  const pos = spot.hero;
  const label = labelOf(spot, act);
  const amt = amountOf(label);
  if (amt !== null) cur.inv[pos] = amt;
  cur.bubbles[pos] = label.replace("bb", "");
  cur.path.push([spot.id, act]);
  cur.log.push({ who, pos, label });

  const next = NEXT[cur.stack][spot.id + ":" + act];
  if (next) return goTo(SPOTS[cur.stack][next]);
  finishHand(spot, act, who);
}

function finishHand(spot, act, who) {
  const cur = state.cur;
  const postKind = act === "call" ? kindAfter(cur.stack, spot.id) : null;
  if (postKind && postAvailable(postKind) && !cur.postTried) {
    cur.postTried = true;
    startPostflop(postKind).then((ok) => { if (!ok && state.cur === cur) finishHand(spot, act, who); });
    return;
  }
  const pot = fmt(cur.inv.SB + cur.inv.BB);
  if (act === "fold") {
    cur.endText = who === "hero" ? `Ты сбросил. Бот забирает банк ${pot}` : `Бот сбросил — ты забираешь банк ${pot} 💰`;
  } else if (spot.facingAllin) {
    cur.endText = `Олл-ин и колл — вскрываемся! Банк ${pot}`;
  } else {
    cur.endText = `Префлоп сыгран, дальше флоп. Банк ${pot}`;
  }
  cur.phase = "done";
  cur.revealed = true;
  cur.sel = cur.decisions.length - 1;
  render();
}

// ---------- Ответ героя ----------
function answer(action) {
  const cur = state.cur;
  if (!cur || cur.phase !== "hero" || cur.answered) return;
  if (cur.post) return answerPost(+action);
  const sp = cur.spot;
  const correct = sp.strat[cur.hand];
  const ok = action === correct;
  cur.answered = action;
  cur.decisions.push({ spot: sp, chosen: action, correct, ok });

  const st = statOf(sp.stack, sp.id);
  st.t++; state.session.t++;
  if (ok) {
    st.c++; state.session.c++;
    if (st.m[cur.hand]) { st.m[cur.hand]--; if (!st.m[cur.hand]) delete st.m[cur.hand]; }
  } else {
    st.m[cur.hand] = (st.m[cur.hand] || 0) + 1;
  }
  saveStat(sp.stack, sp.id);
  learnRecord(cur, ok, { chosen: ACTIONS[action].name, best: ACTIONS[correct].name, f: ok ? 1 : 0, title: sp.title });
  if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred(ok ? "success" : "error");

  if (cur.stopAt === sp.id) {
    // Курс: тренируемая ситуация сыграна — дальше раздачу не ведём
    cur.log.push({ who: "hero", pos: cur.heroPos, label: labelOf(sp, action) });
    cur.endText = ok ? `Верно: «${ACTIONS[correct].name}» в споте «${sp.title}»` : `Ошибка в споте «${sp.title}»`;
    cur.phase = "done"; cur.revealed = true; cur.sel = cur.decisions.length - 1;
    return render();
  }

  if (!ok) {
    // Ошибка — раздача останавливается
    cur.log.push({ who: "hero", pos: cur.heroPos, label: labelOf(sp, action) });
    cur.endText = `Ошибка в споте «${sp.title}» — раздача остановлена`;
    cur.phase = "done"; cur.revealed = true; cur.sel = cur.decisions.length - 1;
    return render();
  }
  applyAction(sp, action, "hero");
}

// ---------- Отрисовка ----------
const $ = (sel) => document.querySelector(sel);
const fmt = (x) => (Math.round(x * 10) / 10) + "bb";

function cardHTML([rank, suit], extra = "") {
  const red = suit === "h" || suit === "d" ? " red" : "";
  const r = rank === "T" ? "10" : rank;
  return `<div class="card${red} ${extra}"><span class="cr">${r}</span><span class="cs">${SUIT_SYMBOL[suit]}</span></div>`;
}
const backHTML = () => `<div class="card back small"></div>`;

function chipsHTML(amount) {
  if (!amount) return "";
  return `<div class="bet"><span class="chip"></span>${fmt(amount)}</div>`;
}

// Сетка 13×13. Во всех сетках отмечаются твоя рука и (после вскрытия) рука бота.
function gridHTML(cellFn) {
  const cur = state.cur;
  const mine = cur && cur.hand, bot = cur && cur.revealed ? cur.botHand : null;
  let html = '<div class="grid">';
  for (let i = 0; i < 13; i++) for (let j = 0; j < 13; j++) {
    const h = handAt(i, j);
    const { bg, dim } = cellFn(h);
    const mark = h === mine ? " hl" : h === bot ? " hlbot" : "";
    html += `<div class="cell${dim ? " dim" : ""}${mark}" style="background:${bg}">${h}</div>`;
  }
  html += "</div>";
  if (mine) html += `<div class="marks"><span><i class="m-hl"></i>твоя рука ${mine}</span>${bot && bot !== mine ? `<span><i class="m-bot"></i>рука бота ${bot}</span>` : ""}</div>`;
  return html;
}
// Легенда из готовых пунктов [цвет, подпись]
const simpleLegend = (items) => '<div class="legend">' + items.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join("") + "</div>";

function legendHTML(actionKeys, strat, filterSet) {
  const base = filterSet ? [...filterSet].reduce((s, h) => s + combos(h), 0) : 1326;
  return '<div class="legend">' + actionKeys.map((a) => {
    let c = 0;
    for (const h of ALL_HANDS) if ((!filterSet || filterSet.has(h)) && strat[h] === a) c += combos(h);
    const pct = base ? Math.round((c / base) * 100) : 0;
    return `<span><i style="background:${ACTIONS[a].color}"></i>${ACTIONS[a].name} ${pct}%</span>`;
  }).join("") + "</div>";
}

// Сколько осталось в стеке у игрока
function stackLeft(pos) {
  const cur = state.cur, P = cur.post;
  if (!P) return cur.stack - (cur.inv[pos] || 0);
  return (P.stack0 - (P.potStreet - P.pot0) / 2 - P.bets[pos]) / 10;
}

const posLabel = (pos) => (pos !== "SB" ? "BB" : state.cur.six ? "BTN" : "SB<small>BTN</small>");

function render() {
  renderControls();
  const cur = state.cur;
  if (!cur) return;
  const heroPos = cur.heroPos, oppPos = other(heroPos);
  const stack = cur.stack;

  // Соперник
  const oppCards = cur.revealed ? cur.botCards.map((c) => cardHTML(c, "small")).join("") : backHTML() + backHTML();
  $("#oppSeat").innerHTML = `
    ${oppCards ? `<div class="cards opp-cards">${oppCards}</div>` : ""}
    <div class="avatar${cur.phase === "bot" ? " thinking" : ""}">${posLabel(oppPos)}</div>
    <div class="stack">${fmt(stackLeft(oppPos))}</div>
    ${cur.bubbles[oppPos] ? `<div class="bubble">${cur.bubbles[oppPos]}</div>` : ""}`;
  $("#oppSeat").classList.toggle("with-cards", !!oppCards);
  $("#oppBet").innerHTML = chipsHTML(cur.inv[oppPos]);
  const P = cur.post;
  $("#board").innerHTML = P ? P.board.map((c) => cardHTML(c, "small")).join("") : "";
  $("#pot").classList.toggle("with-board", !!P);
  document.querySelector(".table").classList.toggle("post", !!P);
  $("#heroBet").innerHTML = chipsHTML(cur.inv[heroPos]);
  $("#heroSeat").innerHTML = `
    ${cur.bubbles[heroPos] ? `<div class="bubble hero">${cur.bubbles[heroPos]}</div>` : ""}
    <div class="cards">${cur.cards.map((c) => cardHTML(c)).join("")}</div>
    <div class="me-row"><div class="avatar me">${posLabel(heroPos)}</div>
    <div class="stack">${fmt(stackLeft(heroPos))}</div></div>`;
  $("#pot").textContent = "Банк " + fmt(P ? P.potStreet / 10 : cur.inv.SB + cur.inv.BB);
  $("#dealer").className = "dealer " + (heroPos === "SB" ? "hero-side" : "opp-side");
  const now = cur.phase === "hero" ? " · сейчас: " + (P ? STREET_NAME[P.street] : cur.spot.title) : "";
  $("#spotTitle").textContent = cur.mode === "play"
    ? `Раздача с начала · ${stack}bb · ты на ${heroPos}${now}`
    : cur.mode === "sit"
      ? `${KINDS[cur.sit.kind].title} · ты на ${posName(heroPos)}${now}`
      : `Старт со спота «${cur.startSpot.title}» · ${stack}bb${cur.spot !== cur.startSpot ? now : ""}`;

  // Кнопки действий
  const actBox = $("#actions");
  if (cur.phase === "bot") {
    actBox.innerHTML = `<div class="waiting">Соперник думает…</div>`;
  } else if (cur.phase === "busy") {
    actBox.innerHTML = `<div class="waiting">${cur.busyText}</div>`;
  } else if (P && P.node && (cur.phase === "hero" || (cur.phase === "done" && P.node.p === P.heroP && cur.decisions.length && (cur.single || !cur.decisions[cur.decisions.length - 1].ok)))) {
    const nd = P.node;
    const best = nd.a.reduce((b, _, i) => (nd.s[i][nd.heroIdx] > nd.s[b][nd.heroIdx] ? i : b), 0);
    const showAns = cur.answered !== null && cur.answered !== undefined;
    actBox.innerHTML = nd.a.map((a, i) => {
      let cls = "";
      if (showAns) cls = i === best ? " right" : i === cur.answered ? (cur.decisions[cur.decisions.length - 1].ok ? "" : " wrong") : " faded";
      return `<button class="act${cls}" data-act="${i}" style="--c:${postColor(a, nd.a)}" ${showAns ? "disabled" : ""}>${postLabel(a, P)}</button>`;
    }).join("");
  } else if (P) {
    actBox.innerHTML = "";
  } else {
    const sp = cur.spot;
    actBox.innerHTML = sp.actions.map(([key, label]) => {
      let cls = "";
      if (cur.answered) {
        if (key === sp.strat[cur.hand]) cls = " right";
        else if (key === cur.answered) cls = " wrong";
        else cls = " faded";
      }
      return `<button class="act${cls}" data-act="${key}" style="--c:${ACTIONS[key].color}" ${cur.answered ? "disabled" : ""}>${label}</button>`;
    }).join("");
  }

  renderOppRange();
  renderFeedback();
  renderLearnBar();

  const s = state.session;
  $("#session").textContent = s.t ? `Решений: ${s.c}/${s.t} (${Math.round(s.c / s.t * 100)}%)` : "Решений: 0/0";
  renderFlopProgress();
}

function renderFlopProgress() {
  const box = $("#flopProg");
  const p = flopProgress();
  box.hidden = !p;
  if (!p) return;
  box.innerHTML = `<div class="fp-text">Новых флопов осталось: <b>${p.total - p.seen}</b> из ${p.total} <span class="fp-hint">· уменьшается, когда раздача доходит до флопа</span></div>` +
    `<div class="fp-bar"><div style="width:${(p.seen / p.total * 100).toFixed(1)}%"></div></div>`;
}

function renderFeedback() {
  const cur = state.cur;
  const fb = $("#feedback");
  const showLog = cur.log.length > 0;
  const done = cur.phase === "done";

  if (!done && !showLog) {
    fb.hidden = true;
    if (tg && tg.MainButton) tg.MainButton.hide();
    return;
  }
  fb.hidden = false;
  let html = "";

  if (done) {
    const allOk = cur.decisions.every((d) => d.ok);
    html += `<div class="verdict ${allOk ? "ok" : "bad"}">${allOk ? "✅" : "❌"} ${cur.endText}</div>`;
    html += ruleCardHTML(cur);
    html += `<div class="done-btns"><button id="replayBtn" class="replay">↺ Сыграть заново</button><button id="nextBtn" class="next">${cur.single ? "Следующее решение →" : "Следующая раздача →"}</button></div>`;
    html += `<div class="done-btns"><button id="coachBtn" class="coach-btn">🤖 Разбор с ИИ-тренером</button><button id="favAdd" class="fav-btn${cur.favId ? " on" : ""}">${cur.favId ? "★ В избранном" : "☆ В избранное"}</button></div>`;
  }

  if (showLog) {
    html += `<div class="box-title">Ход раздачи${done && cur.decisions.length > 1 ? " — нажми на своё решение, чтобы увидеть сетку" : ""}</div><div class="log">`;
    let di = 0;
    for (const e of cur.log) {
      if (e.street) {
        html += `<div class="log-row street"><span>${e.street}</span></div>`;
      } else if (e.pre) {
        html += `<div class="log-row pre"><span class="who">${e.who === "hero" ? "Ты" : "Бот"} (${posName(e.pos)})</span><span>${e.label}</span><span class="mark">до старта</span></div>`;
      } else if (e.who === "hero") {
        const d = cur.decisions[di];
        const idx = di++;
        const mark = d ? (d.ok ? "✅" : "❌") : "";
        const clickable = done && d;
        html += `<div class="log-row hero${clickable ? " click" : ""}${done && idx === cur.sel ? " on" : ""}" ${clickable ? `data-dec="${idx}"` : ""}>
          <span class="who">Ты (${posName(e.pos)})</span><span>${e.label}</span><span class="mark">${mark}${d && !d.ok ? ` верно: ${d.post ? d.correctName : ACTIONS[d.correct].name}` : ""}</span></div>`;
      } else {
        html += `<div class="log-row"><span class="who">Бот (${posName(e.pos)})</span><span>${e.label}</span><span></span></div>`;
      }
    }
    html += "</div>";
  }

  const dSel = done && cur.decisions.length ? cur.decisions[Math.max(0, cur.sel)] : null;
  if (dSel && dSel.post) {
    html += `<div class="box-title grid-title">${dSel.title} — твоя рука: ${dSel.freqs.map((x) =>
      `<span class="freq" style="--c:${x.color}">${x.label} ${Math.round(x.f * 100)}%</span>`).join(" ")}</div>
      <div class="box-title">Стратегия всего диапазона (доля цвета = частота действия)</div>${dSel.grid}`;
  } else if (done && cur.decisions.length) {
    const d = cur.decisions[Math.max(0, cur.sel)];
    const sp = d.spot;
    const heroSet = sp.heroNarrowed ? new Set(sp.heroRange) : null;
    const keys = sp.actions.map((a) => a[0]);
    html += `<div class="box-title grid-title">Твоя стратегия: ${sp.title}${heroSet ? " (руки, которые сюда доходят)" : ""}</div>
      ${gridHTML((h) => heroSet && !heroSet.has(h) ? DIM : { bg: ACTIONS[sp.strat[h]].color })}
      ${legendHTML(keys, sp.strat, heroSet)}`;
  }
  fb.innerHTML = html;

  if (done) {
    $("#nextBtn").onclick = () => deal();
    $("#replayBtn").onclick = () => deal(true);
    $("#coachBtn").onclick = openCoach;
    $("#favAdd").onclick = toggleFav;
    if (tg && tg.MainButton) { tg.MainButton.setText("Следующая раздача"); tg.MainButton.show(); }
  } else if (tg && tg.MainButton) tg.MainButton.hide();
}

function renderControls() {
  document.querySelectorAll("#stackSel button").forEach((b) =>
    b.classList.toggle("on", +b.dataset.stack === state.stack));
  document.querySelectorAll("#modeSel button").forEach((b) =>
    b.classList.toggle("on", b.dataset.mode === state.mode));
  const sel = $("#spotSel");
  const learnMode = state.mode === "quick" || state.mode === "learn";
  $("#stackSel").hidden = learnMode;
  if (learnMode) {
    sel.innerHTML = learnSelectHTML();
    sel.value = learnSelectValue();
  } else if (isPlay()) {
    sel.innerHTML = `
      <option value="RANDOM">Позиция: случайная</option>
      <option value="SB">Позиция: SB (баттон)</option>
      <option value="BB">Позиция: BB</option>`;
    sel.value = state.playPos;
  } else {
    sel.innerHTML = `<option value="ALL">Случайный спот</option>` +
      Object.values(SPOTS[state.stack]).map((s) => `<option value="${s.id}">${s.title}</option>`).join("");
    sel.value = state.spotFilter;
  }
  $("#oppBtn").classList.toggle("on", state.showOpp);
  $("#myBtn").classList.toggle("on", state.showMe);
  $("#bkBtn").classList.toggle("on", state.showBk);
  $("#weakBtn").classList.toggle("on", state.weakMode);
  $("#weakBtn").textContent = weakLabel();
}

// ---------- Диапазоны по шагам: соперника и свой ----------
const pctOf = (range) => Math.round(range.reduce((s, h) => s + combos(h), 0) / 1326 * 100);
const DIM = { bg: "#2a3a33", dim: true };

const PANELS = {
  opp: { box: "#oppRange", flag: "showOpp", head: "Диапазон соперника", mine: false, step: 0, len: 0, timer: null },
  me:  { box: "#myRange",  flag: "showMe",  head: "Подсказка",          mine: true,  step: 0, len: 0, timer: null },
};
const panelPos = (pn) => (pn.mine ? state.cur.heroPos : other(state.cur.heroPos));

function stepChip(step) {
  if (step.type === "post") return step.chip;
  if (step.type === "start") return "Старт · 100%";
  if (step.type === "decision") return step.ref.title;
  return `${ACTIONS[step.act].name} · ${pctOf(step.range)}%`;
}

// Префлоп-шаги + шаги постфлопа (только по уже сделанным действиям)
function panelSteps(pn) {
  const cur = state.cur, pos = panelPos(pn);
  const steps = buildSteps(cur.stack, pos, cur.path);
  if (cur.post) steps.push(...cur.post.steps[pos]);
  return steps;
}

// «Мой диапазон» — подсказка к текущему решению: как солвер играет каждую руку здесь, твоя рука отмечена
function renderHint(box) {
  const cur = state.cur, P = cur.post;
  const pos = cur.heroPos;
  let html = '<div class="box-title">Подсказка: как играть здесь</div>';
  if (cur.phase !== "hero" || cur.answered !== null) {
    box.innerHTML = html + '<div class="step-title">Подсказка появится, когда будет твой ход</div>';
    return;
  }
  if (P) {
    const node = P.node;
    const f = node.a.map((_, i) => node.s[i][node.heroIdx] / node.scale);
    html += `<div class="step-title">${STREET_NAME[P.street]}: ты (${posName(pos)}) — все руки твоего диапазона</div>` +
      postGridHTML(node, P) +
      `<div class="freq-line">Твоя рука ${cur.hand}: ` + node.a.map((a, i) =>
        `<span><i style="background:${postColor(a, node.a)}"></i>${postLabel(a, P)} ${Math.round(f[i] * 100)}%</span>`).join("") + "</div>";
  } else {
    const steps = buildSteps(cur.stack, pos, cur.path);
    const range = steps[steps.length - 1].range;
    const set = new Set(range), sp = cur.spot;
    html += `<div class="step-title">${sp.title}: ты (${pos}) — все руки твоего диапазона</div>` +
      gridHTML((h) => set.has(h) ? { bg: ACTIONS[sp.strat[h]].color } : DIM) +
      legendHTML(sp.actions.map((a) => a[0]), sp.strat, range.length < 169 ? set : null);
  }
  box.innerHTML = html;
}

function renderRangePanel(pn) {
  const box = $(pn.box);
  if (!state[pn.flag] || !state.cur) { box.hidden = true; return; }
  box.hidden = false;
  if (pn.mine) return renderHint(box);
  const pos = panelPos(pn);
  const who = pn.mine ? `ты (${pos})` : pos;
  const steps = panelSteps(pn);
  // Появился новый шаг — показываем последний
  if (steps.length !== pn.len) { pn.len = steps.length; if (!pn.timer) pn.step = steps.length - 1; }

  const startLegend = simpleLegend([["#4f6f8f", "Может быть в диапазоне · 100%"]]);
  if (steps.length === 1) {
    box.innerHTML = `<div class="box-title">${pn.head}: ${who} ещё не действовал · 100%</div>` +
      gridHTML(() => ({ bg: "#4f6f8f" })) + startLegend;
    return;
  }
  const i = Math.min(pn.step, steps.length - 1);
  const step = steps[i];
  const last = i === steps.length - 1;
  let title, grid, legend = "";
  if (step.type === "post") {
    title = step.title + (last ? " (сейчас)" : "");
    grid = step.html;
  } else if (step.type === "start") {
    title = `Начало раздачи: ${who} — любые руки · 100%`;
    grid = gridHTML(() => ({ bg: "#4f6f8f" }));
    legend = startLegend;
  } else if (step.type === "decision") {
    const set = new Set(step.range);
    const keys = step.ref.actions.map((a) => a[0]);
    title = `${step.ref.title}: куда уходят руки (${who})`;
    grid = gridHTML((h) => set.has(h) ? { bg: ACTIONS[step.ref.strat[h]].color } : DIM);
    legend = legendHTML(keys, step.ref.strat, step.range.length < 169 ? set : null);
  } else {
    const set = new Set(step.range);
    title = `${who}: ${ACTIONS[step.act].name.toLowerCase()} · ${pctOf(step.range)}% рук${last ? " (сейчас)" : ""}`;
    grid = gridHTML((h) => set.has(h) ? { bg: ACTIONS[step.act].color } : DIM);
    legend = simpleLegend([[ACTIONS[step.act].color, `${ACTIONS[step.act].name} — в диапазоне · ${pctOf(step.range)}%`], [DIM.bg, "Нет в диапазоне"]]);
  }

  box.innerHTML = `
    <div class="box-title">${pn.head}</div>
    <div class="steps">${steps.map((st, k) =>
      `${k ? '<span class="arrow">→</span>' : ""}<button class="step${k === i ? " on" : ""}" data-step="${k}">${stepChip(st)}</button>`).join("")}</div>
    <div class="step-title">${title}</div>
    ${grid}${legend}
    <div class="step-nav">
      <button data-nav="prev" ${i === 0 ? "disabled" : ""}>←</button>
      <button data-nav="play">${pn.timer ? "⏸ Стоп" : "▶ Прокрутить"}</button>
      <button data-nav="next" ${last ? "disabled" : ""}>→</button>
    </div>`;
}

function renderOppRange() { renderRangePanel(PANELS.me); renderBuckets(); renderRangePanel(PANELS.opp); }

function stopPlay(pn) {
  for (const p of pn ? [pn] : Object.values(PANELS)) { clearInterval(p.timer); p.timer = null; }
}
function startPlay(pn) {
  stopPlay(pn);
  pn.step = 0;
  pn.timer = setInterval(() => {
    const n = panelSteps(pn).length;
    if (pn.step >= n - 1) { stopPlay(pn); renderRangePanel(pn); return; }
    pn.step++; renderRangePanel(pn);
  }, 1200);
  renderRangePanel(pn);
}
function panelClick(pn, e) {
  const b = e.target.closest("button"); if (!b || !state.cur) return;
  const n = panelSteps(pn).length;
  if (b.dataset.step) { stopPlay(pn); pn.step = +b.dataset.step; }
  else if (b.dataset.nav === "prev") { stopPlay(pn); pn.step = Math.max(0, pn.step - 1); }
  else if (b.dataset.nav === "next") { stopPlay(pn); pn.step = Math.min(n - 1, pn.step + 1); }
  else if (b.dataset.nav === "play") { if (pn.timer) stopPlay(pn); else return startPlay(pn); }
  renderRangePanel(pn);
}

// ---------- Статистика ----------
function renderStats() {
  let html = "";
  let topMistakes = [];
  for (const stack of Object.keys(SPOTS).sort((a, b) => b - a)) {
    let rows = "";
    for (const sp of Object.values(SPOTS[stack])) {
      const st = statOf(stack, sp.id);
      const pct = st.t ? Math.round(st.c / st.t * 100) : null;
      rows += `<tr><td>${sp.title}</td><td>${st.t}</td><td class="${pct === null ? "" : pct >= 85 ? "good" : pct >= 65 ? "mid" : "low"}">${pct === null ? "—" : pct + "%"}</td></tr>`;
      for (const [h, n] of Object.entries(st.m)) topMistakes.push({ h, n, sp, stack });
    }
    html += `<h3>${stack}bb</h3><table><tr><th>Спот</th><th>Решений</th><th>Точность</th></tr>${rows}</table>`;
  }
  topMistakes.sort((a, b) => b.n - a.n);
  topMistakes = topMistakes.slice(0, 15);
  html += `<h3>Частые ошибки</h3>` + (topMistakes.length
    ? `<div class="mistakes">${topMistakes.map((x) =>
        `<div class="mis"><b>${x.h}</b><span>${x.sp.title} · ${x.stack}bb</span><span class="cnt">×${x.n}</span><span class="ans" style="color:${ACTIONS[x.sp.strat[x.h]].color}">${ACTIONS[x.sp.strat[x.h]].name}</span></div>`).join("")}</div>
       <p class="hint">Ошибка уходит из списка, когда ответишь на эту руку правильно столько же раз.</p>`
    : `<p class="hint">Пока ошибок нет.</p>`);
  html = `<button class="coach-btn" id="mistCoachBtn">🤖 Разбор моих ошибок с ИИ-тренером</button>` + rulesListHTML() + mistListHTML() + weakMapHTML() + html;
  $("#statsBody").innerHTML = html;
}

function openStats() {
  renderStats();
  $("#statsScreen").hidden = false;
  document.querySelector(".app").hidden = true;
  if (tg && tg.BackButton) tg.BackButton.show();
}
function closeStats() {
  $("#statsScreen").hidden = true;
  document.querySelector(".app").hidden = false;
  if (tg && tg.BackButton) tg.BackButton.hide();
}

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2500);
}

// ---------- События ----------
function bind() {
  $("#stackSel").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    state.stack = +b.dataset.stack;
    if (!isPlay()) state.spotFilter = "ALL";
    saveSettings(); deal();
  };
  $("#spotSel").onchange = (e) => {
    if (state.mode === "quick" || state.mode === "learn") learnSelectChange(e.target.value);
    else if (isPlay()) state.playPos = e.target.value; else state.spotFilter = e.target.value;
    saveSettings(); deal();
  };
  $("#modeSel").onclick = (e) => {
    const b = e.target.closest("button"); if (!b || b.dataset.mode === state.mode) return;
    state.mode = b.dataset.mode; saveSettings(); deal();
  };
  $("#oppBtn").onclick = () => { state.showOpp = !state.showOpp; saveSettings(); render(); };
  $("#myBtn").onclick = () => { state.showMe = !state.showMe; saveSettings(); render(); };
  $("#bkBtn").onclick = () => { state.showBk = !state.showBk; saveSettings(); render(); };
  $("#weakBtn").onclick = () => {
    state.weakMode = !state.weakMode; saveSettings();
    toast(state.weakMode ? "Повторение: раздаю ситуации, где ты ошибался" : "Обычный режим");
    deal();
  };
  $("#statsBtn").onclick = openStats;
  $("#closeStats").onclick = closeStats;
  $("#statsBody").onclick = (e) => { if (e.target.closest("#mistCoachBtn")) return openMistakesCoach(); statsClick(e); };
  $("#resetStats").onclick = () => {
    if (!confirmReset()) return;
    for (const k of Object.keys(state.stats)) Store.remove("st_" + k);
    state.stats = {}; state.session = { c: 0, t: 0 };
    L.tags = {}; L.mist = []; L.rules = {}; bigSave("tagst", L.tags); bigSave("rulest", L.rules); saveMist();
    renderStats(); render();
  };
  $("#actions").onclick = (e) => {
    const b = e.target.closest("button[data-act]"); if (b) answer(b.dataset.act);
  };
  $("#feedback").onclick = (e) => {
    const r = e.target.closest("[data-dec]"); if (!r) return;
    state.cur.sel = +r.dataset.dec; renderFeedback();
  };
  $("#bkPanel").onclick = bucketsClick;
  $("#oppRange").onclick = (e) => panelClick(PANELS.opp, e);
  $("#myRange").onclick = (e) => panelClick(PANELS.me, e);
  document.addEventListener("keydown", (e) => {
    if (!$("#statsScreen").hidden || !$("#coachScreen").hidden || !$("#favScreen").hidden || !$("#schoolScreen").hidden || !state.cur) return;
    if (state.cur.phase === "done" && (e.key === " " || e.key === "Enter")) { e.preventDefault(); deal(); return; }
    if (state.cur.phase === "done" && (e.key === "r" || e.key === "R" || e.key === "к" || e.key === "К")) { deal(true); return; }
    const n = parseInt(e.key, 10);
    if (n && state.cur.phase === "hero" && !state.cur.answered) {
      if (state.cur.post) { if (state.cur.post.node && n <= state.cur.post.node.a.length) answer(String(n - 1)); return; }
      const a = state.cur.spot.actions[n - 1]; if (a) answer(a[0]);
    }
  });
  if (tg) {
    tg.MainButton && tg.MainButton.onClick(() => { if (state.cur && state.cur.phase === "done") deal(); });
    tg.BackButton && tg.BackButton.onClick(() => { if (!$("#coachScreen").hidden) closeCoach(); else if (!$("#favScreen").hidden) closeFav(); else if (!$("#schoolScreen").hidden) closeSchool(); else closeStats(); });
  }
}

// Двойное нажатие вместо системного confirm (он неудобен в Telegram)
let resetArmed = 0;
function confirmReset() {
  const btn = $("#resetStats");
  if (Date.now() - resetArmed < 3000) { btn.textContent = "Сбросить статистику"; return true; }
  resetArmed = Date.now();
  btn.textContent = "Нажми ещё раз для сброса";
  setTimeout(() => (btn.textContent = "Сбросить статистику"), 3000);
  return false;
}

// ---------- Обновление ----------
// Telegram до 10 минут держит старую страницу. При запуске спрашиваем сайт о свежей версии (её ставит publish.sh) и, если она новее, перезагружаемся.
const pageVersion = (html) => (html.match(/app\.js\?v=(\d+)/) || [])[1];
async function freshVersion() {
  const mine = pageVersion(document.documentElement.outerHTML);
  if (!mine) return null; // запущено не с опубликованного сайта
  try {
    const r = await fetch(location.pathname + "?check=" + Date.now(), { cache: "no-store", signal: AbortSignal.timeout(2500) });
    const v = r.ok && pageVersion(await r.text());
    return v && +v > +mine && !location.search.includes("v=" + v) ? v : null; // вторая проверка — чтобы не перезагружаться по кругу
  } catch { return null; }
}

// ---------- Старт ----------
(async function init() {
  const v = await freshVersion();
  if (v) return location.replace(location.pathname + "?v=" + v + location.hash); // в hash лежит подпись Telegram
  if (tg) {
    tg.ready(); tg.expand();
    try { tg.setHeaderColor("#0d2b1f"); tg.setBackgroundColor("#0d2b1f"); } catch {}
  }
  await Promise.all([loadAll(), postInit()]);
  initCoach();
  await learnInit();
  await rulesInit();
  initFav(); await favInit();
  await initSchool();
  syncStats();
  document.addEventListener("visibilitychange", () => { if (document.hidden && DLOG.list.length) syncStats(); });
  bind();
  deal();
})();
