// ---------- Школа: префлоп 6-max, порядок ходов, расчёты, итоги игры ----------
// Отдельный экран поверх хедз-ап тренера. Берёт из app.js карты, сетку и хранилище, из learn.js — bigSave и интервалы повторения.

// ===== Чарты 6-max, 100bb =====
// Упрощённые учебные диапазоны: одно действие на руку, это НЕ выгрузка солвера. Формат записи — как в ranges.js.
// from — спот, из которого герой сюда приходит (раздаются только руки, которыми он открылся).
const POS6 = ["UTG", "MP", "CO", "BTN", "SB", "BB"];
const SIX = {
  UTG: { title: "Открытие с UTG", hero: "UTG", acts: [["fold", "Фолд"], ["raise", "Рейз 2.5bb"]], rest: "fold",
    order: [["raise", "55+, A2s+, K9s+, Q9s+, J9s+, T9s, ATo+, KJo+"]] },
  MP: { title: "Открытие с MP", hero: "MP", acts: [["fold", "Фолд"], ["raise", "Рейз 2.5bb"]], rest: "fold",
    order: [["raise", "44+, A2s+, K7s+, Q9s+, J9s+, T8s+, 98s, 87s, 76s, ATo+, KTo+, QJo"]] },
  CO: { title: "Открытие с CO", hero: "CO", acts: [["fold", "Фолд"], ["raise", "Рейз 2.5bb"]], rest: "fold",
    order: [["raise", "22+, A2s+, K4s+, Q7s+, J8s+, T8s+, 97s+, 86s+, 76s, 65s, 54s, A8o+, A5o, KTo+, QTo+, JTo"]] },
  BTN: { title: "Открытие с BTN", hero: "BTN", acts: [["fold", "Фолд"], ["raise", "Рейз 2.5bb"]], rest: "fold",
    order: [["raise", "22+, A2s+, K2s+, Q3s+, J5s+, T6s+, 96s+, 85s+, 75s+, 64s+, 53s+, A2o+, K8o+, Q9o+, J9o+, T8o+, 98o"]] },
  SB: { title: "Открытие с SB", hero: "SB", acts: [["fold", "Фолд"], ["raise", "Рейз 3bb"]], rest: "fold",
    order: [["raise", "22+, A2s+, K2s+, Q4s+, J6s+, T7s+, 96s+, 86s+, 75s+, 64s+, 54s, A2o+, K9o+, Q9o+, J9o+, T9o"]] },
  BB_UTG: { title: "BB против рейза UTG", hero: "BB", bets: { UTG: "Рейз 2.5" }, acts: [["fold", "Фолд"], ["call", "Колл 2.5bb"], ["3bet", "3-бет 11bb"]], rest: "fold",
    order: [["3bet", "QQ+, AKs, AKo, A5s-A4s"], ["call", "22+, A2s+, K9s+, Q9s+, J9s+, T8s+, 97s+, 87s, 76s, 65s, 54s, AJo+, KQo"]] },
  BB_CO: { title: "BB против рейза CO", hero: "BB", bets: { CO: "Рейз 2.5" }, acts: [["fold", "Фолд"], ["call", "Колл 2.5bb"], ["3bet", "3-бет 11bb"]], rest: "fold",
    order: [["3bet", "JJ+, AQs+, AKo, KQs, A5s-A4s"], ["call", "22+, A2s+, K6s+, Q8s+, J8s+, T7s+, 97s+, 86s+, 75s+, 65s, 54s, A9o+, KTo+, QTo+, JTo"]] },
  BB_BTN: { title: "BB против рейза BTN", hero: "BB", bets: { BTN: "Рейз 2.5" }, acts: [["fold", "Фолд"], ["call", "Колл 2.5bb"], ["3bet", "3-бет 11bb"]], rest: "fold",
    order: [["3bet", "TT+, ATs+, KJs+, AQo+, A5s-A3s"], ["call", "22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 75s+, 64s+, 53s+, 43s, A4o+, K9o+, Q9o+, J9o+, T8o+, 98o"]] },
  BB_SB: { title: "BB против рейза SB", hero: "BB", bets: { SB: "Рейз 3" }, acts: [["fold", "Фолд"], ["call", "Колл 3bb"], ["3bet", "3-бет 9bb"]], rest: "fold",
    order: [["3bet", "99+, ATs+, KTs+, QJs, AJo+, KQo, A5s-A2s"], ["call", "22+, A2s+, K2s+, Q2s+, J5s+, T6s+, 95s+, 85s+, 74s+, 64s+, 53s+, 43s, A2o+, K6o+, Q8o+, J8o+, T8o+, 97o+, 87o"]] },
  SB_UTG: { title: "SB против рейза UTG", hero: "SB", bets: { UTG: "Рейз 2.5" }, acts: [["fold", "Фолд"], ["3bet", "3-бет 11bb"]], rest: "fold",
    order: [["3bet", "TT+, AQs+, KQs, AKo, A5s"]] },
  SB_CO: { title: "SB против рейза CO", hero: "SB", bets: { CO: "Рейз 2.5" }, acts: [["fold", "Фолд"], ["3bet", "3-бет 11bb"]], rest: "fold",
    order: [["3bet", "88+, ATs+, KJs+, QJs, AQo+, A5s-A4s"]] },
  SB_BTN: { title: "SB против рейза BTN", hero: "SB", bets: { BTN: "Рейз 2.5" }, acts: [["fold", "Фолд"], ["3bet", "3-бет 11bb"]], rest: "fold",
    order: [["3bet", "77+, A9s+, KTs+, QTs+, JTs, AJo+, KQo, A5s-A3s"]] },
  BTN_UTG: { title: "BTN против рейза UTG", hero: "BTN", bets: { UTG: "Рейз 2.5" }, acts: [["fold", "Фолд"], ["call", "Колл 2.5bb"], ["3bet", "3-бет 7.5bb"]], rest: "fold",
    order: [["3bet", "QQ+, AKs, AKo, A5s"], ["call", "66-JJ, ATs+, KTs+, QTs+, JTs, T9s, AQo"]] },
  BTN_CO: { title: "BTN против рейза CO", hero: "BTN", bets: { CO: "Рейз 2.5" }, acts: [["fold", "Фолд"], ["call", "Колл 2.5bb"], ["3bet", "3-бет 7.5bb"]], rest: "fold",
    order: [["3bet", "TT+, AJs+, KQs, AQo+, A5s-A4s"], ["call", "44-99, A9s-ATs, KTs-KJs, QTs+, JTs, T9s, 98s, AJo, KQo"]] },
  MP_3B: { title: "MP открылся, BTN сделал 3-бет", hero: "MP", from: "MP", bets: { MP: "Рейз 2.5", BTN: "3-бет 7.5" }, acts: [["fold", "Фолд"], ["call", "Колл 7.5bb"], ["4bet", "4-бет 20bb"]], rest: "fold",
    order: [["4bet", "QQ+, AKs, AKo, A5s"], ["call", "99-JJ, AJs-AQs, KQs, JTs"]] },
  CO_3B: { title: "CO открылся, BTN сделал 3-бет", hero: "CO", from: "CO", bets: { CO: "Рейз 2.5", BTN: "3-бет 7.5" }, acts: [["fold", "Фолд"], ["call", "Колл 7.5bb"], ["4bet", "4-бет 20bb"]], rest: "fold",
    order: [["4bet", "QQ+, AKs, AKo, A5s"], ["call", "88-JJ, AJs-AQs, KQs, QJs, JTs, AQo"]] },
  BTN_3B: { title: "BTN открылся, BB сделал 3-бет", hero: "BTN", from: "BTN", bets: { BTN: "Рейз 2.5", BB: "3-бет 11" }, acts: [["fold", "Фолд"], ["call", "Колл 11bb"], ["4bet", "4-бет 24bb"]], rest: "fold",
    order: [["4bet", "QQ+, AKs, AKo, A5s-A4s"], ["call", "55-JJ, A9s-AQs, KTs+, QTs+, JTs, T9s, 98s, AJo-AQo, KQo"]] },
};
const OPENS = ["UTG", "MP", "CO", "BTN", "SB"];

