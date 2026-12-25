// ============================================================
//  Руки соперника: сильные / средние / слабые, и что каждая делает против ставки по солверу
// ============================================================

const BK = [
  { name: "Сильные", color: "#e05a3a", note: "натсы, две пары+, топ-пара и оверпары, сильные дро" },
  { name: "Средние", color: "#e8b43a", note: "средние и слабые пары, старшие карты, гатшоты" },
  { name: "Слабые",  color: "#5b6b7a", note: "ничего не попало — мусор" },
];

// Сколько рангов-аутов на стрит дают карты (0 — нет дро)
function straightOuts(cards) {
  const have = new Set(cards.map(([r]) => RANK_UP.indexOf(r) + 2));
  if (have.has(14)) have.add(1);
  const isStraight = (s) => { for (let lo = 1; lo <= 10; lo++) { let ok = true; for (let r = lo; r < lo + 5; r++) if (!s.has(r)) { ok = false; break; } if (ok) return true; } return false; };
  if (isStraight(have)) return -1;
  let outs = 0;
  for (let r = 2; r <= 14; r++) {
    if (have.has(r)) continue;
    const s = new Set(have); s.add(r); if (r === 14) s.add(1);
    if (isStraight(s)) outs++;
  }
  return outs;
}

// 0 — сильная, 1 — средняя, 2 — слабая
function bucketOf(hole, board, madeOnly = false) {
  const all = [...hole, ...board];
  const c = evalHand(all)[0], bc = evalHand(board)[0];
  const br = board.map(([r]) => RANK_UP.indexOf(r) + 2).sort((a, b) => b - a);
  const hr = hole.map(([r]) => RANK_UP.indexOf(r) + 2).sort((a, b) => b - a);
  const river = board.length >= 5 || madeOnly; // madeOnly — смотреть только на готовую руку, без дро
  // Сет/трипс, стрит, флеш и выше — если рука улучшила борд
  if (c >= 3 && c > bc) return 0;
  // Две пары двумя своими картами
  if (c === 2 && bc === 0 && hr.every((r) => br.includes(r))) return 0;
  // Пары
  let pair = -1;
  if (hr[0] === hr[1] && !br.includes(hr[0])) pair = hr[0] > br[0] ? 0 : 1;   // оверпара / карманная ниже топа
  else {
    const hit = hr.filter((r) => br.includes(r));
    if (hit.length) pair = Math.max(...hit) === br[0] ? 0 : 1;               // топ-пара / средняя-нижняя
  }
  if (pair === 0) return 0;
  // Дро (кроме ривера): флеш-дро или двусторонний стрит
  if (!river) {
    const suits = {};
    for (const [, s] of all) suits[s] = (suits[s] || 0) + 1;
    const fd = hole.some(([, s]) => suits[s] === 4);
    const so = straightOuts(all), sb = straightOuts(board);
    if (fd || (so >= 2 && so > sb)) return 0;
    if (pair === 1) return 1;
    if (so === 1 && sb < 1) return 1;                                         // гатшот
  }
  if (pair === 1) return 1;
  // Старшие карты: туз или обе карты выше борда
  if (hr[0] === 14 || hr[1] > br[0]) return 1;
  return 2;
}

// Ответ соперника на твоё действие ai: по корзинам доли фолд / колл / рейз
async function bkResponse(P, node, ai) {
  if (P.street === "flop") {
    const nd = P.lib.nodes[[...P.path, node.a[ai]].join("-")];
    return nd ? { a: nd.a, s: nd.s, scale: 100 } : null;
  }
  const nd = (await ask(nodeMsg(P, ai))).node;
  return nd && nd.t !== "end" && nd.t !== "chance" ? { a: nd.a, s: nd.s, scale: 1000 } : null;
}

const bkPct = (x) => Math.round(x * 100) + "%";

