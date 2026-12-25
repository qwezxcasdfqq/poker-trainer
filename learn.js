// ---------- Обучение: ошибки с повторением, быстрые решения, карта слабых мест, курс по уровням ----------

// ===== Хранилище больших данных кусками (в Telegram CloudStorage значение не длиннее 4096 символов) =====
const BIG = { saved: {}, timers: {} };
async function bigLoad(name) {
  const n = +(await Store.get(name + "_n")) || 0;
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => Store.get(`${name}_${i}`)));
  parts.forEach((p, i) => (BIG.saved[`${name}_${i}`] = p));
  try { return n ? JSON.parse(parts.join("")) : null; } catch { return null; }
}
function bigSave(name, value) {
  clearTimeout(BIG.timers[name]);
  BIG.timers[name] = setTimeout(() => {
    const s = JSON.stringify(value), size = 3500;
    const n = Math.ceil(s.length / size) || 1;
    for (let i = 0; i < n; i++) {
      const k = `${name}_${i}`, part = s.slice(i * size, (i + 1) * size);
      if (BIG.saved[k] !== part) { Store.set(k, part); BIG.saved[k] = part; }
    }
    const old = +BIG.saved[name + "_n"] || 0;
    for (let i = n; i < old; i++) { Store.remove(`${name}_${i}`); delete BIG.saved[`${name}_${i}`]; }
    if (BIG.saved[name + "_n"] !== String(n)) { Store.set(name + "_n", String(n)); BIG.saved[name + "_n"] = String(n); }
  }, 800);
}

const L = {
  mist: [],   // ошибки для повторения
  tags: {},   // тег -> {t, c}: точность по типам ситуаций
  course: { level: 0, max: 0, hist: {}, done: {}, tries: {} }, // курс: уровень, открытый уровень, текущая попытка по уровням, пройденные, номер попытки
  quickFilter: "ALL",
};
const MIN = 60e3, DAY = 864e5;
const INTERVALS = [10 * MIN, DAY, 3 * DAY, 7 * DAY, 21 * DAY]; // через сколько повторять после верного ответа
const MAX_MIST = 250;

async function learnInit() {
  const [m, t, c, q] = await Promise.all([bigLoad("mist"), bigLoad("tagst"), bigLoad("course"), Store.get("qfilter")]);
  if (Array.isArray(m)) L.mist = m;
  if (t) L.tags = t;
  if (c) L.course = { ...L.course, ...c };
  L.course.done = L.course.done || {}; L.course.tries = L.course.tries || {};
  if (q) L.quickFilter = q;
  if (!(await Store.get("course_v2"))) {
    for (const lv of LEVELS) if (lv.type === "pre") delete L.course.hist[lv.id];
    bigSave("course", L.course); Store.set("course_v2", "1");
  }
  // Переход со «скользящего окна» на попытки: пройденные уровни сохраняем, проваленные попытки начинаем заново
  if (!(await Store.get("course_v3"))) {
    LEVELS.forEach((lv, i) => {
      const h = L.course.hist[lv.id] || "", c = [...h].filter((x) => x === "1").length;
      if (h.length >= 30 && c / h.length >= lv.acc) { L.course.done[lv.id] = true; L.course.hist[lv.id] = ""; }
      else if (h.length - c > allowedErrors(lv)) L.course.hist[lv.id] = "";
      if (L.course.done[lv.id] && i >= L.course.max && i < LEVELS.length - 1) L.course.max = i + 1;
    });
    bigSave("course", L.course); Store.set("course_v3", "1");
  }
  // Перенос старых ошибок префлопа (из статистики) в список повторения — один раз
  if (!(await Store.get("mist_migrated"))) {
    for (const stack of Object.keys(SPOTS)) for (const sp of Object.values(SPOTS[stack])) {
      const st = state.stats[statKey(stack, sp.id)];
      if (!st) continue;
      for (const [hand, n] of Object.entries(st.m || {})) {
        const sit = { type: "pre", stack: +stack, spotId: sp.id, heroPos: sp.hero, hand, cards: makeCards(hand) };
        const key = sitKey(sit);
        if (!L.mist.some((m) => m.key === key)) L.mist.push({ id: Math.random().toString(36).slice(2, 10), key, sit, n, box: 0, due: Date.now(), t: Date.now(), last: Date.now(),
          chosen: "—", best: ACTIONS[sp.strat[hand]].name, f: 0, title: sp.title, tags: [`pre:${stack}:${sp.id}`] });
      }
    }
    saveMist(); Store.set("mist_migrated", "1");
  }
}
const saveMist = () => bigSave("mist", L.mist);

