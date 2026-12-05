// Превращает чарты из poker-trainer/ranges.js в диапазоны для солвера.
// Запуск: node make_ranges.js  -> пишет solver_ranges.txt (4 строки: SRP_OOP, SRP_IP, 3BP_OOP, 3BP_IP)
const fs = require("fs");
const path = require("path");
const src = fs.readFileSync(path.join(__dirname, "poker-trainer/ranges.js"), "utf8");
const RANGES = new Function(src + "; return RANGES;")();

const R = "23456789TJQKA";
const r = (c) => R.indexOf(c);
const name = (a, b, s) => (a === b ? R[a] + R[a] : R[Math.max(a, b)] + R[Math.min(a, b)] + s);

function expandToken(t) {
  t = t.trim();
  const out = [];
  if (!t) return out;
  if (t.includes("-")) {
    const [x, y] = t.split("-").map((s) => s.trim());
    if (x[0] === x[1]) { // пары 22-55
      const lo = Math.min(r(x[0]), r(y[0])), hi = Math.max(r(x[0]), r(y[0]));
      for (let i = lo; i <= hi; i++) out.push(name(i, i));
    } else { // A5s-A2s
      const hiC = r(x[0]), s = x[2] || "";
      const lo = Math.min(r(x[1]), r(y[1])), hi = Math.max(r(x[1]), r(y[1]));
      for (let i = lo; i <= hi; i++) out.push(...suits(hiC, i, s));
    }
    return out;
  }
  const plus = t.endsWith("+");
  if (plus) t = t.slice(0, -1);
  const a = r(t[0]), b = r(t[1]), s = t[2] || "";
  if (a === b) {
    for (let i = a; i <= (plus ? 12 : a); i++) out.push(name(i, i));
  } else {
    for (let i = b; i <= (plus ? a - 1 : b); i++) out.push(...suits(a, i, s));
  }
  return out;
}
function suits(a, b, s) {
  return s ? [name(a, b, s)] : [name(a, b, "s"), name(a, b, "o")];
}
const expand = (str) => new Set(str.split(",").flatMap(expandToken));

// Рука получает первое действие, в чей диапазон попала
function actionSet(spot, action) {
  const taken = new Set();
  for (const [act, str] of spot.order) {
    const set = new Set([...expand(str)].filter((h) => !taken.has(h)));
    if (act === action) return set;
    set.forEach((h) => taken.add(h));
  }
  throw new Error("нет действия " + action);
}
const inter = (a, b) => new Set([...a].filter((h) => b.has(h)));

const S = RANGES[100];
const srpIP = actionSet(S.SB_OPEN, "raise");
const srpOOP = actionSet(S.BB_VS_RAISE, "call");
const bpOOP = actionSet(S.BB_VS_RAISE, "3bet");
const bpIP = inter(actionSet(S.SB_VS_3BET, "call"), srpIP);

const lines = [srpOOP, srpIP, bpOOP, bpIP].map((s) => [...s].join(","));
fs.writeFileSync(path.join(__dirname, "solver_ranges.txt"), lines.join("\n") + "\n");
const combos = (s) => [...s].reduce((n, h) => n + (h.length === 2 ? 6 : h[2] === "s" ? 4 : 12), 0);
console.log("SRP  OOP(BB колл):", srpOOP.size, "рук,", combos(srpOOP), "комбо");
console.log("SRP  IP (SB рейз):", srpIP.size, "рук,", combos(srpIP), "комбо");
console.log("3BP  OOP(BB 3бет):", bpOOP.size, "рук,", combos(bpOOP), "комбо");
console.log("3BP  IP (SB колл):", bpIP.size, "рук,", combos(bpIP), "комбо");
