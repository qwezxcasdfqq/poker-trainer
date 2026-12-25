// Диапазоны, банк и стек для всех типов раздач -> solver_kinds.txt (kind, oop, ip, банк, стек через табуляцию; 1bb = 10).
// Чарты берутся из приложения: ranges.js (хедз-ап) и school.js (6-max). Запуск: node make_kinds.js
const fs = require("fs"), path = require("path");
const read = (f) => fs.readFileSync(path.join(__dirname, "poker-trainer", f), "utf8");
const app = read("app.js"), cut = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b));
const { RANGES, SIX, buildStrategy, ALL_HANDS } = new Function(
  read("ranges.js") + '\nconst RANKS = "AKQJT98765432";\n' + cut(app, "// ---------- Все 169 рук", "// ---------- Описание спотов") +
  cut(read("school.js"), "const SIX = {", "const OPENS") + "\nreturn { RANGES, SIX, buildStrategy, ALL_HANDS };")();
// Руки, которые играют act в споте; from — руки, которые туда доходят
const take = (def, act, from = ALL_HANDS) => { const st = buildStrategy(def); return from.filter((h) => st[h] === act); };
const H = RANGES[100], M = RANGES[40];
const sb = take(H.SB_OPEN, "raise"), b3 = take(H.BB_VS_RAISE, "3bet");
const btn = take(SIX.BTN, "raise"), sb40 = take(M.SB_OPEN, "raise");
const kinds = [
  ["srp", take(H.BB_VS_RAISE, "call"), sb, 50, 975],
  ["3bp", b3, take(H.SB_VS_3BET, "call", sb), 200, 900],
  ["4bp", take(H.BB_VS_4BET, "call", b3), take(H.SB_VS_3BET, "4bet", sb), 440, 780],
  ["40srp", take(M.BB_VS_RAISE, "call"), sb40, 44, 378],
  ["40-3bp", take(M.BB_VS_RAISE, "3bet"), take(M.SB_VS_3BET, "call", sb40), 160, 320],
  ["6srp", take(SIX.BB_BTN, "call"), btn, 55, 975],
  ["6-3bp", take(SIX.BB_BTN, "3bet"), take(SIX.BTN_3B, "call", btn), 225, 890],
];
fs.writeFileSync(path.join(__dirname, "solver_kinds.txt"), kinds.map(([k, o, i, p, s]) => [k, o.join(","), i.join(","), p, s].join("\t")).join("\n") + "\n");
const n = (l) => l.reduce((s, h) => s + (h.length === 2 ? 6 : h[2] === "s" ? 4 : 12), 0);
for (const [k, o, i, p, s] of kinds) console.log(k.padEnd(7), `BB ${n(o)} комбо, баттон ${n(i)} комбо, банк ${p / 10}bb, стек ${s / 10}bb`);
