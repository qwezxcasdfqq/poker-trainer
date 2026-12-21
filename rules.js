// ============================================================
//  Правила по твоим частым ошибкам: показываются после ошибки и тренируются отдельно.
//  Префлоп-подсказки собираются прямо из таблиц бота; проценты на флопе посчитаны по библиотеке солвера.
// ============================================================
const isPair = (h) => h.length === 2, isSuited = (h) => h[2] === "s";
const lowRank = (h) => rankNum(h[1]), highRank = (h) => rankNum(h[0]);
// Своя сильная рука: две пары обеими картами, тройка и лучше (не то, что просто лежит на борде)
function strongOwn(hole, board) {
  const c = evalHand([...hole, ...board])[0], b = evalHand(board)[0];
  return (c >= 3 && c > b) || (c === 2 && b === 0);
}

const RULES = {
  bb3bet: { title: "BB против рейза: 3-бет или колл", spot: "BB_VS_RAISE",
    text: "Одномастный туз: 3-бет с A2–A5 и с A9 и старше, с A6–A8 колл. Разномастный туз: 3-бет с AT и старше. Одномастный король: 3-бет с K4–K6 и с KT и старше. Разномастный король: 3-бет только с KQ.",
    pool: (h) => h[0] === "A" || h[0] === "K" },
  bb4bet: { title: "BB против 4-бета", spot: "BB_VS_4BET",
    text: "Олл-ин: AA, KK, QQ и AK одной масти. Колл: AK разных мастей, AQ одной масти, JJ. Всё остальное — фолд, даже KQ одной масти.",
    pool: () => true },
  sbopen: { title: "Баттон: какие слабые руки сбросить", spot: "SB_OPEN",
    text: "Одномастные руки — всегда рейз. Из разномастных фолд: с двойкой — J2 и ниже, с тройкой — J3 и ниже (кроме 53), с четвёркой — T4, 94 и 84.",
    pool: (h) => !isPair(h) && lowRank(h) <= 4 && highRank(h) <= 12 && (!isSuited(h) || highRank(h) <= 9) },
  sb3bet: { title: "Баттон против 3-бета", spot: "SB_VS_3BET",
    text: "Любую пару не сбрасывай. 4-бет только с AA, KK, QQ, AK и одномастными A5 и A4. С AQ — колл.",
    pool: (h) => isPair(h) || h[0] === "A" || (isSuited(h) && lowRank(h) <= 6 && highRank(h) <= 8) },
  bbflop: { title: "BB ходит первым на флопе: чек или ставка", flop: true,
    text: "Обычный банк — почти всегда чек, даже с топ-парой (солвер ставит в 7% случаев). Банк после твоего 3-бета — наоборот, почти всегда ставка (87%)." },
  sbstrong: { title: "Баттон после чека: сильные руки", flop: true,
    text: "Соперник чекнул, а у тебя две пары или лучше — ставь (солвер ставит в 96–100% случаев). Не прячь сильную руку чеком." },
};
const RULE_IDS = Object.keys(RULES);
const RULE_GOAL = 18, RULE_WIN = 20; // правило усвоено: 18 верных из последних 20
L.rules = {};
const ruleStat = (id) => { const h = L.rules[id] || ""; const c = [...h].filter((x) => x === "1").length; return { n: h.length, c, done: h.length >= RULE_WIN && c >= RULE_GOAL }; };
async function rulesInit() { const v = await bigLoad("rulest"); if (v) L.rules = v; }

// «Соседи» руки в таблице бота: какие кикеры куда идут. Всегда совпадает с таблицей.
function familyLine(sp, hand) {
  const fam = sp.heroRange.filter((h) => isPair(hand) ? isPair(h) : h.length === 3 && h[0] === hand[0] && h[2] === hand[2]);
  const by = {};
  for (const h of fam.sort((a, b) => lowRank(b) - lowRank(a))) (by[sp.strat[h]] = by[sp.strat[h]] || []).push(h.slice(0, 2).replace(/T/g, "10"));
  const name = isPair(hand) ? "Пары" : `${hand[0].replace("T", "10")}x ${isSuited(hand) ? "одной масти" : "разных мастей"}`;
  return `${name}: ` + Object.entries(by).map(([a, l]) => `${ACTIONS[a].name.toLowerCase()} — ${l.join(", ")}`).join("; ") + ".";
}