// ===== Текстура флопа =====
const RV = (r) => "23456789TJQKA".indexOf(r);
function flopInfo(flop) {
  const cs = strCards(flop), ranks = cs.map((c) => RV(c[0])).sort((a, b) => b - a);
  const suits = new Set(cs.map((c) => c[1])).size;
  const paired = new Set(ranks).size < 3;
  const u = [...new Set(ranks)];
  const span = (arr) => arr[0] - arr[arr.length - 1];
  const wheel = u.includes(12) ? [...u.filter((x) => x !== 12), -1].sort((a, b) => b - a) : null;
  const connected = !paired && (span(u) <= 4 || (wheel && span(wheel) <= 4));
  const hi = ranks[0];
  const height = hi === 12 ? "A" : hi >= 10 ? "KQ" : hi >= 7 ? "mid" : "low";
  let score = 0;
  if (suits === 2) score += 1;
  if (suits === 1) score += 2;
  if (paired) score += 1;
  if (connected) score += 1;
  if (height === "mid" || height === "low") score += 1;
  const diff = score === 0 ? "easy" : score === 1 ? "medium" : "hard";
  const tags = [`b:${suits === 1 ? "mono" : suits === 2 ? "two" : "rainbow"}`, `h:${height}`];
  if (paired) tags.push("b:paired");
  if (connected) tags.push("b:conn");
  if (!paired && !connected && suits === 3) tags.push("b:dry");
  return { suits, paired, connected, height, diff, tags };
}

const TAG_NAME = {
  "b:mono": "Одномастный борд", "b:two": "Двухмастный борд", "b:rainbow": "Радуга (3 масти)",
  "b:paired": "Спаренный борд", "b:conn": "Связанный борд", "b:dry": "Сухой борд",
  "h:A": "Борд с тузом", "h:KQ": "Старшая карта K/Q/J", "h:mid": "Средний борд (старшая 9–T)", "h:low": "Низкий борд (до 8)",
  "pos:IP": "Ты в позиции (SB)", "pos:OOP": "Ты без позиции (BB)",
  ...Object.fromEntries(Object.entries(KINDS).map(([k, v]) => ["k:" + k, v.title])),
  "st:flop": "Флоп", "st:turn": "Тёрн", "st:river": "Ривер",
  "d:first": "Первым: ставить или чекать", "d:face": "Против ставки: фолд, колл или рейз",
};
function tagName(t) {
  if (t.startsWith("pre:")) { const [, stack, id] = t.split(":"); const sp = SPOTS[stack] && SPOTS[stack][id]; return `Префлоп ${stack}bb: ${sp ? sp.title : id}`; }
  return TAG_NAME[t] || t;
}

// ===== Запись каждого решения =====
function decisionTags(cur) {
  const P = cur.post;
  if (!P) return [`pre:${cur.stack}:${cur.spot.id}`];
  const node = P.node;
  return [...flopInfo(cur.postSeed.flop).tags, `pos:${cur.heroPos === "SB" ? "IP" : "OOP"}`, `k:${P.kind}`, `st:${P.street}`,
    node.a.includes("f") ? "d:face" : "d:first"];
}

// Описание ситуации, чтобы раздать её заново прямо с этого решения
function situationOf(cur) {
  const base = { stack: cur.stack, heroPos: cur.heroPos, hand: cur.hand, cards: cur.cards, botHand: cur.botHand, botCards: cur.botCards };
  const P = cur.post;
  if (!P) return { ...base, type: "pre", spotId: cur.spot.id };
  return { ...base, type: "post", kind: P.kind, rv: cur.postSeed.rv, flop: cur.postSeed.flop, perm: cur.postSeed.perm,
    turn: P.street !== "flop" ? cur.postSeed.turn : null, river: P.street === "river" ? cur.postSeed.river : null,
    flopPath: P.path.slice(), hist: P.street === "flop" ? [] : P.hist.filter((x, i) => !(P.street === "river" && i === P.riverAt)), street: P.street };
}
function sitKey(s) {
  return s.type === "pre" ? `pre|${s.stack}|${s.spotId}|${s.hand}` : `post|${s.kind}|${s.flop}|${s.heroPos}|${s.flopPath.join("-")}|${s.street}|${s.hist.join(".")}|${s.hand}`;
}