function bucketsData(cur) {
  const P = cur.post, bp = P.botP;
  const hands = P.street === "flop" ? P.hands[bp] : P.thands[bp];
  const w = P.street === "flop" ? P.w[bp] : P.tw[bp];
  const mine = new Set(cur.cards.map(cardId));
  const b = hands.map((h, k) => {
    const cs = strCards(h);
    if (w[k] <= 0 || cs.some((c) => mine.has(cardId(c)))) return -1;   // твои карты у него быть не могут
    return bucketOf(cs, P.board);
  });
  const size = [0, 0, 0], cls = [{}, {}, {}];
  b.forEach((x, k) => { if (x < 0) return; size[x] += w[k]; const c = classOf(hands[k]); cls[x][c] = (cls[x][c] || 0) + w[k]; });
  return { hands, w, b, size, all: size[0] + size[1] + size[2], cls };
}

// ============================================================
//  Панель «Как думать»: какой вопрос задать себе здесь, как на него ответить и какой ответ даёт солвер.
//  Те же факты уходят ИИ-тренеру, чтобы он разбирал конкретные руки, а не задавал вопросы.
// ============================================================
const isAggr = (a) => "bra".includes(a[0]);

// Тип ситуации: wait / lead — ты ходишь первым, и раздачу вёл соперник / ты сам; price — против ставки; value / middle / draw / bluff — когда ставить или чекать решаешь ты
function thinkKind(cards, board, facing, first = null) {
  if (facing) return "price";
  if (first) return first;
  const own = evalHand([...cards, ...board])[0], bv = evalHand(board)[0], made = bucketOf(cards, board, true);
  const drawing = board.length < 5 && handFacts(cards, board).draws.length > 0;
  const pairOwn = own > bv || cards[0][0] === cards[1][0];
  if (made === 0) return "value";
  if (drawing && !pairOwn) return "draw";
  return made === 1 && (pairOwn || board.length === 5) ? "middle" : "bluff";
}
const THINK = {
  wait: { name: "ты первый, а раздачу ведёт соперник", q: "Кто ставил или повышал последним?",
    how: ["Вспомни последнее повышение: до флопа или на прошлой улице.", "Если это был соперник, начни с чека почти с любой рукой, даже с сильной: у него в среднем руки лучше, и он часто поставит сам.", "Поставит — тогда вопрос меняется: «Хватает ли мне побед для такой цены?»"] },
  lead: { name: "ты первый, и раздачу ведёшь ты", q: "Кто ставил или повышал последним?",
    how: ["Последним до флопа повышал ты, значит, сильных рук у тебя больше.", "Поэтому на флопе ставь почти с любой рукой, чаще всего маленько, около трети банка.", "Дальше, на тёрне, уже решай по силе руки: заплатят ли худшие, сбросят ли лучшие."] },
  value: { name: "сильная готовая рука", q: "Какие руки хуже моей заплатят?",
    how: ["Вспомни руки слабее твоей, которым трудно сбросить: пара с кикером хуже, пара помладше, дро.", "Сравни их с руками лучше твоей. Если среди плативших больше худших, ставь.", "Чем больше таких худших рук и дро, тем крупнее ставка. Если заплатят только лучшие, чекай."] },
  middle: { name: "средняя рука", q: "Если я поставлю, кто заплатит: руки хуже или лучше моей?",
    how: ["Представь ставку: мусор сбросит, а он тебе и так проигрывает.", "Останутся в основном руки лучше? Тогда ставка ничего не даёт, чекай и иди к вскрытию дёшево.", "Если на борде много дро или пар помладше, маленькая ставка ещё имеет смысл."] },
  draw: { name: "дро без готовой пары", q: "Сбросит ли он достаточно рук, а если нет, сколько у меня аутов?",
    how: ["Посчитай, как часто он должен сбрасывать: ставка / (банк + ставка). Для трети банка это 25%, для 75% около 43%.", "У тебя есть запасной путь: можно усилиться. Поэтому хватает и чуть меньшей доли фолдов.", "Чем больше аутов, тем охотнее ставь. Со слабым дро чаще бери бесплатную карту."] },
  bluff: { name: "слабая рука", q: "Какие руки лучше моей он сбросит и достаточно ли их?",
    how: ["Назови руки лучше твоей, которые не выдержат ставку: старшие карты, слабые пары.", "Сравни с нужной долей: ставка / (банк + ставка).", "Если у него в основном пары и дро, он заплатит: сдавайся. На ривере блефуй руками, которым нечего терять при вскрытии."] },
  price: { name: "против ставки", q: "Хватает ли мне побед для такой цены?",
    how: ["Цена: сколько доплатить, делённое на банк вместе с твоим коллом. Против трети банка 20%, против 75% — 30%, против целого банка — 33%.", "Назови руки, с которыми он так ставит: сильные и блефы (дро, старшие карты). Как часто ты впереди?", "На ривере хватает победить чаще цены. Раньше нужен запас, потому что впереди ещё ставки: без дро около 20 пунктов. С дро на флопе обычно плати, на тёрне уже считай ауты. С очень сильной рукой спроси ещё: заплатят ли руки хуже, если я подниму?"] },
};