const SCH = {
  d: { over: {}, last: {}, mist: {}, day: null, games: [], bank: null }, // что хранится: правки чартов, последние ответы, ошибки, план дня, деньги на игру; games — старый ручной журнал, больше не используется
  tab: "today", spot: "UTG", kind: { ord: "ALL", math: "ALL", ppl: "ALL" }, chart: false, edit: false, q: null, recent: [],
};
const saveSchool = () => bigSave("school", SCH.d);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const pc = (x) => Math.round(x * 100) + "%";

function strat6(id) {
  if (!SIX[id].strat) SIX[id].strat = buildStrategy(SIX[id]);
  return { ...SIX[id].strat, ...(SCH.d.over[id] || {}) };
}
function hands6(id) {
  if (!SIX[id].from) return ALL_HANDS;
  const open = strat6(SIX[id].from);
  return ALL_HANDS.filter((h) => open[h] === "raise");
}
const share = (hands, base) => hands.reduce((s, h) => s + combos(h), 0) / base.reduce((s, h) => s + combos(h), 0);

// Пограничная рука: рядом в сетке есть рука с другим действием. Такие руки учить полезнее, чем AA и 72o.
function isEdge(hand, st, set) {
  const n = ALL_HANDS.indexOf(hand), i = Math.floor(n / 13), j = n % 13;
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => {
    const y = i + a, x = j + b;
    return y >= 0 && y < 13 && x >= 0 && x < 13 && set.has(handAt(y, x)) && st[handAt(y, x)] !== st[hand];
  });
}

// ===== Стол на шесть мест =====
// seats: позиция -> {text, fold, me, act}
function tableHTML(seats, list = POS6) {
  const at = list.length === 2 ? { BTN: [50, 84], BB: [50, 16] }
    : { BTN: [50, 86], SB: [14, 68], BB: [14, 30], UTG: [50, 14], MP: [86, 30], CO: [86, 68] };
  return `<div class="t6"><div class="t6-felt">${list.length === 2 ? "2 игрока" : "ходят по часовой ↻"}</div>` + list.map((p) => {
    const s = seats[p] || {};
    return `<div class="t6-seat${s.fold ? " out" : ""}${s.me ? " me" : ""}${s.act ? " act6" : ""}" style="left:${at[p][0]}%;top:${at[p][1]}%">
      <b>${list.length === 2 && p === "BTN" ? "BTN = SB" : p}${p === "BTN" ? ' <i class="t6-d">D</i>' : ""}</b><small>${s.fold ? "фолд" : s.text || (s.me ? "ты" : "ждёт")}</small></div>`;
  }).join("") + "</div>";
}

// ===== Вопросы =====
// {type, title, text, html, opts: [[ключ, подпись, цвет]], ans, why, key}
function qPre() {
  const due = Object.entries(SCH.d.mist).filter(([k, m]) => m.due <= Date.now() && k.split("|")[0] in SIX);
  const inTab = due.filter(([k]) => SCH.spot === "ALL" || (SCH.spot === "OPENS" ? OPENS.includes(k.split("|")[0]) : k.split("|")[0] === SCH.spot));
  let id, hand, review = false;
  if (inTab.length && Math.random() < 0.5) {
    [id, hand] = inTab.sort((a, b) => a[1].due - b[1].due)[0][0].split("|");
    review = hands6(id).includes(hand);
  }
  if (!review) {
    id = SCH.spot === "ALL" ? pick(Object.keys(SIX)) : SCH.spot === "OPENS" ? pick(OPENS) : SCH.spot;
    const st = strat6(id), all = hands6(id), set = new Set(all);
    const edge = all.filter((h) => isEdge(h, st, set) && !SCH.recent.includes(h));
    hand = edge.length && Math.random() < 0.65 ? pick(edge) : weightedPick(all, combos);
  }
  SCH.recent = [hand, ...SCH.recent].slice(0, 8);
  const sp = SIX[id], bets = sp.bets || {}, seats = {};
  // Последний рейзер: места после него и до героя уже сбросили, остальные до первого рейза — тоже
  const heroAt = POS6.indexOf(sp.hero);
  POS6.forEach((p, i) => {
    if (p === sp.hero) seats[p] = { me: true, act: true, text: bets[p] || "ты" };
    else if (bets[p]) seats[p] = { text: bets[p] };
    else if (sp.from || i < heroAt) seats[p] = { fold: true };
  });
  return { type: "pre:" + id, group: "pre", id, hand, key: `${id}|${hand}`, review, title: sp.title, text: `Ты на ${sp.hero}. Что делаешь?`,
    html: tableHTML(seats) + `<div class="cards sch-cards">${makeCards(hand).map((c) => cardHTML(c)).join("")}</div>`,
    opts: sp.acts.map(([k, l]) => [k, l, ACTIONS[k].color]), ans: strat6(id)[hand], why: whyPre(id, hand) };
}
// Объяснение: как играют соседние руки того же вида (та же старшая карта, та же масть/разномасть)
function whyPre(id, hand) {
  const st = strat6(id), set = new Set(hands6(id));
  const same = ALL_HANDS.filter((h) => set.has(h) && (hand.length === 2 ? h.length === 2 : h.length === 3 && h[0] === hand[0] && h[2] === hand[2]));
  const name = hand.length === 2 ? "Пары" : `${hand[0]}x ${hand[2] === "s" ? "одномастные" : "разномастные"}`;
  return `<b>${hand} — ${ACTIONS[st[hand]].name.toLowerCase()}.</b> ${name}: ` + SIX[id].acts.map(([a]) => {
    const l = same.filter((h) => st[h] === a);
    return l.length ? `${ACTIONS[a].name.toLowerCase()} — ${l.join(", ")}` : "";
  }).filter(Boolean).join("; ") + ".";
}