// Вызывается после каждого ответа героя: f — частота выбранного действия у солвера (на префлопе 0 или 1)
function learnRecord(cur, ok, info) {
  for (const t of decisionTags(cur)) {
    const s = L.tags[t] || (L.tags[t] = { t: 0, c: 0 });
    s.t++; if (ok) s.c++;
  }
  bigSave("tagst", L.tags);
  logDecision(cur, ok, info);
  ruleRecord(cur, ok);

  // Повторение: первое решение в раздаче из списка ошибок — это и есть проверка
  const isTarget = !cur.stopAt || (cur.spot && cur.spot.id === cur.stopAt && !cur.post);
  if (cur.reviewId && !cur.reviewDone && isTarget) {
    cur.reviewDone = true;
    const it = L.mist.find((m) => m.id === cur.reviewId);
    if (it) {
      if (ok) {
        it.box++; it.ok = (it.ok || 0) + 1;
        if (it.box >= INTERVALS.length) L.mist = L.mist.filter((m) => m !== it);
        else it.due = Date.now() + INTERVALS[it.box];
      } else { it.box = 0; it.n++; it.due = Date.now() + 3 * MIN; }
      saveMist();
    }
  } else if (!ok) {
    const sit = situationOf(cur), key = sitKey(sit);
    let it = L.mist.find((m) => m.key === key);
    if (it) { it.n++; it.box = 0; it.due = Date.now() + 3 * MIN; }
    else {
      it = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), key, sit, n: 1, box: 0, due: Date.now() + 3 * MIN, t: Date.now() };
      L.mist.push(it);
    }
    Object.assign(it, { chosen: info.chosen, best: info.best, f: info.f, title: info.title, tags: decisionTags(cur), last: Date.now() });
    if (L.mist.length > MAX_MIST) { L.mist.sort((a, b) => b.last - a.last); L.mist.length = MAX_MIST; }
    saveMist();
  }

  // Курс: результат идёт в текущий уровень, если раздача из курса
  if (cur.courseLevel !== undefined && courseCounts(cur)) {
    // Попытка: нужно сделать lv.need решений, допустив не больше allowedErrors ошибок.
    // Лишняя ошибка — попытка не засчитана, начинается новая. После прохождения уровень можно продолжать для практики.
    const i = cur.courseLevel, lv = LEVELS[i];
    const h = (L.course.hist[lv.id] || "") + (ok ? "1" : "0");
    const errs = [...h].filter((x) => x === "0").length;
    cur.attemptFailed = null;
    if (!L.course.done[lv.id] && errs > allowedErrors(lv)) {
      cur.attemptFailed = { n: h.length, errs };
      L.course.hist[lv.id] = "";
      L.course.tries[lv.id] = (L.course.tries[lv.id] || 1) + 1;
    } else if (!L.course.done[lv.id] && h.length >= lv.need) {
      L.course.done[lv.id] = true;
      L.course.hist[lv.id] = "";
      const unlock = i >= L.course.max && L.course.max < LEVELS.length - 1;
      if (unlock) { L.course.max = i + 1; L.course.level = i + 1; } // курс сам переходит на следующий уровень
      cur.levelUp = unlock ? LEVELS[i + 1].title : true;
    } else L.course.hist[lv.id] = L.course.done[lv.id] ? h.slice(-lv.need) : h;
    bigSave("course", L.course);
  }
}
const isRough = (m) => m.f === undefined || m.f < 0.03;
const dueItems = () => L.mist.filter((m) => m.due <= Date.now());