// Правило к только что сыгранному решению (или null, если простого правила нет)
function ruleFor(cur, ok) {
  const d = cur.decisions[cur.decisions.length - 1];
  if (!d.post) {
    const id = cur.stack === 100 ? RULE_IDS.find((k) => RULES[k].spot === d.spot.id) : null;
    return { id, title: id ? RULES[id].title : d.spot.title, text: id ? RULES[id].text : "", more: familyLine(d.spot, cur.hand) };
  }
  const P = cur.post, node = P.node, isBet = (a) => "bra".includes(a[0]);
  const f = node.a.map((_, i) => node.s[i][node.heroIdx] / node.scale), betF = f.reduce((s, x, i) => s + (isBet(node.a[i]) ? x : 0), 0);
  const best = node.a[f.indexOf(Math.max(...f))], pct = Math.round(betF * 100), strong = strongOwn(cur.cards, P.board);
  if (P.street === "flop" && cur.heroPos === "BB" && !P.path.length) {
    const r = RULES.bbflop, usual = P.kind === "3bp" ? isBet(best) : !isBet(best);
    return { id: "bbflop", title: r.title, text: r.text, more: usual ? "" : `Эта раздача — исключение: здесь солвер ставит в ${pct}% случаев.` };
  }
  if (P.street === "flop" && cur.heroPos === "SB" && P.path.join("-") === "x" && P.kind === "srp" && (strong || cur.ruleId === "sbstrong")) {
    const r = RULES.sbstrong;
    return { id: "sbstrong", title: r.title, text: r.text, more: strong ? (isBet(best) ? "" : "Эта раздача — исключение, здесь солвер чаще чекает.") : `У тебя здесь не сильная рука, правило её не касается: солвер ставит в ${pct}% случаев.` };
  }
  if (P.street === "flop" || ok) return null;
  // Тёрн и ривер: правила предварительные, проверены только на твоих раздачах
  const c = evalHand([...cur.cards, ...P.board])[0], bc = evalHand(P.board)[0], early = "Предварительное правило: оно выведено из твоих раздач и ещё не сверено со всеми бордами.";
  const size = (a) => +a.slice(1);
  if (strong && isBet(d.chosen) && d.chosen[0] === "b" && best[0] === "b" && size(best) > size(d.chosen)) return { title: "Сильная рука на тёрне и ривере", text: "С двумя парами и лучше ставь крупно, около 75% банка.", more: early };
  if (isBet(d.chosen) && best === "x" && c === 1 && bc === 0 && bucketOf(cur.cards, P.board) === 1) return { title: "Средняя пара на тёрне и ривере", text: "Со средней парой чаще чекай: руки хуже сбросят, а заплатят в основном руки лучше.", more: early };
  if (P.street === "river" && d.chosen === "c" && best === "f" && c === bc) return { title: "Колл на ривере без пары", text: "Если борд не дал тебе пары, на ставку на ривере чаще всего фолд.", more: early };
  return null;
}
function ruleRecord(cur, ok) {
  cur.decisions[cur.decisions.length - 1].rule = ruleFor(cur, ok);
  if (!cur.ruleId || cur.ruleDone) return;
  const id = cur.ruleId, r = RULES[id];
  if (r.spot && (cur.post || cur.spot.id !== r.spot)) return; // решения по дороге к нужному месту не считаем
  cur.ruleDone = true;
  if (state.showMe) return; // с открытой подсказкой ответ не засчитываем
  const was = ruleStat(id).done;
  L.rules[id] = ((L.rules[id] || "") + (ok ? "1" : "0")).slice(-RULE_WIN);
  bigSave("rulest", L.rules);
  cur.ruleUp = !was && ruleStat(id).done;
}
// Карточка правила после раздачи: всегда при ошибке, а в тренировке правил — после каждого ответа
function ruleCardHTML(cur) {
  const d = cur.decisions.find((x) => !x.ok) || (cur.ruleId ? cur.decisions[cur.decisions.length - 1] : null);
  if (!d || !d.rule) return "";
  const r = d.rule;
  return `<div class="rule-card"><div class="rule-title">📌 ${r.title}</div>${r.text ? `<div>${r.text}</div>` : ""}${r.more ? `<div class="rule-more">${r.more}</div>` : ""}</div>`;
}