const ORDER_KINDS = { next: "Кто ходит следующим", flop: "Порядок после флопа", name: "Названия рейзов", left: "Сколько игроков осталось", hu: "Хедз-ап" };
const PRE_ORDER = "Префлоп: UTG → MP → CO → BTN → SB → BB, потом снова по кругу.";
const POST_ORDER = "После флопа: SB → BB → UTG → MP → CO → BTN. Баттон всегда последний.";
function qOrder() {
  const kind = SCH.kind.ord === "ALL" ? pickWeak("ord", Object.keys(ORDER_KINDS)) : SCH.kind.ord;
  const base = { type: "ord:" + kind, group: "ord", title: ORDER_KINDS[kind] };
  const posOpts = (l) => l.map((p) => [p, p, "#1f6b47"]);
  if (kind === "next") {
    const i = Math.floor(Math.random() * 4), v = pick(["open", "3bet", "3bet", "back"]);
    const seats = {}, open = POS6[i];
    POS6.slice(0, i).forEach((p) => (seats[p] = { fold: true }));
    seats[open] = { text: "Рейз 2.5" };
    if (v === "open") {
      seats[open].act = true;
      return { ...base, text: `${open} сделал рейз. Кто ходит следующим?`, html: tableHTML(seats), opts: posOpts(POS6.filter((p) => p !== open)), ans: POS6[i + 1], why: PRE_ORDER };
    }
    const j = i + 1 + Math.floor(Math.random() * (5 - i)), re = POS6[j], rest = POS6.slice(j + 1);
    POS6.slice(i + 1, j).forEach((p) => (seats[p] = { fold: true }));
    seats[re] = { text: "3-бет 9", act: true };
    if (v === "back") rest.forEach((p) => (seats[p] = { fold: true }));
    const ans = v === "back" || !rest.length ? open : rest[0];
    return { ...base, text: `${open} сделал рейз, ${re} — 3-бет.${v === "back" && rest.length ? ` ${rest.join(" и ")}: фолд.` : ""} Кто ходит следующим?`,
      html: tableHTML(seats), opts: posOpts(POS6.filter((p) => p !== re)), ans,
      why: (ans === open ? `Больше никого не осталось, ход возвращается к ${open}: он должен ответить на 3-бет. ` : `Сначала решают те, кто сидит после ${re}, и только потом ${open}. `) + PRE_ORDER };
  }
  if (kind === "flop") {
    const n = pick([2, 3, 3]), last = Math.random() < 0.4;
    const l = POS6.slice().sort(() => Math.random() - 0.5).slice(0, n);
    const sorted = ["SB", "BB", "UTG", "MP", "CO", "BTN"].filter((p) => l.includes(p));
    const seats = {}; POS6.forEach((p) => (seats[p] = l.includes(p) ? { text: "в игре" } : { fold: true }));
    return { ...base, text: `До флопа дошли ${POS6.filter((p) => l.includes(p)).join(", ")}. Кто ходит ${last ? "последним" : "первым"}?`, html: tableHTML(seats),
      opts: posOpts(POS6.filter((p) => l.includes(p))), ans: last ? sorted[n - 1] : sorted[0], why: `Здесь порядок такой: ${sorted.join(" → ")}. ${POST_ORDER}` };
  }
  if (kind === "name") {
    const names = ["Опен-рейз", "3-бет", "4-бет", "5-бет"], sizes = ["2.5bb", "8bb", "20bb", "45bb"];
    const n = Math.floor(Math.random() * 4), i = Math.floor(Math.random() * 5), j = i + 1 + Math.floor(Math.random() * (5 - i));
    const who = [POS6[i], POS6[j]], seq = sizes.slice(0, n + 1).map((s, k) => `${who[k % 2]} ставит ${s}`);
    const seats = {}; POS6.forEach((p) => (seats[p] = who.includes(p) ? { text: p === who[1] && n === 0 ? "ждёт" : sizes[p === who[n % 2] ? n : n - 1], act: p === who[n % 2] } : (n > 1 || POS6.indexOf(p) < j ? { fold: true } : {})));
    return { ...base, text: `${seq.join(", ")}. Как называется последнее повышение?`, html: tableHTML(seats), opts: names.map((x) => [x, x, "#1f6b47"]), ans: names[n],
      why: "Большой блайнд считается первой ставкой. Дальше по порядку: опен-рейз, 3-бет, 4-бет, 5-бет." };
  }
  if (kind === "left") {
    const i = Math.floor(Math.random() * 5), seats = {};
    POS6.slice(0, i).forEach((p) => (seats[p] = { fold: true })); seats[POS6[i]] = { me: true, act: true };
    return { ...base, text: `${i ? "Все до тебя сбросили. " : ""}Ты на ${POS6[i]}. Сколько игроков ещё ходят после тебя?`, html: tableHTML(seats),
      opts: [1, 2, 3, 4, 5].map((x) => [String(x), String(x), "#1f6b47"]), ans: String(5 - i), why: `После ${POS6[i]} ходят: ${POS6.slice(i + 1).join(", ")}. Чем их меньше, тем шире можно открываться.` };
  }
  const post = Math.random() < 0.5;
  return { ...base, text: `За столом двое. Кто ходит первым ${post ? "на флопе" : "до флопа"}?`, html: tableHTML({ BTN: { text: "0.5bb" }, BB: { text: "1bb" } }, ["BTN", "BB"]),
    opts: [["BTN", "BTN (он же SB)", "#1f6b47"], ["BB", "BB", "#1f6b47"]], ans: post ? "BB" : "BTN",
    why: "В хедз-апе баттон сам ставит малый блайнд. До флопа он ходит первым, после флопа — последним. За столом на шестерых BTN и SB — разные игроки." };
}

const MATH_KINDS = { odds: "Шансы банка", outs: "Ауты", call: "Колл с дро", combos: "Комбинации", mdf: "Защита и блеф", eq: "Рука против руки" };
const DRAWS = [["флеш-дро", 9], ["двустороннее стрит-дро", 8], ["гатшот (стрит-дро в одну карту)", 4], ["флеш-дро и гатшот", 12], ["флеш-дро и двустороннее стрит-дро", 15]];
const BETS = [[1 / 4, "1/4"], [1 / 3, "1/3"], [1 / 2, "1/2"], [2 / 3, "2/3"], [3 / 4, "3/4"], [1, "весь"], [1.5, "1.5 банка"], [2, "2 банка"]];
// Три неверных варианта, которые заметно отличаются от верного и друг от друга
function pctOpts(ans, pool, gap = 0.04) {
  const l = [ans];
  for (const x of pool.slice().sort(() => Math.random() - 0.5)) if (l.length < 4 && x > 0 && x < 1 && l.every((y) => Math.abs(x - y) >= gap)) l.push(x);
  return l.sort((a, b) => a - b).map((x) => [pc(x), pc(x), "#1f6b47"]);
}
const oneCard = (o, unseen) => o / unseen;
const twoCards = (o) => 1 - ((47 - o) * (46 - o)) / (47 * 46);