// ===== Курс =====
const LEVELS = [
  { id: "p1", title: "Префлоп: открытие с баттона (SB)", type: "pre", stack: 100, spots: ["SB_OPEN"], need: 50, acc: 0.9 },
  { id: "p2", title: "Префлоп: BB против рейза", type: "pre", stack: 100, spots: ["BB_VS_RAISE"], need: 50, acc: 0.9 },
  { id: "p3", title: "Префлоп: 3-беты, 4-беты и олл-ины", type: "pre", stack: 100, spots: ["SB_VS_3BET", "BB_VS_4BET", "SB_VS_5BET"], need: 50, acc: 0.9 },
  { id: "f1", title: "Флоп: сухие борды (радуга, старшие карты)", type: "flop", kind: "srp", diff: ["easy"], need: 50, acc: 0.85 },
  { id: "f2", title: "Флоп: борды с одним усложнением (две масти, пара, связность или средние карты)", type: "flop", kind: "srp", diff: ["medium"], need: 50, acc: 0.85 },
  { id: "f3", title: "Флоп: сложные борды (одномастные, несколько усложнений)", type: "flop", kind: "srp", diff: ["hard"], need: 50, acc: 0.8 },
  { id: "f4", title: "Флоп: 3-бет банк", type: "flop", kind: "3bp", diff: ["easy", "medium", "hard"], need: 50, acc: 0.8 },
  { id: "t1", title: "Тёрн и ривер: доигрываем раздачу с флопа", type: "post", kind: "srp", need: 50, acc: 0.8 },
  { id: "t2", title: "Тёрн и ривер в 3-бет банке", type: "post", kind: "3bp", need: 50, acc: 0.8 },
  { id: "s40", title: "Префлоп 40bb", type: "pre", stack: 40, spots: null, need: 50, acc: 0.9 },
  { id: "s20", title: "Префлоп 20bb", type: "pre", stack: 20, spots: null, need: 50, acc: 0.9 },
];
// В уровне «тёрн и ривер» засчитываются только решения на тёрне и ривере
function courseCounts(cur) {
  const lv = LEVELS[cur.courseLevel];
  if (lv.type === "post") return !!cur.post && cur.post.street !== "flop";
  if (lv.type === "flop") return !!cur.post;
  return !cur.post && cur.spot && cur.spot.id === cur.stopAt;
}
// Сколько ошибок можно допустить за попытку (например, 90% из 50 — 5 ошибок)
const allowedErrors = (lv) => Math.floor(lv.need * (1 - lv.acc) + 1e-9);
function levelStat(i) {
  const lv = LEVELS[i], h = L.course.hist[lv.id] || "";
  const c = [...h].filter((x) => x === "1").length;
  return { n: h.length, c, errs: h.length - c, allow: allowedErrors(lv), acc: h.length ? c / h.length : 0,
    passed: !!L.course.done[lv.id], tries: L.course.tries[lv.id] || 1 };
}

// ===== Раздачи =====
// Префлоп-действия до флопа в обычном и 3-бет банке
// описаны в KINDS (postflop.js)

// Ситуация сразу с флопа: префлоп уже сыгран, дальше — по сценарию (script) или живая игра
function startSituation(sit, opts = {}) {
  stopPlay(); clearTimeout(botTimer); postAbort();
  const kd = KINDS[sit.kind], stack = kd.stack;
  const cur = state.cur = {
    mode: "sit", sit, stack, six: !!kd.six, heroPos: sit.heroPos, hand: sit.hand, cards: sit.cards, botHand: sit.botHand, botCards: sit.botCards,
    spot: null, phase: "busy", busyText: "Раздаю флоп…", answered: null,
    inv: { SB: 0.5, BB: 1 }, bubbles: {}, path: [], log: [], decisions: [], sel: 0,
    revealed: false, endText: "", postTried: true,
    postSeed: opts.postSeed || { kind: sit.kind, rv: sit.rv, flop: sit.flop, perm: sit.perm, turn: sit.turn || null, river: sit.river || null, rolls: [] },
    script: { flop: (sit.flopPath || []).slice(), hist: (sit.hist || []).slice() },
    single: !!opts.single, reviewId: opts.reviewId, courseLevel: opts.courseLevel, ruleId: opts.ruleId,
  };
  for (const [pos, label] of kd.log || []) cur.log.push({ who: pos === cur.heroPos ? "hero" : "bot", pos, label, pre: true });
  for (const [id, act] of kd.path || []) {
    const ref = SPOTS[stack][id], label = labelOf(ref, act), amt = amountOf(label);
    if (amt !== null) cur.inv[ref.hero] = amt;
    cur.path.push([id, act]);
    cur.log.push({ who: ref.hero === cur.heroPos ? "hero" : "bot", pos: ref.hero, label, pre: true });
  }
  PANELS.opp.len = PANELS.me.len = 0;
  startPostflop(sit.kind).then((ok) => {
    if (!ok && state.cur === cur) { cur.phase = "done"; cur.endText = "Не удалось раздать эту ситуацию"; render(); }
  });
}

// Случайная ситуация на флопе: флоп по фильтру, рука героя и бота из диапазонов солвера
// heroOk(lib, номер руки, карты, борд) — какие руки героя подходят
async function randomFlopSituation(kind, flopOk, heroPos, heroOk = null) {
  const list = (POST.index && POST.index[kind]) || [];
  const fresh = list.filter((f) => flopOk(f) && !POST.seen[kind].has(f));
  const pool = fresh.length ? fresh : list.filter(flopOk);
  if (!pool.length) return null;
  const flop = pool[Math.floor(Math.random() * pool.length)];
  const sh = SUIT_UP.split("").sort(() => Math.random() - 0.5);
  const perm = { c: sh[0], d: sh[1], h: sh[2], s: sh[3] };
  const lib = await loadLib(flop, kind);
  const pos = heroPos || (Math.random() < 0.5 ? "SB" : "BB");
  const hp = pOfPos(pos);
  const map = (h) => strCards(h).map(([r, s]) => [r, perm[s]]);
  const board = strCards(flop).map(([r, s]) => [r, perm[s]]);
  let mine = lib.hands[hp];
  if (heroOk) { const fit = mine.filter((h, k) => heroOk(lib, k, strCards(h), strCards(flop))); if (fit.length) mine = fit; }
  const heroCombo = map(mine[Math.floor(Math.random() * mine.length)]);
  const bots = lib.hands[1 - hp].map(map).filter((c) => !c.some((x) => heroCombo.some((y) => sameCard(x, y)) || board.some((y) => sameCard(x, y))));
  const botCombo = bots[Math.floor(Math.random() * bots.length)];
  const cls = (cs) => classOf(cs.map((c) => c.join("")).join(""));
  return { type: "post", kind, flop, perm, heroPos: pos, cards: heroCombo, hand: cls(heroCombo), botCards: botCombo, botHand: cls(botCombo), flopPath: [], hist: [], street: "flop" };
}

