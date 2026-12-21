// ============================================================
//  Проверенные факты о руке: комбинация, дро, сила против диапазона.
//  Считает код, а не ИИ, — тренер получает их готовыми и сам карты не «складывает».
// ============================================================
const RANK_WORD = { 2: "двойка", 3: "тройка", 4: "четвёрка", 5: "пятёрка", 6: "шестёрка", 7: "семёрка", 8: "восьмёрка", 9: "девятка", 10: "десятка", 11: "валет", 12: "дама", 13: "король", 14: "туз" };
const RANK_MANY = { 2: "двойки", 3: "тройки", 4: "четвёрки", 5: "пятёрки", 6: "шестёрки", 7: "семёрки", 8: "восьмёрки", 9: "девятки", 10: "десятки", 11: "валеты", 12: "дамы", 13: "короли", 14: "тузы" };
const RANK_OF = { 2: "двоек", 3: "троек", 4: "четвёрок", 5: "пятёрок", 6: "шестёрок", 7: "семёрок", 8: "восьмёрок", 9: "девяток", 10: "десяток", 11: "валетов", 12: "дам", 13: "королей", 14: "тузов" };
const SUIT_WORD = { s: "пик", h: "червей", d: "бубен", c: "треф" };
const rankNum = (r) => RANK_UP.indexOf(r) + 2;
const rankChar = (n) => (n === 10 ? "10" : RANK_UP[(n === 1 ? 14 : n) - 2]);
const cardWord = (c) => `${cardText(c)} (${RANK_WORD[rankNum(c[0])]} ${SUIT_WORD[c[1]]})`;

// Лучшие 5 карт из 5–7
function best5(cards) {
  let best = null, bv = null;
  const n = cards.length;
  for (let m = 0; m < 1 << n; m++) {
    const five = cards.filter((_, i) => (m >> i) & 1);
    if (five.length !== 5) continue;
    const v = evalHand(five);
    if (!bv || cmpHand(v, bv) > 0) { bv = v; best = five; }
  }
  const cnt = {};
  for (const [r] of best) cnt[r] = (cnt[r] || 0) + 1;
  const low = bv[0] === 4 || bv[0] === 8 ? bv[1] === 5 : false; // стрит от туза до пятёрки: туз — младшая карта
  const val = (c) => (low && c[0] === "A" ? 1 : rankNum(c[0]));
  best = best.slice().sort((a, b) => cnt[b[0]] - cnt[a[0]] || val(b) - val(a));
  return { v: bv, cards: best };
}

function handTitle(v) {
  switch (v[0]) {
    case 8: return v[1] === 14 ? "Роял-флеш" : `Стрит-флеш до карты «${RANK_WORD[v[1]]}»`;
    case 7: return `Каре ${RANK_OF[v[1]]}`;
    case 6: return `Фулл-хаус: ${RANK_MANY[v[1]]} (три) и ${RANK_MANY[v[2]]} (две)`;
    case 5: return `Флеш, старшая карта — ${RANK_WORD[v[1]]}`;
    case 4: return `Стрит до карты «${RANK_WORD[v[1]]}»`;
    case 3: return `Тройка: ${RANK_MANY[v[1]]}`;
    case 2: return `Две пары: ${RANK_MANY[v[1]]} и ${RANK_MANY[v[2]]}`;
    case 1: return `Пара: ${RANK_MANY[v[1]]}`;
    default: return `Нет пары, старшая карта — ${RANK_WORD[v[1]]}`;
  }
}

// Ранги, которые достроят стрит
function straightNeeds(cards) {
  const has = (nums) => { const s = new Set(nums); if (s.has(14)) s.add(1); for (let lo = 1; lo <= 10; lo++) { let k = 0; while (k < 5 && s.has(lo + k)) k++; if (k === 5) return true; } return false; };
  const have = cards.map(([r]) => rankNum(r));
  if (has(have)) return [];
  const out = [];
  for (let r = 2; r <= 14; r++) if (!have.includes(r) && has([...have, r])) out.push(r);
  return out;
}

// Готовая комбинация и дро одной руки. Возвращает { title, cards, draws: [...], note }
function handFacts(hole, board) {
  const all = [...hole, ...board], b = best5(all), c = b.v[0];
  const isHole = (x) => hole.some((h) => sameCard(h, x));
  const used = b.cards.filter(isHole).length;
  const bv = evalHand(board);
  let note = "";
  const sameMain = bv[0] === c && bv[1] === b.v[1] && (c !== 2 || bv[2] === b.v[2]);
  if (c > 0 && sameMain && (c <= 3 || used === 0)) {
    note = "эта комбинация лежит на борде, она есть и у соперника; отличаются только остальные карты";
  } else if (c === 0) note = `борд не дал пары, старшая из своих карт — ${RANK_WORD[Math.max(...hole.map(([r]) => rankNum(r)))]}`;
  else if (c === 1) {
    const top = Math.max(...board.map(([r]) => rankNum(r))), p = b.v[1];
    const boardRanks = [...new Set(board.map(([r]) => rankNum(r)))].sort((x, y) => y - x);
    if (hole[0][0] === hole[1][0]) note = p > top ? "карманная пара старше всех карт борда (оверпара)" : p < boardRanks[boardRanks.length - 1] ? "карманная пара младше всех карт борда" : "карманная пара, на борде есть карты старше";
    else note = p === top ? "пара со старшей картой борда (топ-пара)" : p === boardRanks[boardRanks.length - 1] ? "пара с самой младшей картой борда" : "пара со средней картой борда";
  } else if (c === 2 && bv[0] === 1 && b.v.slice(1, 3).includes(bv[1])) note = "одна из двух пар лежит на борде, она есть и у соперника";
  else if (c === 3) note = hole[0][0] === hole[1][0] ? "карманная пара плюс карта борда (сет)" : "две карты борда плюс одна своя (трипс)";
  const draws = [];
  if (board.length < 5) {
    if (c < 5) for (const s of "shdc") {
      const n = all.filter((x) => x[1] === s).length;
      if (n === 4 && hole.some((x) => x[1] === s)) draws.push(`флеш-дро: 4 карты одной масти (${SUIT_WORD[s]}), до флеша не хватает одной, подходят ${13 - n} карт`);
    }
    if (c < 4) {
      const onBoard = straightNeeds(board), need = straightNeeds(all).filter((r) => !onBoard.includes(r));
      if (need.length) draws.push(`${need.length > 1 ? "сильное стрит-дро" : "стрит-дро с одной картой внутрь (гатшот)"}: стрит соберётся, если придёт ${need.map(rankChar).join(" или ")}`);
    }
  }
  return { title: handTitle(b.v), cards: b.cards, draws, note, v: b.v };
}
function handLine(hole, board) {
  const f = handFacts(hole, board);
  return `${f.title} [пять карт: ${f.cards.map(cardText).join(" ")}]${f.note ? ` — ${f.note}` : ""}. ` +
    (f.v[0] >= 4 && f.draws.length === 0 ? "" : board.length >= 5 ? "Борд полный, доборов больше нет." : f.draws.length ? `Дро: ${f.draws.join("; ")}.` : "Дро нет.");
}