// Снимок для расчёта: берётся сразу, потому что после хода веса меняются
function thinkSnap(cur) {
  const P = cur.post, node = P.node, me = P.bets[cur.heroPos], opp = P.bets[other(cur.heroPos)];
  const d = bucketsData(cur), mine = evalHand([...cur.cards, ...P.board]);
  d.w = Float32Array.from(d.w);
  d.cmp = d.hands.map((h, k) => (d.b[k] < 0 ? 0 : Math.sign(cmpHand(evalHand([...strCards(h), ...P.board]), mine)))); // 1 — у соперника лучше
  const facing = node.a.includes("f"), pot = P.potStreet + me + opp;
  const bets = node.a.map((a, i) => ({ a, i, label: postLabel(a, P) })).filter((x) => isAggr(x.a)).map((x) => ({ ...x, risk: +x.a.slice(1) - me }));
  return { d, facing, pot, bets, river: P.board.length === 5,
    street: P.street, draw: P.board.length < 5 && handFacts(cur.cards, P.board).draws.length > 0, kind: thinkKind(cur.cards, P.board, facing, cur.heroPos === "BB" && P.lead ? (P.lead === "SB" ? "wait" : P.street === "flop" ? "lead" : null) : null),
    need: facing ? Math.min(opp - me, P.stack0) / (pot + opp - me) : 0, eq: facing ? equityVs(cur, d) : null,
    resp: bets.map((x) => bkResponse(P, node, x.i).catch(() => null)) };
}
// Самые частые руки соперника из заданной группы
function topHands(d, weight, n = 6) {
  const c = {};
  d.hands.forEach((h, k) => { const w = d.b[k] < 0 ? 0 : weight(k); if (w > 0.02) c[classOf(h)] = (c[classOf(h)] || 0) + w; });
  return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, n).map((e) => e[0]);
}
// Что будет после ставки: кто сбросит и кто заплатит, лучше или хуже твоей руки
function betOutcome(s, bet, resp) {
  if (!resp) return null;
  const { d } = s, fi = resp.a.indexOf("f"), fold = (k) => (fi < 0 ? 0 : resp.s[fi][k] / resp.scale);
  let all = 0, folds = 0, worse = 0, better = 0;
  d.b.forEach((x, k) => { if (x < 0) return; const f = fold(k), w = d.w[k]; all += w; folds += w * f; if (d.cmp[k] > 0) better += w * (1 - f); else if (d.cmp[k] < 0) worse += w * (1 - f); });
  if (all < 1e-6) return null;
  return { label: bet.label, need: bet.risk / (bet.risk + s.pot), fold: folds / all, worse: worse + better > 1e-6 ? worse / (worse + better) : null,
    payWorse: topHands(d, (k) => (d.cmp[k] < 0 ? d.w[k] * (1 - fold(k)) : 0)), payBetter: topHands(d, (k) => (d.cmp[k] > 0 ? d.w[k] * (1 - fold(k)) : 0)),
    foldBetter: topHands(d, (k) => (d.cmp[k] > 0 ? d.w[k] * fold(k) : 0)) };
}
const listOr = (l) => (l.length ? l.join(", ") : "почти никакие");
function betVerdict(kind, o) {
  // Ведущий ставит и ради худших рук, и ради фолдов: показываем то, что здесь работает
  if (kind === "lead") return o.worse !== null && o.worse >= 0.5 ? betVerdict("value", o)
    : `Сбросит ${bkPct(o.fold)}${o.fold >= o.need ? ": ставка окупается уже за счёт фолдов" : `, для чистого блефа нужно ${bkPct(o.need)}`}. Если заплатит, дальше ставь осторожнее: худших рук среди плативших ${o.worse === null ? "нет" : bkPct(o.worse)}.`;
  if (kind === "value" || kind === "middle") return o.worse === null ? "Почти всё сбросит, платить некому." : o.worse >= 0.5
    ? `Худших среди плативших ${bkPct(o.worse)}: ставка собирает деньги.` : `Худших среди плативших только ${bkPct(o.worse)}: платят в основном руки лучше.`;
  return o.fold >= o.need ? `Сбросит ${bkPct(o.fold)}, нужно ${bkPct(o.need)}: блеф окупается уже за счёт фолдов.`
    : `Сбросит ${bkPct(o.fold)}, нужно ${bkPct(o.need)}: одних фолдов не хватает${kind === "draw" ? ", остальное должны добрать ауты" : ""}.`;
}
// Границы запаса сверены с солвером на флопе и тёрне: без дро он до 10 пунктов в основном сбрасывает, от 25 почти всегда платит;
// с дро на флопе платит почти всегда, а на тёрне (осталась одна карта) уверенно — от 15 пунктов
const MARGIN = [0.1, 0.25], TURN_DRAW = 0.15;
function priceAdvice(s) {
  const gap = s.eq - s.need;
  if (gap < 0) return "fold";
  if (s.river) return "call";
  if (s.draw) return s.street === "turn" && gap < TURN_DRAW ? "close" : "call";
  return gap < MARGIN[0] ? "fold" : gap < MARGIN[1] ? "close" : "call";
}
function priceVerdict(s) {
  const gap = Math.round((s.eq - s.need) * 100), a = priceAdvice(s);
  return `Нужно побеждать в ${bkPct(s.need)} случаев, против его рук сейчас около ${bkPct(s.eq)}. ` + (gap < 0 ? "Цена не подходит: обычно фолд."
    : s.river ? "Цена подходит." : s.draw ? (a === "call" ? "Цена подходит, и дро ещё может доехать: обычно колл." : "Впритык: осталась одна карта. С флеш-дро или двусторонним стрит-дро чаще колл, с гатшотом чаще фолд.")
    : `Дро нет, а впереди ещё ставки, поэтому нужен запас. Здесь он ${gap} п.: ` + ({ fold: "мало, обычно фолд.", close: "впритык, бывает и колл, и фолд.", call: "хватает, обычно колл." })[a]);
}
const strengthNote = (s) => (s.river ? "" : "«Лучше» и «хуже» — на эту минуту: дро ещё может доехать, а впереди новые ставки, поэтому солвер иногда решает иначе.");