const QUICK_FILTERS = {
  ALL: { title: "Все флопы", kind: "srp", ok: () => true },
  easy: { title: "Сухие (простые)", kind: "srp", ok: (f) => flopInfo(f).diff === "easy" },
  medium: { title: "С одним усложнением", kind: "srp", ok: (f) => flopInfo(f).diff === "medium" },
  hard: { title: "Сложные", kind: "srp", ok: (f) => flopInfo(f).diff === "hard" },
  "3bp": { title: "3-бет банк", kind: "3bp", ok: () => true },
};
// Раздачи до ривера в каждом типе банка: "full:<тип>". В меню попадают только те, для которых посчитаны флопы.
for (const [k, d] of Object.entries(KINDS)) QUICK_FILTERS["full:" + k] = { title: d.title, kind: k, ok: () => true, full: true };
// Фильтр по тегу из карты слабых мест (например, "b:mono" или "pos:OOP")
function quickSpec(filter) {
  if (QUICK_FILTERS[filter]) return QUICK_FILTERS[filter];
  const t = filter.replace(/^tag:/, "");
  const spec = { title: "Слабое место: " + tagName(t), kind: "srp", ok: () => true };
  if (t.startsWith("b:") || t.startsWith("h:")) spec.ok = (f) => flopInfo(f).tags.includes(t);
  if (t === "pos:IP") spec.pos = "SB";
  if (t === "pos:OOP") spec.pos = "BB";
  if (KINDS[t.slice(2)] && t.startsWith("k:")) spec.kind = t.slice(2);
  return spec;
}

async function quickDeal() {
  if (isRuleFilter(L.quickFilter)) return ruleDeal();
  const spec = quickSpec(L.quickFilter);
  const sit = await randomFlopSituation(spec.kind, spec.ok, spec.pos);
  if (!sit) { toast("Нет подходящих флопов"); L.quickFilter = "ALL"; return quickDeal(); }
  startSituation(sit, { single: !spec.full });
}

// Раздача с начала до префлоп-спота: бот держит руку, с которой точно дойдёт до него; после решения — стоп
function dealToSpot(spot, hand, cards, extra = {}) {
  const oppRange = spot.oppSteps[spot.oppSteps.length - 1].range;
  let botHand, botCards;
  do { botHand = weightedPick(oppRange, combos); botCards = makeCards(botHand, cards); } while (!botCards);
  dealPlay({ stack: spot.stack, heroPos: spot.hero, hand, cards, botHand, botCards, postSeed: null });
  Object.assign(state.cur, { stopAt: spot.id, ...extra });
  render();
}

// В курсе раздача всегда идёт с начала, а руки подобраны так, чтобы дойти до нужной ситуации.
// После неё раздача останавливается (stopAt для префлопа, single для флопа).
async function courseDeal() {
  const i = Math.min(L.course.level, L.course.max), lv = LEVELS[i];
  if (lv.type === "pre") {
    const all = Object.values(SPOTS[lv.stack]);
    const spots = lv.spots ? all.filter((s) => lv.spots.includes(s.id)) : all;
    const spot = spots[Math.floor(Math.random() * spots.length)];
    const hand = weightedPick(spot.heroRange, combos);
    dealToSpot(spot, hand, makeCards(hand), { courseLevel: i });
    return;
  }
  const ok = lv.diff ? (f) => lv.diff.includes(flopInfo(f).diff) : () => true;
  const sit = await randomFlopSituation(lv.kind, ok);
  if (!sit) return toast("Флопы ещё не загрузились");
  dealPlay({ stack: 100, heroPos: sit.heroPos, hand: sit.hand, cards: sit.cards, botHand: sit.botHand, botCards: sit.botCards,
    postSeed: { kind: sit.kind, flop: sit.flop, perm: sit.perm, turn: null, river: null, rolls: [] } });
  Object.assign(state.cur, { courseLevel: i, single: lv.type === "flop" });
  render();
}