function qMath() {
  const kind = SCH.kind.math === "ALL" ? pickWeak("math", Object.keys(MATH_KINDS)) : SCH.kind.math;
  const base = { type: "math:" + kind, group: "math", title: MATH_KINDS[kind], html: "" };
  const pot = pick([12, 24, 36, 48, 60, 120]), [fr] = pick(BETS), bet = Math.round(pot * fr), need = bet / (pot + 2 * bet);
  if (kind === "odds") return { ...base, text: `В банке ${pot}, соперник ставит ${bet}. Сколько эквити нужно для колла?`, ans: pc(need),
    opts: pctOpts(need, BETS.map(([f]) => f / (1 + 2 * f)).concat(bet / (pot + bet)), 0.03), why: `Платишь ${bet}, чтобы разыграть банк ${pot} + ${bet} + ${bet} = ${pot + 2 * bet}. ${bet} / ${pot + 2 * bet} = ${pc(need)}.` };
  if (kind === "outs") {
    const [name, o] = pick(DRAWS), v = pick(["turn", "river", "both"]);
    const p = v === "both" ? twoCards(o) : oneCard(o, v === "turn" ? 47 : 46);
    return { ...base, text: `У тебя ${name}. ${v === "both" ? "Ты на флопе и увидишь обе карты" : v === "turn" ? "Ты на флопе и увидишь только тёрн" : "Ты на тёрне, осталась одна карта"}. Какой шанс усилиться?`, ans: pc(p),
      opts: pctOpts(p, [4, 6, 8, 9, 12, 15].flatMap((x) => [twoCards(x), oneCard(x, 47)])),
      why: `Аутов ${o}. Быстрая прикидка: ${v === "both" ? `${o} × 4 ≈ ${o * 4}%${o > 9 ? " (при большом числе аутов завышает)" : ""}` : `${o} × 2 ≈ ${o * 2}%`}. Точно: ${pc(p)}.` };
  }
  if (kind === "call") {
    let name, o, b, nd, p, k = 0;
    do { [name, o] = pick(DRAWS); b = Math.round(pot * pick(BETS)[0]); nd = b / (pot + 2 * b); p = o / 46; } while (Math.abs(p - nd) < 0.03 && ++k < 99);
    return { ...base, text: `Тёрн, у тебя ${name}. В банке ${pot}, соперник ставит ${b} и это его последние фишки. Что делаешь?`, ans: p > nd ? "call" : "fold",
      opts: [["fold", "Фолд", ACTIONS.fold.color], ["call", "Колл", ACTIONS.call.color]],
      why: `Нужно ${pc(nd)} (${b} / ${pot + 2 * b}), а шанс усилиться ${pc(p)} (${o} из 46). ${p > nd ? "Хватает — колл." : "Не хватает — фолд."} Считаем, что усиление всегда выигрывает.` };
  }
  if (kind === "combos") {
    const [a, b] = RANKS.slice(0, 9).split("").sort(() => Math.random() - 0.5).slice(0, 2).sort((x, y) => RANKS.indexOf(x) - RANKS.indexOf(y));
    const v = pick([
      [`${a}${b} (любые масти)`, 16, "4 × 4 = 16: 4 одномастные и 12 разномастных."], [`${a}${b}s`, 4, "По одной на каждую масть."], [`${a}${b}o`, 12, "Всего 16 минус 4 одномастные."],
      [`${a}${a}`, 6, "Пары: 4 × 3 / 2 = 6."], [`${a}${a}, если на борде одна ${a}`, 3, `Осталось три ${a}: 3 × 2 / 2 = 3.`],
      [`${a}${b}, если на борде одна ${a}`, 12, `Осталось три ${a} и четыре ${b}: 3 × 4 = 12.`], [`${a}${b}, если на борде ${a} и ${b}`, 9, "3 × 3 = 9."],
      [`${a}${a}, если на борде две ${a}`, 1, "Осталось две карты, из них одна комбинация."]]);
    const opts = [v[1], ...[1, 3, 4, 6, 8, 9, 12, 16].filter((x) => x !== v[1]).sort(() => Math.random() - 0.5).slice(0, 3)].sort((x, y) => x - y);
    return { ...base, text: `Сколько комбинаций у руки ${v[0]}?`, ans: String(v[1]), opts: opts.map((x) => [String(x), String(x), "#1f6b47"]), why: v[2] };
  }
  if (kind === "mdf") {
    const bluff = Math.random() < 0.5, al = bet / (pot + bet), p = bluff ? al : 1 - al;
    return { ...base, text: bluff ? `В банке ${pot}, ты блефуешь на ${bet} рукой без шансов усилиться. Как часто соперник должен сбрасывать, чтобы блеф вышел в ноль?`
        : `В банке ${pot}, соперник ставит ${bet}. Какую часть диапазона нужно продолжать, чтобы он не мог выгодно блефовать любыми картами?`, ans: pc(p),
      opts: pctOpts(p, BETS.flatMap(([f]) => [f / (1 + f), 1 / (1 + f)])),
      why: bluff ? `Рискуешь ${bet}, чтобы забрать ${pot}: ${bet} / (${pot} + ${bet}) = ${pc(p)}.` : `Банк / (банк + ставка) = ${pot} / ${pot + bet} = ${pc(p)}. Это ориентир для всего диапазона, а не для одной руки.` };
  }
  const [h1, h2, name, note] = pick(MATCHUPS), c1 = makeCards(h1);
  let c2; do c2 = makeCards(h2, c1); while (!c2);
  const e = equity(c1, c2);
  const side = (c, t) => `<div><small>${t}</small><div class="cards">${c.map((x) => cardHTML(x)).join("")}</div></div>`;
  return { ...base, text: "Олл-ин до флопа. Какое примерно у тебя эквити?", html: `<div class="vs">${side(c1, "ты")}<b>против</b>${side(c2, "соперник")}</div>`, ans: pc(e),
    opts: pctOpts(e, [0.18, 0.31, 0.43, 0.55, 0.68, 0.81, 0.92], 0.09), why: `${name}: примерно ${pc(e)}. ${note}` };
}
const MATCHUPS = [
  ["QQ", "AKs", "Пара против двух старших карт", "Почти монетка, пара чуть впереди."], ["AKo", "JJ", "Две старшие карты против пары", "Почти монетка, пара чуть впереди."],
  ["KK", "QQ", "Старшая пара против младшей", "Старшая выигрывает примерно 4 раза из 5."], ["88", "AA", "Младшая пара против старшей", "Младшая выигрывает примерно 1 раз из 5."],
  ["AKo", "AQo", "Доминация: общий туз, твой кикер старше", "Поэтому слабые тузы опасны против сильных диапазонов."], ["KJo", "AJo", "Доминация: общая карта, твой кикер младше", "Поэтому KJ и QJ часто сбрасывают с ранних позиций."],
  ["AKo", "76s", "Две старшие карты против двух младших", "Младшие одномастные выигрывают чаще, чем кажется."], ["KK", "AQo", "Пара против одной старшей карты", "Соперника спасает в основном туз."],
  ["AA", "87s", "Тузы против одномастных коннекторов", "Даже тузы проигрывают примерно 1 раз из 4–5."], ["A9o", "KQs", "Одна старшая карта против двух средних", "Небольшой перевес у туза."],
];
// Эквити перебором случайных бордов (оценщик рук — из postflop.js)
function equity(a, b, n = 6000) {
  const deck = [];
  for (const r of RANKS) for (const s of SUITS) if (![...a, ...b].some((c) => c[0] === r && c[1] === s)) deck.push([r, s]);
  let win = 0;
  for (let t = 0; t < n; t++) {
    for (let i = 0; i < 5; i++) { const j = i + Math.floor(Math.random() * (deck.length - i)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const bd = deck.slice(0, 5), r = cmpHand(evalHand([...a, ...bd]), evalHand([...b, ...bd]));
    win += r > 0 ? 1 : r < 0 ? 0 : 0.5;
  }
  return win / n;
}

// Темы, где точность ниже, попадаются чаще
function pickWeak(group, kinds) {
  return weightedPick(kinds, (k) => { const s = acc(`${group}:${k}`); return s.n < 5 ? 2 : 0.5 + 3 * (1 - s.c / s.n); });
}
function acc(type) { const h = SCH.d.last[type] || ""; return { n: h.length, c: [...h].filter((x) => x === "1").length }; }
const mastered = (type) => { const s = acc(type); return s.n >= 20 && s.c >= 18; };

// ===== Против слабых игроков =====
// Общие принципы микролимитов, не расчёт солвера: здесь зарабатывают на чужих ошибках.
const PEOPLE_KINDS = { who: "Узнай тип игрока", value: "Ставка с сильной рукой", bluff: "Блефовать или нет", fold: "Против агрессии", pre: "До флопа" };
// [тема, ситуация, верный ответ, неверные ответы, почему]
const PEOPLE = [
  ["who", "Игрок входит почти в каждую раздачу, чаще коллом, и доходит до вскрытия со второй парой. Кто это?", "Коллер: платит слишком часто", ["Очень тугой игрок", "Агрессивный регуляр"], "Много коллов и мало рейзов — главный источник твоей прибыли. Ставь крупнее с сильными руками, почти не блефуй."],
  ["who", "За час игрок сыграл пять рук, и каждый раз показывал старшие пары или AK. Кто это?", "Тугой: ставит только с сильным", ["Коллер", "Маньяк"], "Против его ставок сбрасывай средние руки, зато чаще забирай блайнды: он легко отдаёт их."],
  ["who", "Игрок рейзит каждую вторую руку и ставит на всех улицах, вскрывает мусор. Кто это?", "Маньяк: ставит слишком часто", ["Тугой игрок", "Коллер"], "Против него плати шире с хорошими парами и дай ему блефовать. Перебить его блефом трудно."],
  ["who", "Ты видишь игрока впервые, сыграно пять раздач. Что о нём думать?", "Пока мало данных: играй по чартам", ["Он коллер", "Он маньяк"], "Пять раздач ничего не доказывают. Меняй игру, когда увидел привычку несколько раз."],
  ["value", "Коллер заколлировал рейз. Флоп K-8-3, у тебя AK. Он чекнул. Что делаешь?", "Ставка 75% банка", ["Чек, чтобы заманить", "Ставка 25% банка"], "Он заплатит с любым королём, восьмёркой и карманной парой. Чем больше банк сейчас, тем больше выиграешь."],
  ["value", "Ривер, у тебя сет, флеша и стрита на борде нет. Коллер чекнул. Какая ставка?", "Крупная: 75–100% банка", ["Маленькая: 25%, чтобы не спугнуть", "Чек"], "Кто решил платить, часто платит и маленькую, и большую ставку. Мелкая ставка дарит ему деньги."],
  ["value", "Коллер дошёл до ривера, у тебя топ-пара с тузом. Борд K-9-5-4-2, флеша нет. Он чекнул. Что делаешь?", "Ставка примерно полбанка", ["Чек: вдруг у него две пары", "Олл-ин в три банка"], "Он заплатит с худшим королём и девяткой. Таких рук больше, чем двух пар. Слишком большую ставку оплатят в основном лучшие руки."],
  ["value", "Флоп Q-J-6 с двумя червами, у тебя QQ. Коллер чекнул. Что делаешь?", "Ставлю крупно", ["Чекаю, чтобы заманить", "Ставлю минимум"], "Много дро и пар, которые заплатят сейчас. Если дро не доедет, на ривере он уже не заплатит."],
  ["bluff", "Коллер заплатил на флопе и тёрне. Ривер ничего не изменил, у тебя не доехало флеш-дро. Что делаешь?", "Чек и сдаюсь", ["Блефую на весь банк", "Блефую на треть банка"], "Он не сбрасывает пары. Блеф против того, кто не умеет сбрасывать, просто теряет деньги."],
  ["bluff", "Тугой игрок заколлировал твой рейз на BB. Флоп A-7-2 разных мастей, он чекнул. У тебя KQ. Что делаешь?", "Ставлю треть банка", ["Сдаюсь", "Ставлю два банка"], "Без туза ему трудно продолжать, а дешёвой ставке хватает 25% фолдов. Если заплатил, дальше не упрямься."],
  ["bluff", "Против тебя двое коллеров, флоп 9-8-6, у тебя AK без пары. Оба чекнули. Что делаешь?", "Чек", ["Ставлю банк", "Ставлю половину банка"], "Против двоих кто-то почти всегда попал, особенно на связанном борде. Блеф здесь редко пройдёт."],
  ["bluff", "Против коллера у тебя флеш-дро с двумя старшими картами на флопе, он чекнул. Что разумно?", "Ставка: есть и ауты, и шанс на фолд", ["Олл-ин в пять банков", "Сразу сдаться"], "Это не чистый блеф: ты часто усилишься, и тогда он заплатит. Без аутов ставить против него не стоило бы."],
  ["fold", "Тихий игрок, который только коллировал, вдруг рейзит крупно на тёрне. У тебя топ-пара. Что делаешь?", "Обычно фолд", ["Олл-ин", "Колл до конца любой ценой"], "Пассивные игроки микролимитов редко рейзят блефом на тёрне и ривере. Обычно там две пары и лучше."],
  ["fold", "Ривер, тугой игрок ставит банк в тебя после двух чеков. У тебя средняя пара. Что делаешь?", "Фолд", ["Колл: вдруг блеф", "Рейз блефом"], "Чтобы колл окупился, нужно побеждать в трети случаев. Тугой игрок блефует здесь гораздо реже."],
  ["fold", "Маньяк ставит третью улицу подряд, у тебя топ-пара с хорошим кикером, борд сухой. Что делаешь?", "Колл", ["Фолд", "Рейз, чтобы выбить слабое"], "Он ставит слишком много мусора. Рейз выбьет этот мусор и оставит только сильные руки, а колл даёт ему блефовать."],
  ["fold", "Незнакомый игрок на NL2 делает 4-бет до флопа. У тебя TT. Что делаешь?", "Фолд", ["Олл-ин", "Колл, посмотрим флоп"], "На микролимитах 4-бет — почти всегда QQ+ и AK. Против таких рук TT в среднем сильно позади."],
  ["pre", "Перед тобой один игрок вошёл коллом 1bb (лимп). Ты на CO, у тебя AQ. Что делаешь?", "Рейз до 4–5bb", ["Тоже колл 1bb", "Фолд"], "Рейз оставляет тебя один на один со слабым игроком и в позиции. Размер: 3–4bb плюс 1bb за каждого вошедшего."],
  ["pre", "Лимпят трое, ты на BTN с 55. Что разумно?", "Колл 1bb: ловлю сет", ["Олл-ин", "Рейз до 3bb"], "Против троих маленькая пара редко выиграет без сета, зато сет они оплатят. Маленький рейз никого не выбьет."],
  ["pre", "Коллер сидит на BB, ты на BTN с AK. Какой рейз?", "Крупнее обычного: 3.5–4bb", ["Минимальный: 2bb", "Просто колл"], "Он всё равно заплатит, и часто с худшей рукой. Крупный рейз растит банк, где ты впереди."],
  ["pre", "За столом одни тугие игроки, все сбросили до тебя на BTN, у тебя J8 одной масти. Что делаешь?", "Рейз", ["Фолд", "Колл 1bb"], "Рука входит в чарт BTN, а тугие блайнды сбрасывают чаще, чем нужно. Против рейза в ответ спокойно сбрось."],
];
function qPeople() {
  const kind = SCH.kind.ppl === "ALL" ? pickWeak("ppl", Object.keys(PEOPLE_KINDS)) : SCH.kind.ppl;
  const pool = PEOPLE.filter((x) => x[0] === kind), fresh = pool.filter((x) => x !== SCH.lastPpl);
  const [, text, ans, wrong, why] = SCH.lastPpl = pick(fresh);
  return { type: "ppl:" + kind, group: "ppl", title: PEOPLE_KINDS[kind], text, html: "", ans, why, long: true,
    opts: [ans, ...wrong].sort(() => Math.random() - 0.5).map((x) => [x, x, "#1f6b47"]) };
}

// ===== План дня =====
const PLAN = [["pre", "Префлоп 6-max", 40, "six"], ["ord", "Порядок ходов", 10, "ord"], ["math", "Расчёты", 10, "math"], ["ppl", "Против слабых игроков", 10, "ppl"]];
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function today() {
  if (!SCH.d.day || SCH.d.day.date !== dayKey()) SCH.d.day = { date: dayKey() };
  for (const [g] of PLAN) SCH.d.day[g] = SCH.d.day[g] || 0;
  return SCH.d.day;
}

function schoolAnswer(k) {
  const q = SCH.q;
  if (!q || q.got || !q.opts.some((o) => o[0] === k)) return;
  q.got = k; q.ok = k === q.ans; q.free = SCH.chart && q.group === "pre";
  if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred(q.ok ? "success" : "error");
  if (!q.free) {
    SCH.d.last[q.type] = ((SCH.d.last[q.type] || "") + (q.ok ? "1" : "0")).slice(-20);
    today()[q.group]++;
  }
  if (q.key) {
    const m = SCH.d.mist[q.key];
    if (!q.ok) SCH.d.mist[q.key] = { n: (m ? m.n : 0) + 1, box: 0, due: Date.now() + 3 * MIN };
    else if (m && !q.free && m.due <= Date.now()) { if (++m.box >= INTERVALS.length) delete SCH.d.mist[q.key]; else m.due = Date.now() + INTERVALS[m.box]; }
  }
  saveSchool(); renderSchool();
}

// ===== Экран =====
function chartHTML(id, hand) {
  const st = strat6(id), base = hands6(id), set = new Set(base);
  let html = '<div class="grid">';
  for (const h of ALL_HANDS) html += `<div class="cell${set.has(h) ? "" : " dim"}${h === hand ? " hl" : ""}" data-cell="${h}" style="background:${set.has(h) ? ACTIONS[st[h]].color : DIM.bg}">${h}</div>`;
  return html + "</div>" + simpleLegend(SIX[id].acts.map(([a]) => [ACTIONS[a].color, `${ACTIONS[a].name} ${pc(share(base.filter((h) => st[h] === a), base))}`]));
}
const scoreHTML = (type) => { const s = acc(type); return s.n ? `<span class="${mastered(type) ? "good" : s.c / s.n >= 0.65 ? "mid" : "low"}">${mastered(type) ? "✅ " : ""}${s.c} из ${s.n}</span>` : "—"; };

function drillHTML() {
  if (!SCH.q) SCH.q = SCH.tab === "six" ? qPre() : SCH.tab === "ord" ? qOrder() : SCH.tab === "ppl" ? qPeople() : qMath();
  const q = SCH.q;
  // название уже видно в списке сверху, если выбран один спот
  const named = SCH.tab === "six" && SCH.spot === q.id && !q.review;
  return `${named ? "" : `<div class="spot-title">${q.review ? "🔁 Повторение ошибки · " : ""}${q.title}</div>`}${q.html}<div class="sch-q">${q.text}</div>
    <div class="actions sch-acts${q.long ? " long" : q.opts.length === 4 ? " four" : ""}">${q.opts.map(([k, l, c]) => `<button class="act${q.got ? (k === q.ans ? " right" : k === q.got ? " wrong" : " faded") : ""}" data-ans="${k}" style="--c:${c}" ${q.got ? "disabled" : ""}>${l}</button>`).join("")}</div>
    ${q.got ? `<div class="panel"><div class="verdict ${q.ok ? "ok" : "bad"}">${q.ok ? "✅ Верно" : "❌ Ошибка"}${q.free ? " · чарт был открыт, в счёт не идёт" : ""}</div><div class="sch-why">${q.why}</div></div>
      <button class="next sch-next" data-do="next">Дальше →</button>` : ""}
    <div class="sch-score">Последние ответы: ${scoreHTML(q.type)} · усвоено при 18 из 20</div>`;
}
const selHTML = (id, opts, val) => `<select id="${id}">${opts.map(([v, t]) => `<option value="${v}"${v === val ? " selected" : ""}>${t}</option>`).join("")}</select>`;

function sixHTML() {
  const id = SCH.edit ? SCH.spot : SCH.q ? SCH.q.id : null;
  const opts = [["OPENS", "Все открытия"], ["ALL", "Все ситуации"], ...Object.entries(SIX).map(([k, s]) => [k, s.title])].filter((o) => !SCH.edit || o[0] in SIX);
  const head = `<div class="row sch-tools">${selHTML("schSpot", opts, SCH.spot)}<button class="toggle${SCH.chart ? " on" : ""}" data-do="chart">📋 Чарт</button><button class="toggle${SCH.edit ? " on" : ""}" data-do="edit" aria-label="Свой чарт" title="Свой чарт">✏️</button></div>`;
  if (SCH.edit) return head + `<div class="panel"><div class="box-title">${SIX[id].title}: нажимай на руку, чтобы сменить действие. Правки сохраняются сразу.</div>${chartHTML(id)}
    ${SCH.d.over[id] ? '<button class="reset" data-do="unedit">Вернуть исходный чарт</button>' : ""}</div>`;
  const body = drillHTML(), q = SCH.q;
  return head + body + (SCH.chart || q.got ? `<div class="panel"><div class="box-title">${q.title}</div>${chartHTML(q.id, q.hand)}</div>` : "") +
    '<p class="hint">Чарты упрощённые и учебные: одно действие на руку. Это не выгрузка солвера, в других приложениях границы немного отличаются.</p>';
}

function todayHTML() {
  const d = today(), due = Object.values(SCH.d.mist).filter((m) => m.due <= Date.now()).length;
  const table = (t, rows) => `<h3>${t}</h3><table>${rows.map(([type, name]) => `<tr><td>${name}</td><td>${scoreHTML(type)}</td></tr>`).join("")}</table>`;
  return `<h3>План на сегодня</h3>` + PLAN.map(([g, name, n, tab]) => `<button class="plan" data-tab="${tab}"><span>${d[g] >= n ? "✅ " : ""}${name}</span><span>${d[g]} / ${n}</span>
      <i style="width:${Math.min(100, d[g] / n * 100)}%"></i></button>`).join("") +
    `<button class="plan" data-do="play"><span>🃏 После флопа, 10 минут</span><span>→</span></button>
     <button class="plan" data-tab="log"><span>${SCH.play && SCH.play.days.some((x) => x.d === dayKey()) ? "✅ " : ""}💵 Игра 6-max в покер-руме, 30 минут</span><span>→</span></button>
     <p class="hint">Реальная игра идёт в отдельном приложении покер-рума. Закрой тренажёр, пока играешь: подсказки во время игры запрещены правилами румов.</p>
     <p class="hint">Ошибок на повторение: ${due}. Они сами попадутся во вкладке «6-max».</p>` +
    table("Префлоп 6-max", Object.entries(SIX).map(([k, s]) => ["pre:" + k, s.title])) +
    table("Порядок ходов", Object.entries(ORDER_KINDS).map(([k, t]) => ["ord:" + k, t])) +
    table("Расчёты", Object.entries(MATH_KINDS).map(([k, t]) => ["math:" + k, t])) +
    table("Против слабых игроков", Object.entries(PEOPLE_KINDS).map(([k, t]) => ["ppl:" + k, t]));
}

// ===== Банкролл =====
// Играть лимит при 50 стеках (стек = 100 больших блайндов), спускаться при 30. Правило осторожное: доход с игры пока не нужен для жизни.
const LIMITS = [0.02, 0.05, 0.1, 0.25, 0.5, 1];
const nl = (bb) => "NL" + Math.round(bb * 100);
function bankAdvice(bank, last) {
  const fit = LIMITS.filter((l) => bank >= 50 * 100 * l).pop();
  if (!fit) return `Для ${nl(LIMITS[0])} нужно ${playCur()}${50 * 100 * LIMITS[0]}. С меньшей суммой играй ${nl(LIMITS[0])} и будь готов, что неудачная серия её съест.`;
  if (last && last > fit && bank < 30 * 100 * last) return `Спускайся на ${nl(fit)}: на ${nl(last)} осталось меньше 30 стеков.`;
  if (last && last > fit) return `На ${nl(last)} оставайся, пока есть 30 стеков (${playCur()}${num(3000 * last, 0)}). Новые лимиты выше не пробуй.`;
  const next = LIMITS[LIMITS.indexOf(fit) + 1];
  return `Твой лимит: ${nl(fit)}.` + (next ? ` На ${nl(next)} переходи при ${playCur()}${num(5000 * next, 0)} и плюсе хотя бы на 20 000 рук.` : "");
}
// Деньги считаются сами: введённая сумма плюс результат раздач, пришедших после ввода
const playCur = () => (SCH.play && SCH.play.sum[0] ? { USD: "$", EUR: "€", GBP: "£" }[SCH.play.sum[0].cur] || SCH.play.sum[0].cur + " " : "$");
const playMoney = () => (SCH.play && SCH.play.sum.length ? SCH.play.sum.filter((x) => x.cur === SCH.play.sum[0].cur).reduce((s, x) => s + x.money, 0) : 0);
function bankNow() { return SCH.d.bank === null ? null : SCH.d.bank + (SCH.play ? playMoney() - (SCH.d.bankBase || 0) : 0); }
function bankHTML() {
  const b = bankNow(), p = SCH.play, last = p && p.sum[0] && p.sum[0].bb, day = p ? p.days.filter((g) => g.d === dayKey()).reduce((s, g) => s + g.r, 0) : 0;
  return `<h3>Деньги на игру</h3><div class="form"><label>Сейчас, ${playCur()}<input id="gBank" inputmode="decimal" placeholder="100" value="${b === null ? "" : Math.round(b * 100) / 100}"></label><button class="replay" data-do="bank">Сохранить</button></div>` +
    (b === null ? '<p class="hint">Впиши сумму, которую готов потерять. Дальше она меняется сама по загруженным раздачам. Снова вписывай только после пополнения или вывода.</p>' : `<div class="rule-card bank">${bankAdvice(b, last)}</div>`) +
    (day <= -300 ? '<div class="rule-card bank">Сегодня минус три стека или больше. Останавливайся: дальше обычно играют хуже.</div>' : "");
}

// ===== Игра в покер-руме =====
// Раздачи приходят файлом с телефона или от программы на компьютере (pc/collector.txt), сводку считает наш сервер (coach-worker/src/play.js)
// Разброс результата в bb на 100 рук: приблизительное типичное значение для 6-max
const SD100 = 95;
const num = (x, d = 1) => (Math.round(x * 10 ** d) / 10 ** d).toLocaleString("ru-RU");
const signed = (x) => `<b class="${x >= 0 ? "good" : "low"}">${x > 0 ? "+" : ""}${num(x)} bb</b>`;
const PC_CMD = "irm https://qwezxcasdfqq.github.io/poker-trainer/pc/install.txt | iex";

async function loadPlay() {
  if (!tg || !tg.initData) { SCH.playErr = "Игра видна только внутри Telegram."; return; }
  try { SCH.play = await serverCall("play"); SCH.playErr = null; if (SCH.play.linked) SCH.code = null; takeMistakes(); }
  catch (e) { SCH.playErr = "Не удалось загрузить игру: " + e.message; }
  if (!$("#schoolScreen").hidden && (SCH.tab === "log" || SCH.tab === "today") && document.activeElement !== $("#gBank")) renderSchool();
}
// Префлоп-решения, которые расходятся с чартом: [спот, рука, действие, сколько раз]
function offChart() {
  return SCH.play ? SCH.play.dec.filter(([s, h, a]) => s in SIX && ALL_HANDS.includes(h) && hands6(s).includes(h) && strat6(s)[h] !== a) : [];
}
// Новые ошибки из игры сами попадают в повторение; те, что уже были учтены, второй раз не добавляются
function takeMistakes() {
  const n = {}, was = SCH.d.fromPlay || {};
  for (const [s, h, , c] of offChart()) n[`${s}|${h}`] = (n[`${s}|${h}`] || 0) + c;
  let add = 0;
  for (const [k, c] of Object.entries(n).sort((a, b) => b[1] - a[1])) {
    if (c <= (was[k] || 0)) continue;
    if (add >= 40) break; // остальные добавятся в следующий раз
    was[k] = c; add++;
    SCH.d.mist[k] = { n: (SCH.d.mist[k] ? SCH.d.mist[k].n : 0) + 1, box: 0, due: Date.now() };
  }
  if (add) { SCH.d.fromPlay = was; saveSchool(); }
}

// Файл раздач с телефона. Идёт тем же путём, что и с компьютера: приложение само получает ключ по одноразовому коду.
const pcLinked = () => SCH.play && SCH.play.linked && !SCH.d.fileKey && !SCH.code;
function hideNames(xml) { // чужие ники не покидают телефон, свой становится Hero
  const hero = (xml.match(/<nickname>([^<]*)<\/nickname>/) || [])[1], ids = new Map();
  return xml.replace(/(\s(?:name|player)=")([^"]+)(?=")/g, (_, k, n) => {
    if (n === hero) return k + "Hero";
    if (!ids.has(n)) ids.set(n, "P" + (ids.size + 1));
    return k + ids.get(n);
  }).replace(/\sreg_code="[^"]*"/g, "").replace(/<nickname>[^<]*<\/nickname>/g, "<nickname>Hero</nickname>");
}
async function pcCall(data) {
  const r = await fetch(COACH_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || "Сервер не отвечает"), { status: r.status });
  return d;
}
async function newFileKey() {
  SCH.d.fileKey = (await pcCall({ pc: "pair", code: (await serverCall("pcCode")).code })).token;
  saveSchool();
}
async function sendHands(xml) {
  if (!SCH.d.fileKey) await newFileKey();
  try { return (await pcCall({ pc: "hands", token: SCH.d.fileKey, xml })).saved; }
  catch (e) { if (e.status !== 403) throw e; await newFileKey(); return (await pcCall({ pc: "hands", token: SCH.d.fileKey, xml })).saved; }
}
const playCount = () => SCH.play.sum.reduce((s, x) => s + x.h, 0);
async function loadFiles(files) {
  if (SCH.sending) return;
  if (!SCH.play) return toast(SCH.playErr || "Подожди пару секунд и попробуй ещё раз");
  SCH.sending = true; SCH.fileMsg = "Загружаю…"; renderSchool();
  const was = playCount(), bad = []; let saved = 0;
  try {
    for (const f of files) {
      const text = await f.text(), at = text.search(/<game\s/);
      const games = at < 0 || !text.includes("<session") ? [] : hideNames(text).match(/<game\s[\s\S]*?<\/game>/g) || [];
      if (!games.length) { bad.push(f.name); continue; }
      const clean = hideNames(text), head = clean.slice(0, clean.search(/<game\s/));
      let ok = 0;
      for (let i = 0; i < games.length; i += 40) ok += await sendHands(head + games.slice(i, i + 40).join("\n"));
      saved += ok;
      if (!ok) bad.push(f.name);
    }
    await loadPlay();
    if (SCH.playErr) throw new Error(SCH.playErr);
    SCH.fileMsg = (saved ? `Прочитано раздач: ${num(saved, 0)}, из них новых: ${num(playCount() - was, 0)}. ` : "")
      + (bad.length ? `Не нашёл твоих раздач в кэше: ${bad.map(esc).join(", ")}.` : "");
  } catch (e) { SCH.fileMsg = "Не получилось: " + esc(e.message) + ". Попробуй ещё раз, повторы не задвоятся."; }
  SCH.sending = false; renderSchool();
}
function fileHTML() {
  return `<h3>Раздачи из RedStar</h3><label class="next file${SCH.sending ? " faded" : ""}">📥 Загрузить файл раздач<input id="gFile" type="file" multiple${SCH.sending ? " disabled" : ""}></label>
    <p class="hint">${SCH.fileMsg || "Выгрузи раздачи в RedStar в файл XML и выбери его здесь. Можно несколько сразу. Делай это после игры."}</p>`;
}
function pcHTML() {
  const p = SCH.play;
  if (pcLinked()) return `<p class="hint">🟢 Компьютер подключён${p.seen ? ", последняя связь " + new Date(p.seen).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : ""}. Раздачи приходят сами через несколько минут после закрытия рума.</p>
    <button class="reset" data-do="pcOff">${SCH.del === "pc" ? "Точно отключить?" : "Отключить компьютер"}</button>`;
  return `<details class="pc"${SCH.code ? " open" : ""}><summary>Играю с компьютера: подключить его</summary>` + (SCH.code ? `<ol class="steps"><li>На компьютере нажми <b>Win + R</b>, напиши <b>powershell</b> и нажми Enter.</li>
      <li>Вставь строку и нажми Enter:<code class="copy">${PC_CMD}</code><button class="replay" data-do="copyCmd">Скопировать строку</button></li>
      <li>Введи код: <b class="code">${SCH.code.slice(0, 4)}-${SCH.code.slice(4)}</b>. Он действует 15 минут.</li></ol>
      <button class="next" data-do="pcCheck">Готово, проверить</button>`
    : `<p class="hint">Один раз, 2 минуты. Потом RedStar сохраняет раздачи на компьютере, а небольшая программа отправляет их сюда, когда рум закрыт. Ничего записывать и выгружать не нужно.</p>
      <button class="next" data-do="pcCode">Получить код</button>`) + "</details>";
}
function logHTML() {
  const p = SCH.play;
  if (!p) return bankHTML() + `<p class="hint">${SCH.playErr || "Загружаю…"}</p>`;
  const six = p.sum.filter((x) => x.six), hands = six.reduce((s, x) => s + x.h, 0), r = six.reduce((s, x) => s + x.r, 0), hu = p.sum.filter((x) => !x.six).reduce((s, x) => s + x.h, 0);
  let html = (pcLinked() ? "" : fileHTML()) + bankHTML();
  if (hands) {
    const k = hands / 100, rate = r / k, err = 1.96 * SD100 / Math.sqrt(k), lo = rate - err, hi = rate + err;
    html += `<h3>6-max</h3><table><tr><td>Рук</td><td>${num(hands, 0)}</td></tr><tr><td>Результат</td><td>${signed(r)}</td></tr>
        <tr><td>Винрейт</td><td>${num(rate)} bb/100</td></tr><tr><td>С учётом везения</td><td>от ${num(lo)} до ${num(hi)}</td></tr></table>
      <p class="hint">${lo > 0 ? "Плюс уже трудно объяснить одним везением." : hi < 0 ? "Минус уже трудно объяснить невезением: спустись по лимиту и разбери ошибки." : "Рук пока мало: такой результат может быть и у плюсового, и у минусового игрока."} Оценка приблизительная.</p>`;
    const off = offChart(), bad = {}, all = {};
    for (const [s, , , c] of p.dec) if (s in SIX) all[s] = (all[s] || 0) + c;
    for (const x of off) (bad[x[0]] = bad[x[0]] || []).push(x);
    const total = Object.values(all).reduce((a, b) => a + b, 0), wrong = off.reduce((a, x) => a + x[3], 0);
    html += `<h3>Префлоп: где расходишься с чартом</h3>` + (!total ? '<p class="hint">Пока нет раздач, для которых есть чарт.</p>'
      : `<p class="hint">Не по чарту ${num(wrong, 0)} из ${num(total, 0)} решений. Эти руки уже добавлены в повторение на вкладке «6-max».</p>` +
        Object.entries(bad).map(([s, l]) => [s, l, l.reduce((a, x) => a + x[3], 0)]).sort((a, b) => b[2] - a[2]).slice(0, 6).map(([s, l, c]) =>
          `<div class="leak"><b>${SIX[s].title}</b> <span>${c} из ${all[s]}</span><small>${l.sort((a, b) => b[3] - a[3]).slice(0, 6).map(([, h, a]) => `${h}: ${(ACTIONS[a] || { name: a }).name.toLowerCase()}, нужно ${ACTIONS[strat6(s)[h]].name.toLowerCase()}`).join(" · ")}</small></div>`).join(""));
    html += `<h3>По позициям</h3><table>${POS6.map((n) => p.pos.find((x) => x.pos === n)).filter(Boolean).map((x) => `<tr><td>${x.pos}, ${num(x.h, 0)} рук</td><td>${signed(x.r)}</td></tr>`).join("")}</table>
      <p class="hint">На SB и BB в минусе все: там ставят вслепую. Меньше чем на 10 000 рук выводы по позициям делать рано.</p>`;
  }
  if (p.days.length) html += `<h3>По дням</h3>${p.days.slice(0, 14).map((g) => `<div class="game"><span>${g.d.split("-").reverse().join(".")}</span><span>${num(g.h, 0)} рук</span>${signed(g.r)}</div>`).join("")}`;
  if (hu) html += `<p class="hint">Раздачи один на один (${num(hu, 0)}) учтены только в деньгах и по дням.</p>`;
  return html + pcHTML();
}

