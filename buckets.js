// ============================================================
//  «3 корзины»: диапазон соперника делится на сильные / средние / слабые руки,
//  и по солверу видно, что каждая корзина делает против твоей ставки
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
function bucketOf(hole, board) {
  const all = [...hole, ...board];
  const c = evalHand(all)[0], bc = evalHand(board)[0];
  const br = board.map(([r]) => RANK_UP.indexOf(r) + 2).sort((a, b) => b - a);
  const hr = hole.map(([r]) => RANK_UP.indexOf(r) + 2).sort((a, b) => b - a);
  const river = board.length >= 5;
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
  const nd = (await ask({ cmd: "node", hist: [...P.hist, ai] })).node;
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

function respHTML(d, resp, P) {
  // Группы ответов: фолд, колл (или чек), рейз/олл-ин
  const grp = (a) => (a === "f" ? 0 : a === "c" || a === "x" ? 1 : 2);
  const names = ["фолд", "колл", "рейз"];
  const t = [0, 1, 2].map(() => [0, 0, 0]), tot = [0, 0, 0];
  d.b.forEach((x, k) => {
    if (x < 0) return;
    resp.a.forEach((a, i) => { const v = d.w[k] * resp.s[i][k] / resp.scale; t[x][grp(a)] += v; tot[grp(a)] += v; });
  });
  const rows = BK.map((bk, x) => {
    const s = d.size[x]; if (s < 1e-9) return "";
    return `<div class="bk-resp"><span class="bk-dot" style="background:${bk.color}"></span>${bk.name}: ` +
      [0, 1, 2].map((g) => `${names[g]} <b>${bkPct(t[x][g] / s)}</b>`).join(" · ") + "</div>";
  }).join("");
  return `<div class="bk-resp bk-total">Всего сбросит <b>${bkPct(tot[0] / d.all)}</b> диапазона, заплатит ${bkPct(tot[1] / d.all)}, зарейзит ${bkPct(tot[2] / d.all)}</div>` + rows;
}

function renderBuckets() {
  const box = $("#bkPanel"), cur = state.cur;
  if (!state.showBk || !cur) { box.hidden = true; return; }
  box.hidden = false;
  const P = cur.post;
  let html = '<div class="box-title">3 корзины: диапазон соперника</div>';
  if (P && (cur.phase === "busy" || (P.street !== "flop" && !P.thands))) {
    box.innerHTML = html + '<div class="step-title">Солвер считает улицу…</div>';
    return;
  }
  if (!P || !P.node || !P.board || P.board.length < 3) {
    box.innerHTML = html + '<div class="step-title">Корзины появятся после флопа</div>';
    return;
  }
  const d = bucketsData(cur);
  if (!d.all) { box.innerHTML = html; return; }
  const bar = '<div class="bk-bar">' + BK.map((bk, x) =>
    `<i style="background:${bk.color};width:${(d.size[x] / d.all * 100).toFixed(1)}%"></i>`).join("") + "</div>";
  const rows = BK.map((bk, x) => {
    const top = Object.entries(d.cls[x]).sort((a, b) => b[1] - a[1]).slice(0, 7).map((e) => e[0]).join(", ");
    return `<div class="bk-row"><span class="bk-dot" style="background:${bk.color}"></span><b>${bk.name} ${bkPct(d.size[x] / d.all)}</b>` +
      `<div class="bk-note">${bk.note}${top ? `<br>например: ${top}` : ""}</div></div>`;
  }).join("");
  const myB = bucketOf(cur.cards, P.board);
  html += `<div class="step-title">${STREET_NAME[P.street]}: ${other(cur.heroPos)}, ${Math.round(d.all)} комбо</div>${bar}${rows}` +
    `<div class="bk-note">Твоя рука ${cur.hand} сама была бы в корзине «${BK[myB].name}»</div>`;

  // Что ответит соперник на каждую твою ставку/рейз — только в твой ход
  const node = P.node;
  const aggr = cur.phase === "hero" && cur.answered === null && posOfP(node.p) === cur.heroPos
    ? node.a.map((a, i) => [a, i]).filter(([a]) => "bra".includes(a[0])) : [];
  if (aggr.length) {
    html += '<div class="bk-sub">Если поставишь — как ответит каждая корзина (по солверу):</div>';
    const key = (P.street === "flop" ? P.path.join("-") : P.hist.join("-")) + "|" + P.street;
    if (!P.bk || P.bk.key !== key) {
      P.bk = { key, res: null };
      const mark = P.bk;
      Promise.all(aggr.map(([, i]) => bkResponse(P, node, i).catch(() => null))).then((res) => {
        mark.res = res;
        if (state.cur === cur && P.bk === mark) renderBuckets();
      });
    }
    if (!P.bk.res) html += '<div class="bk-note">Считаю…</div>';
    else aggr.forEach(([a], j) => {
      const r = P.bk.res[j];
      html += `<div class="bk-act">${postLabel(a, P)}</div>` + (r ? respHTML(d, r, P) : '<div class="bk-note">нет данных</div>');
    });
  } else if (cur.phase === "hero" && cur.answered === null) {
    html += '<div class="bk-note">Сейчас ты отвечаешь на ставку — смотри, какие корзины он мог так разыграть.</div>';
  }
  box.innerHTML = html;
}