function reviewDeal() {
  const due = dueItems();
  if (!due.length) return false;
  // Сначала грубые ошибки, потом самые «просроченные»
  due.sort((a, b) => (isRough(b) - isRough(a)) || a.due - b.due);
  const it = due[0], s = it.sit;
  if (s.type === "pre") {
    const spot = SPOTS[s.stack][s.spotId];
    dealToSpot(spot, s.hand, s.cards, { reviewId: it.id });
  } else startSituation(s, { single: true, reviewId: it.id });
  return true;
}

// Главный выбор следующей раздачи для новых режимов. Возвращает true, если раздал.
function learnDeal() {
  if (state.weakMode) {
    if (reviewDeal()) return true;
    const next = L.mist.length ? Math.min(...L.mist.map((m) => m.due)) : 0;
    toast(L.mist.length ? `Повторять пока нечего — следующее повторение ${whenText(next)}` : "Ошибок для повторения нет");
    state.weakMode = false; saveSettings();
  }
  if (state.mode === "quick") { quickDeal(); return true; }
  if (state.mode === "learn") {
    // В курсе каждая четвёртая раздача — повторение ошибки, если есть что повторить
    if (dueItems().length && Math.random() < 0.25 && reviewDeal()) return true;
    courseDeal(); return true;
  }
  return false;
}

function whenText(t) {
  const d = t - Date.now();
  if (d < MIN) return "через минуту";
  if (d < 3600e3) return `через ${Math.ceil(d / MIN)} мин`;
  if (d < DAY) return `через ${Math.ceil(d / 3600e3)} ч`;
  return `через ${Math.ceil(d / DAY)} дн`;
}

// ===== Панель режима над столом =====
function renderLearnBar() {
  const box = $("#learnBar");
  const cur = state.cur;
  let html = "";
  if (state.mode === "learn") {
    const i = Math.min(L.course.level, L.course.max), lv = LEVELS[i], st = levelStat(i);
    const fill = Math.min(1, st.n / lv.need) * 100;
    const color = st.errs >= st.allow ? "#e05a3a" : st.errs >= st.allow / 2 ? "#e8892b" : "#c9a43a";
    html += `<div class="lb-title">Уровень ${i + 1} из ${LEVELS.length}: ${lv.title}</div>
      <div class="lb-text">${st.passed
        ? `✅ Уровень пройден — можно тренироваться дальше или выбрать следующий уровень в меню${st.n ? ` · последние ${st.n}: верно ${st.c}` : ""}`
        : `Попытка ${st.tries} · решений ${st.n} из ${lv.need} · ошибок ${st.errs} из ${st.allow} допустимых`}${lv.type === "post" ? " · считаются тёрн и ривер" : ""}</div>
      ${st.passed ? "" : `<div class="fp-bar"><div style="width:${fill}%;background:${color}"></div></div>`}`;
    if (cur && cur.attemptFailed) html += `<div class="lb-text fail">❌ Ошибок стало больше ${st.allow} — попытка не засчитана (было ${cur.attemptFailed.n} решений). Начинаем новую попытку.</div>`;
  }
  if (state.mode === "quick" && isRuleFilter(L.quickFilter)) html += ruleBarHTML(cur);
  else if (state.mode === "quick") html += `<div class="lb-text">⚡ ${quickSpec(L.quickFilter).title} · ${quickSpec(L.quickFilter).full ? "играем до ривера" : "одно решение на флопе"}</div>`;
  if (cur && cur.reviewId) html += `<div class="lb-text review">🔁 Повторение ошибки${cur.reviewDone ? "" : " — реши заново"}</div>`;
  if (cur && cur.levelUp) html += `<div class="lb-text up">🎉 Уровень пройден!${cur.levelUp !== true ? ` Следующая раздача — уже из нового уровня: ${cur.levelUp}.` : ""}</div>`;
  box.innerHTML = html;
  box.hidden = !html;
}

function weakLabel() {
  const n = dueItems().length;
  return `🔁 Повторить ошибки${n ? ` (${n})` : ""}`;
}