function renderSchool() {
  // в упражнениях место дорого: назад ведёт стрелка Telegram, свой заголовок прячем
  $("#schoolScreen").classList.toggle("drill", !!(tg && tg.initData) && !["today", "log"].includes(SCH.tab));
  document.querySelectorAll("#schoolTabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === SCH.tab));
  const kinds = SCH.tab === "ord" ? ORDER_KINDS : SCH.tab === "ppl" ? PEOPLE_KINDS : MATH_KINDS;
  $("#schoolBody").innerHTML = SCH.tab === "today" ? todayHTML() : SCH.tab === "six" ? sixHTML() : SCH.tab === "log" ? logHTML()
    : `<div class="row">${selHTML("schKind", [["ALL", "Все темы, слабые чаще"], ...Object.entries(kinds)], SCH.kind[SCH.tab])}</div>` + drillHTML();
}
function schoolTab(tab) { SCH.tab = tab; SCH.q = null; SCH.edit = false; SCH.del = null; $("#schoolScreen").scrollTop = 0; renderSchool(); }
function openSchool() {
  loadPlay();
  renderSchool();
  $("#schoolScreen").hidden = false;
  document.querySelector(".app").hidden = true;
  if (tg && tg.MainButton) tg.MainButton.hide();
  if (tg && tg.BackButton) tg.BackButton.show();
}
function closeSchool() {
  $("#schoolScreen").hidden = true;
  document.querySelector(".app").hidden = false;
  if (tg && tg.BackButton) tg.BackButton.hide();
  render(); // вернёт кнопку «Следующая раздача» в Telegram, если раздача закончена
}

async function initSchool() {
  const d = await bigLoad("school");
  if (d) SCH.d = { ...SCH.d, ...d };
  $("#schoolBtn").onclick = openSchool;
  $("#closeSchool").onclick = closeSchool;
  $("#schoolTabs").onclick = (e) => { const b = e.target.closest("button"); if (b) schoolTab(b.dataset.tab); };
  $("#schoolBody").onchange = (e) => {
    if (e.target.id === "schSpot") SCH.spot = e.target.value;
    else if (e.target.id === "gFile") return loadFiles([...e.target.files]);
    else if (e.target.id === "schKind") SCH.kind[SCH.tab] = e.target.value;
    else return;
    SCH.q = null; renderSchool();
  };
  $("#schoolBody").onclick = (e) => {
    const cell = e.target.closest("[data-cell]");
    if (cell && SCH.edit) {
      const h = cell.dataset.cell, id = SCH.spot, acts = SIX[id].acts.map((a) => a[0]);
      if (!hands6(id).includes(h)) return;
      const next = acts[(acts.indexOf(strat6(id)[h]) + 1) % acts.length], o = SCH.d.over[id] || (SCH.d.over[id] = {});
      if (next === SIX[id].strat[h]) delete o[h]; else o[h] = next;
      if (!Object.keys(o).length) delete SCH.d.over[id];
      saveSchool(); return renderSchool();
    }
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.ans) return schoolAnswer(b.dataset.ans);
    if (b.dataset.tab) return schoolTab(b.dataset.tab);
    const act = b.dataset.do;
    if (act === "next") SCH.q = null;
    else if (act === "chart") { SCH.chart = !SCH.chart; SCH.edit = false; }
    else if (act === "edit") { SCH.edit = !SCH.edit; SCH.q = null; if (!(SCH.spot in SIX)) SCH.spot = "UTG"; }
    else if (act === "unedit") { delete SCH.d.over[SCH.spot]; saveSchool(); }
    else if (act === "copyCmd") { navigator.clipboard.writeText(PC_CMD).then(() => toast("Скопировано"), () => toast("Не вышло: выдели строку и скопируй")); return; }
    else if (act === "pcCheck") { loadPlay().then(() => toast(SCH.playErr || (pcLinked() ? "Компьютер подключён" : "Пока не вижу компьютер. Введи код в окне PowerShell"))); return; }
    else if (act === "pcCode") { serverCall("pcOff").then(() => serverCall("pcCode")).then((r) => { SCH.code = r.code; delete SCH.d.fileKey; saveSchool(); renderSchool(); }, (e) => toast(e.message)); return; }
    else if (act === "pcOff") {
      if (SCH.del !== "pc") SCH.del = "pc";
      else { SCH.del = null; serverCall("pcOff").then(loadPlay, (e) => toast(e.message)); return; }
    }
    else if (act === "bank") {
      const v = Number($("#gBank").value.trim().replace(",", "."));
      if (!(v >= 0) || $("#gBank").value.trim() === "") return toast("Сумма — число, например 100");
      SCH.d.bank = v; SCH.d.bankBase = playMoney(); saveSchool();
    }
    else if (act === "play") {
      // лучше всего BTN против BB из 6-max; если этих флопов ещё нет — обычная раздача один на один
      const k = ["6srp", "6-3bp"].filter(postAvailable);
      if (k.length) { state.mode = "quick"; L.quickFilter = "full:" + k[0]; Store.set("qfilter", L.quickFilter); } else state.mode = "play";
      state.weakMode = false; saveSettings(); closeSchool(); return deal();
    }
    else return;
    renderSchool();
  };
  document.addEventListener("keydown", (e) => {
    if ($("#schoolScreen").hidden || !SCH.q || !["six", "ord", "math", "ppl"].includes(SCH.tab) || SCH.edit) return;
    if (SCH.q.got && (e.key === " " || e.key === "Enter")) { e.preventDefault(); SCH.q = null; return renderSchool(); }
    const o = SCH.q.opts[parseInt(e.key, 10) - 1]; if (o) schoolAnswer(o[0]);
  });
}