// Те же ответы текстом — для ИИ-тренера. Дописываются к решению, когда солвер ответит.
async function addThinkFacts(cur, dec) {
  try {
    const s = thinkSnap(cur), t = THINK[s.kind], out = [`Главный вопрос в этой ситуации (${t.name}): «${t.q}»`];
    if (s.facing && s.eq !== null) out.push(`Ответ: ${priceVerdict(s)} Руки соперника слабее героя: ${listOr(topHands(s.d, (k) => (s.d.cmp[k] < 0 ? s.d.w[k] : 0)))}. Сильнее: ${listOr(topHands(s.d, (k) => (s.d.cmp[k] > 0 ? s.d.w[k] : 0)))}.`);
    if (s.kind === "wait") out.push("Ответ: последним ставил или повышал соперник, поэтому герою обычно лучше начать с чека.");
    if (s.kind === "lead") out.push("Ответ: последним до флопа повышал герой, поэтому на флопе он обычно ставит, чаще небольшую ставку.");
    const res = await Promise.all(s.resp);
    s.bets.forEach((b, i) => {
      const o = betOutcome(s, b, res[i]); if (!o) return;
      out.push(`Если герой выберет «${o.label}»: соперник сбросит ${bkPct(o.fold)} рук (для чистого блефа нужно ${bkPct(o.need)}). Заплатят руки хуже: ${listOr(o.payWorse)}. Заплатят руки лучше: ${listOr(o.payBetter)}. Сбросят руки лучше: ${listOr(o.foldBetter)}.${o.worse === null ? "" : ` Среди плативших худших ${bkPct(o.worse)}.`}`);
    });
    if (!s.river) out.push("«Лучше» и «хуже» считаются по нынешнему борду, без будущих карт.");
    dec.facts.push(...out);
  } catch (e) { console.warn("think", e); }
}