// ===== Тренировка по правилам =====
const isRuleFilter = (f) => f === "rules" || f.startsWith("rule:");
async function ruleDeal() {
  let id = L.quickFilter.slice(5);
  if (L.quickFilter === "rules" || !RULES[id]) id = weightedPick(RULE_IDS, (k) => (ruleStat(k).done ? 1 : 3)); // неусвоенные — чаще
  const r = RULES[id], mode = state.mode, filter = L.quickFilter;
  if (r.spot) {
    const spot = SPOTS[100][r.spot], missed = new Set(L.mist.filter((m) => m.sit.type === "pre" && m.sit.stack === 100 && m.sit.spotId === r.spot).map((m) => m.sit.hand));
    const hands = spot.heroRange.filter((h) => r.pool(h) || missed.has(h));
    const hand = weightedPick(hands, (h) => combos(h) * (missed.has(h) ? 4 : 1)); // руки, где уже ошибался, — чаще
    return dealToSpot(spot, hand, makeCards(hand), { ruleId: id });
  }
  let sit;
  if (id === "bbflop") sit = await randomFlopSituation(Math.random() < 0.5 ? "srp" : "3bp", () => true, "BB");
  else {
    // Половина рук сильные, половина — где солвер явно чекает, чтобы ответ нельзя было угадать не глядя
    const strong = Math.random() < 0.5;
    sit = await randomFlopSituation("srp", () => true, "SB", (lib, k, hole, board) => {
      const n = lib.nodes["x"], bet = n.a.reduce((s, a, i) => s + ("bra".includes(a[0]) ? n.s[i][k] / 100 : 0), 0);
      return strong ? strongOwn(hole, board) : !strongOwn(hole, board) && bet <= 0.15;
    });
    if (sit) sit.flopPath = ["x"];
  }
  if (state.mode !== mode || L.quickFilter !== filter) return; // пока грузился флоп, режим сменили
  if (!sit) return toast("Флопы ещё не загрузились");
  startSituation(sit, { single: true, ruleId: id });
}
function ruleOptionsHTML() {
  return `<optgroup label="Мои правила"><option value="rules">📌 Все правила вперемешку</option>` +
    RULE_IDS.map((id) => `<option value="rule:${id}">${ruleStat(id).done ? "✅" : "📌"} ${RULES[id].title}</option>`).join("") + "</optgroup>";
}
function ruleBarHTML(cur) {
  const id = cur && cur.ruleId;
  if (!id) return "";
  const s = ruleStat(id);
  return `<div class="lb-title">📌 ${RULES[id].title}</div><div class="lb-text">${s.done ? "✅ Правило усвоено · " : ""}${s.n ? `верно ${s.c} из последних ${s.n}` : "пока нет ответов"} · цель: ${RULE_GOAL} из ${RULE_WIN}${state.showMe ? " · с открытой подсказкой ответ не считается" : ""}</div>` +
    (cur.ruleUp ? `<div class="lb-text up">🎉 Правило усвоено!</div>` : "");
}
function rulesListHTML() {
  return `<h3>Мои правила</h3><button class="train big" data-tag="rules">📌 Тренировать все вперемешку</button>` + RULE_IDS.map((id) => {
    const s = ruleStat(id);
    return `<div class="rule-card"><div class="rule-title">${s.done ? "✅" : "📌"} ${RULES[id].title}</div><div>${RULES[id].text}</div>
      <div class="rule-foot"><span>${s.n ? `верно ${s.c} из последних ${s.n}` : "ещё не тренировал"}</span><button class="train" data-tag="rule:${id}">Тренировать</button></div></div>`;
  }).join("");
}
