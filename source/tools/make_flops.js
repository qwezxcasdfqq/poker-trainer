// Выбирает N характерных флопов (по умолчанию 100) из всех 1755 различных по мастям.
// Запуск: node make_flops.js [N]  -> flops.txt (один флоп в строке, напр. "Kh7d2c")
const fs = require("fs");
const path = require("path");
const N = +process.argv[2] || 100;
const R = "23456789TJQKA", S = "cdhs";

// Все флопы -> классы по перестановке мастей
const classes = new Map();
const perms = [];
(function gen(a, rest) {
  if (!rest.length) return perms.push(a);
  rest.forEach((x, i) => gen([...a, x], rest.filter((_, j) => j !== i)));
})([], [0, 1, 2, 3]);
const key = (cs) => cs.slice().sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((c) => R[c[0]] + S[c[1]]).join("");
for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) {
  const cards = [a, b, c].map((x) => [x >> 2, x & 3]);
  let best = null;
  for (const p of perms) {
    const k = key(cards.map(([r, s]) => [r, p[s]]));
    if (best === null || k < best) best = k;
  }
  classes.set(best, (classes.get(best) || 0) + 1);
}

// Описание текстуры
function info(k) {
  const ranks = [0, 2, 4].map((i) => R.indexOf(k[i]));
  const suits = new Set([1, 3, 5].map((i) => k[i])).size;
  const paired = new Set(ranks).size < 3;
  return { ranks, suits, paired };
}
// Сортируем: старшая карта, тип мастей, спаренность, затем средняя и младшая — и берём равномерно по весу
const list = [...classes.entries()].map(([k, w]) => ({ k, w, ...info(k) }));
list.sort((x, y) =>
  y.ranks[0] - x.ranks[0] || x.suits - y.suits || x.paired - y.paired || y.ranks[1] - x.ranks[1] || y.ranks[2] - x.ranks[2]);
const total = list.reduce((s, x) => s + x.w, 0);
const step = total / N;
const out = [];
let acc = 0, next = step / 2;
for (const x of list) {
  acc += x.w;
  while (acc >= next && out.length < N) { if (out[out.length - 1] !== x.k) out.push(x.k); next += step; }
}
// Перемешиваем порядок (с постоянным зерном), чтобы частично посчитанная библиотека была разнообразной
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const order = out.slice();
for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
fs.writeFileSync(path.join(__dirname, "flops.txt"), order.join("\n") + "\n");
const t = (f) => out.filter(f).length;
console.log(`Всего классов: ${classes.size}, выбрано: ${out.length}`);
console.log(`одномастных: ${t((k) => info(k).suits === 1)}, двухмастных: ${t((k) => info(k).suits === 2)}, радуг: ${t((k) => info(k).suits === 3)}, спаренных: ${t((k) => info(k).paired)}`);
console.log(out.join(" "));