// Что возможно на борде
function boardFacts(board) {
  const out = [], suits = {};
  for (const [, s] of board) suits[s] = (suits[s] || 0) + 1;
  const [ms, mn] = Object.entries(suits).sort((a, b) => b[1] - a[1])[0];
  out.push(mn >= 3 ? `готовый флеш возможен (${mn} карты масти: ${SUIT_WORD[ms]})` : "готовый флеш ни у кого невозможен");
  const br = new Set(board.map(([r]) => rankNum(r))); if (br.has(14)) br.add(1);
  const need = new Set(); let onBoard = false;
  for (let lo = 1; lo <= 10; lo++) {
    const miss = [0, 1, 2, 3, 4].map((k) => lo + k).filter((r) => !br.has(r));
    if (!miss.length) onBoard = true;
    else if (miss.length <= 2) need.add(miss.reverse().map(rankChar).join("-"));
  }
  out.push(onBoard ? "стрит лежит на борде" : need.size ? `готовый стрит возможен у рук с картами: ${[...need].join(", ")}` : "готовый стрит ни у кого невозможен");
  out.push(new Set(board.map((c) => c[0])).size < board.length ? "на борде есть одинаковые карты, поэтому возможен фулл-хаус" : "одинаковых карт на борде нет, фулл-хаус невозможен");
  return out.join("; ");
}

// Доля банка, которую рука героя выигрывает против нынешнего диапазона соперника (случайные доезды)
function equityVs(cur, d, n = 700) {
  const P = cur.post, list = [];
  let sum = 0;
  d.b.forEach((x, k) => { if (x >= 0 && d.w[k] > 0) { sum += d.w[k]; list.push([sum, strCards(d.hands[k])]); } });
  if (!list.length) return null;
  const val = (vill, full) => { const r = cmpHand(evalHand([...cur.cards, ...full]), evalHand([...vill, ...full])); return r > 0 ? 1 : r < 0 ? 0 : 0.5; };
  if (P.board.length >= 5) { let e = 0, p = 0; for (const [s, v] of list) { e += (s - p) * val(v, P.board); p = s; } return e / sum; }
  let e = 0;
  for (let i = 0; i < n; i++) {
    const r = Math.random() * sum;
    let lo = 0, hi = list.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (list[m][0] < r) lo = m + 1; else hi = m; }
    const v = list[lo][1], used = new Set([...cur.cards, ...v, ...P.board].map(cardId)), full = P.board.slice();
    while (full.length < 5) { const id = Math.floor(Math.random() * 52); if (!used.has(id)) { used.add(id); full.push(idCard(id)); } }
    e += val(v, full);
  }
  return e / n;
}

// Снимок фактов в момент решения (зовётся до хода героя)
function decisionFacts(cur) {
  const P = cur.post, node = P.node, out = [];
  try {
    const d = bucketsData(cur);
    const me = P.bets[cur.heroPos], opp = P.bets[other(cur.heroPos)];
    out.push(`Рука героя: ${handLine(cur.cards, P.board)}`);
    out.push(`Борд: ${boardFacts(P.board)}.`);
    const eq = equityVs(cur, d);
    if (eq !== null) out.push(`Если дойти до вскрытия, рука героя забирает примерно ${Math.round(eq * 100)}% банка против рук, которые сейчас могут быть у соперника.`);
    if (opp > me && node.a.includes("c")) {
      const call = opp - me, pot = P.potStreet + opp + me;
      out.push(`Соперник поставил: доплатить ${bbOf(call)}bb, чтобы выиграть ${bbOf(pot)}bb. Колл окупается, если выигрывать хотя бы ${Math.round(call / (pot + call) * 100)}% раз.`);
    }
    if (d.all) out.push(`Руки соперника сейчас: сильные ${bkPct(d.size[0] / d.all)}, средние ${bkPct(d.size[1] / d.all)}, слабые ${bkPct(d.size[2] / d.all)} (сильные — топ-пара и лучше или сильное дро; средние — пары послабее, старшие карты; слабые — мимо борда).`);
  } catch (e) { console.warn("facts", e); }
  return out;
}