// Список уровней/фильтров для выпадающего меню
function learnSelectHTML() {
  if (state.mode === "learn") {
    return LEVELS.map((lv, i) => {
      const st = levelStat(i), lock = i > L.course.max;
      return `<option value="${i}" ${lock ? "disabled" : ""}>${st.passed ? "✅" : lock ? "🔒" : "▶️"} ${i + 1}. ${lv.title}</option>`;
    }).join("");
  }
  const list = (full) => Object.entries(QUICK_FILTERS).filter(([, v]) => !!v.full === full && postAvailable(v.kind)).map(([k, v]) => `<option value="${k}">${v.title}</option>`);
  const opts = list(false);
  if (!QUICK_FILTERS[L.quickFilter] && !isRuleFilter(L.quickFilter)) opts.push(`<option value="${L.quickFilter}">${quickSpec(L.quickFilter).title}</option>`);
  return ruleOptionsHTML() + `<optgroup label="Одно решение на флопе">${opts.join("")}</optgroup><optgroup label="Раздача от флопа до ривера">${list(true).join("")}</optgroup>`;
}
function learnSelectValue() { return state.mode === "learn" ? String(Math.min(L.course.level, L.course.max)) : L.quickFilter; }
function learnSelectChange(v) {
  if (state.mode === "learn") { L.course.level = +v; bigSave("course", L.course); }
  else { L.quickFilter = v; Store.set("qfilter", v); }
}

// ===== Карта слабых мест и список ошибок (экран статистики) =====
function weakRows() { return Object.entries(L.tags).filter(([, s]) => s.t >= 5).map(([tag, s]) => ({ tag, n: s.t, acc: s.c / s.t })).sort((a, b) => a.acc - b.acc); }
function weakMapHTML() {
  const rows = weakRows();
  let html = `<h3>Карта слабых мест</h3>`;
  if (!rows.length) return html + `<p class="hint">Появится, когда наберётся хотя бы 5 решений одного типа.</p>`;
  html += `<table class="weak"><tr><th>Ситуация</th><th>Решений</th><th>Точность</th><th></th></tr>` + rows.slice(0, 14).map((r) => {
    const pct = Math.round(r.acc * 100);
    const trainable = r.tag.startsWith("pre:") || /^(b:|h:|pos:|k:)/.test(r.tag);
    return `<tr><td>${tagName(r.tag)}</td><td>${r.n}</td><td class="${pct >= 85 ? "good" : pct >= 65 ? "mid" : "low"}">${pct}%</td>
      <td>${trainable && pct < 90 ? `<button class="train" data-tag="${r.tag}">Тренировать</button>` : ""}</td></tr>`;
  }).join("") + `</table><p class="hint">Сверху — где ошибаешься чаще всего. «Тренировать» раздаёт именно такие ситуации.</p>`;
  return html;
}

// Флоп ситуации в тех мастях, что были на столе
const sitFlop = (s) => strCards(s.flop).map(([r, su]) => [r, s.perm[su]]);
function mistListHTML() {
  const due = dueItems().length;
  let html = `<h3>Ошибки на повторение</h3>`;
  if (!L.mist.length) return html + `<p class="hint">Пока ошибок нет.</p>`;
  const rough = L.mist.filter(isRough).length;
  html += `<p class="hint">Всего ${L.mist.length}: грубых ${rough}, неточностей ${L.mist.length - rough}. Готово к повторению сейчас: <b>${due}</b>.
    Ошибка уходит из списка, когда ответишь на неё верно 5 раз с растущими промежутками (10 мин → 1 день → 3 дня → неделя → 3 недели).</p>`;
  if (due) html += `<button class="train big" data-review="1">🔁 Повторить сейчас (${due})</button>`;
  const list = L.mist.slice().sort((a, b) => b.last - a.last).slice(0, 12);
  html += `<div class="mistakes">${list.map((m) => {
    const s = m.sit, where = s.type === "pre" ? m.title : `${m.title} · ${[...sitFlop(s), ...(s.turn ? [s.turn] : []), ...(s.river ? [s.river] : [])].map(cardText).join(" ")}`;
    return `<div class="mis"><b>${s.hand}</b><span>${where}</span><span class="cnt">${isRough(m) ? "грубая" : "неточн."}</span><span class="ans">верно: ${m.best}</span></div>`;
  }).join("")}</div>`;
  return html;
}

function statsClick(e) {
  const b = e.target.closest("button.train"); if (!b) return;
  if (b.dataset.review) { state.weakMode = true; saveSettings(); closeStats(); return deal(); }
  const tag = b.dataset.tag;
  if (isRuleFilter(tag)) {
    state.mode = "quick"; L.quickFilter = tag; Store.set("qfilter", tag);
  } else if (tag.startsWith("pre:")) {
    const [, stack, id] = tag.split(":");
    state.mode = "spot"; state.stack = +stack; state.spotFilter = id;
  } else {
    state.mode = "quick"; L.quickFilter = "tag:" + tag; Store.set("qfilter", L.quickFilter);
  }
  state.weakMode = false; saveSettings(); closeStats(); deal();
}