function renderBuckets() {
  const box = $("#bkPanel"), cur = state.cur;
  if (!state.showBk || !cur) { box.hidden = true; return; }
  box.hidden = false;
  const P = cur.post, head = '<div class="box-title">🧭 Как думать</div>';
  if (cur.phase !== "hero" || cur.answered !== null || !P || !P.node) {
    box.innerHTML = head + `<div class="step-title">${P || cur.phase === "done" ? "Подсказка появится в твой ход." : "Работает после флопа. До флопа решение берётся из таблицы: кнопка «Подсказка»."}</div>`;
    return;
  }
  const key = P.street + "|" + P.path.join("-") + "|" + P.hist.join("-");
  if (!P.think || P.think.key !== key) {
    const s = thinkSnap(cur), mark = P.think = { key, s, open: false, res: null };
    if (!s.d.all) { box.innerHTML = head; return; }
    Promise.all(s.resp).then((res) => { mark.res = res; if (state.cur === cur && P.think === mark) renderBuckets(); });
  }
  const { s, open, res } = P.think, t = THINK[s.kind], d = s.d;
  let html = head + `<div class="bk-note first">Твоя ситуация: ${t.name}</div><div class="think-q">${t.q}</div><ol class="think-how">${t.how.map((x) => `<li>${x}</li>`).join("")}</ol>`;
  if (!open) { box.innerHTML = html + '<button class="replay think-btn" data-think="1">Ответил себе? Показать ответ</button>'; return; }
  html += `<div class="bk-sub">Что у него сейчас</div><div class="bk-bar">${BK.map((bk, x) => `<i style="background:${bk.color};width:${(d.size[x] / d.all * 100).toFixed(1)}%"></i>`).join("")}</div>` +
    BK.map((bk, x) => `<div class="bk-row"><span class="bk-dot" style="background:${bk.color}"></span><b>${bk.name} ${bkPct(d.size[x] / d.all)}</b><div class="bk-note">${bk.note}</div></div>`).join("");
  if (s.facing && s.eq !== null) html += `<div class="bk-sub">Ответ: ${priceVerdict(s)}</div>
    <div class="bk-resp">Слабее тебя: ${listOr(topHands(d, (k) => (d.cmp[k] < 0 ? d.w[k] : 0)))}</div><div class="bk-resp">Сильнее: ${listOr(topHands(d, (k) => (d.cmp[k] > 0 ? d.w[k] : 0)))}</div>`;
  if (s.kind === "wait") { box.innerHTML = html + '<div class="bk-sub">Ответ: последним ставил или повышал соперник, поэтому обычно чек.</div>'; return; }
  if (s.kind === "lead") html += '<div class="bk-sub">Ответ: последним повышал ты, поэтому обычно ставка.</div>';
  if (!res) html += '<div class="bk-note first">Считаю…</div>';
  else s.bets.forEach((b, i) => {
    const o = betOutcome(s, b, res[i]); if (!o) return;
    const k = s.facing ? "value" : s.kind;
    html += `<div class="bk-act">${o.label}</div><div class="bk-resp"><b>${betVerdict(k, o)}</b></div>` + (k === "value" || k === "middle" || k === "lead"
      ? `<div class="bk-resp">Заплатят хуже: ${listOr(o.payWorse)}</div><div class="bk-resp">Заплатят лучше: ${listOr(o.payBetter)}</div>`
      : `<div class="bk-resp">Сбросят лучше тебя: ${listOr(o.foldBetter)}</div><div class="bk-resp">Заплатят: ${listOr([...o.payBetter, ...o.payWorse].slice(0, 7))}</div>`);
  });
  box.innerHTML = html + (strengthNote(s) ? `<div class="bk-note first">${strengthNote(s)}</div>` : "");
}
function bucketsClick(e) {
  if (!e.target.closest("[data-think]") || !state.cur || !state.cur.post || !state.cur.post.think) return;
  state.cur.post.think.open = true; renderBuckets();
}