// ===== Разбор ошибок от ИИ-тренера =====
function mistakesContext() {
  const L2 = [];
  L2.push("Это не одна раздача, а сводка статистики ученика по всем раздачам. Нужно найти закономерности в ошибках.");
  L2.push("", "Точность по типам ситуаций (решений, % верных):");
  for (const r of weakRows()) L2.push(`- ${tagName(r.tag)}: ${r.n} решений, ${Math.round(r.acc * 100)}% верно`);
  for (const stack of Object.keys(SPOTS)) for (const sp of Object.values(SPOTS[stack])) {
    const st = state.stats[statKey(stack, sp.id)];
    if (st && st.t) L2.push(`- Префлоп ${stack}bb «${sp.title}»: ${st.t} решений, ${Math.round(st.c / st.t * 100)}% верно`);
  }
  L2.push("", "Последние ошибки (рука; ситуация; что выбрал; как играет солвер):");
  for (const m of L.mist.slice().sort((a, b) => b.last - a.last).slice(0, 40)) {
    const s = m.sit;
    const where = s.type === "pre" ? `${s.stack}bb, ${m.title}` : `${KINDS[s.kind].title}, ${s.heroPos === "SB" ? "в позиции" : "без позиции"}, флоп ${sitFlop(s).map(cardText).join(" ")}${s.turn ? ", тёрн " + cardText(s.turn) : ""}${s.river ? ", ривер " + cardText(s.river) : ""}, ${m.title}`;
    L2.push(`- ${s.cards.map(cardText).join(" ")} (${s.hand}); ${where}; выбрал «${m.chosen}»${m.f !== undefined ? ` (солвер так играет в ${Math.round(m.f * 100)}% случаев)` : ""}; верно «${m.best}»; ошибок здесь: ${m.n}`);
  }
  return L2.join("\n");
}
const MIST_QUICK = ["Найди 3–5 главных закономерностей в моих ошибках", "Какие правила мне выучить в первую очередь?", "Составь план тренировок на неделю"];
function openMistakesCoach() {
  closeStats();
  const day = new Date();
  openCoachWith({ id: "mist-" + day.toISOString().slice(0, 10), t: Date.now(), title: `Разбор моих ошибок · ${favDate(day)}`, ok: true, end: "", seed: null }, mistakesContext(), MIST_QUICK);
}

// ===== Журнал решений: отправляется в наше хранилище, чтобы анализировать, как идёт обучение =====
const DLOG = { list: [], busy: false, statsAt: 0 };
try { DLOG.list = JSON.parse(localStorage.getItem("dlog") || "[]"); } catch { /* пусто */ }
const saveDlog = () => { try { localStorage.setItem("dlog", JSON.stringify(DLOG.list.slice(-500))); } catch { /* не страшно */ } };
function logDecision(cur, ok, info) {
  const now = Date.now();
  DLOG.list.push({ id: newChatId(), t: now, ok, title: info.title, hand: cur.hand, pos: cur.heroPos, cards: cur.cards.map((c) => c.join("")).join(""),
    board: cur.post ? cur.post.board.map((c) => c.join("")).join("") : "", chosen: info.chosen, best: info.best, f: info.f, tags: decisionTags(cur),
    mode: state.mode, level: cur.courseLevel === undefined ? null : LEVELS[cur.courseLevel].id, review: !!cur.reviewId,
    hint: state.showMe, buckets: state.showBk, opp: state.showOpp, sec: cur.turnAt ? Math.round((now - cur.turnAt) / 1000) : null });
  saveDlog();
  if (DLOG.list.length >= 10) syncStats();
}
async function syncStats() {
  if (!(tg && tg.initData) || DLOG.busy) return;
  DLOG.busy = true;
  const log = DLOG.list.slice(0, 200), withStats = Date.now() - DLOG.statsAt > 10 * MIN;
  try {
    await serverCall("sync", { log, stats: withStats ? { tags: L.tags, mist: L.mist, rules: L.rules, course: L.course, pre: state.stats, fav: FAV.list.length, seen: Object.fromEntries(Object.entries(POST.seen).map(([k, v]) => [k, v.size])) } : null });
    if (withStats) DLOG.statsAt = Date.now();
    const sent = new Set(log.map((d) => d.id));
    DLOG.list = DLOG.list.filter((d) => !sent.has(d.id)); saveDlog();
  } catch (e) { console.warn("sync", e); }
  DLOG.busy = false;
}
