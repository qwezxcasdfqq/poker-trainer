// Фоновый поток: солвер тёрна и ривера (WebAssembly).
// Сообщения: {id, cmd:"solve", oop, ip, board, pot, stack, z} -> прогресс {id, progress} и {id, ok, cached, tree}
//            {id, cmd:"node", tree, hist:[...]}               -> {id, node:{...}}
// z — размеры ставок: [улица, рейз, ривер, рейз на ривере]; tree — номер посчитанного дерева.
// Посчитанные деревья запоминаются (до ~400 МБ), повторный запрос с теми же данными отвечает сразу.
// Номер версии из адреса передаётся всем файлам солвера, иначе Telegram может смешать старые и новые из кэша
const v = self.location.search;
let Solver;
const ready = import("./pkg/solver_wasm.js" + v).then((m) => {
  Solver = m.Solver;
  return m.default({ module_or_path: new URL("./pkg/solver_wasm_bg.wasm" + v, import.meta.url) });
});
const MAX_MB = 400;
const MAX_SEC = 120; // дольше не считаем — берём то, что есть
const cache = new Map(); // ключ -> { s, mem, tree }
let lastTree = 0;

function evict(keep) {
  let total = 0;
  for (const v of cache.values()) total += v.mem;
  for (const [k, v] of cache) {
    if (total <= MAX_MB) break;
    if (k === keep) continue;
    v.s.free(); cache.delete(k); total -= v.mem;
  }
}

onmessage = async (e) => {
  const m = e.data;
  try {
    await ready;
    if (m.cmd === "solve") {
      const key = [m.oop, m.ip, m.board, m.pot, m.stack, ...m.z].join("|");
      const hit = cache.get(key);
      if (hit) {
        cache.delete(key); cache.set(key, hit); // свежий — в конец очереди
        return postMessage({ id: m.id, ok: true, cached: true, t: 0, mem: hit.mem, tree: hit.tree, hands: JSON.parse(hit.s.hands()) });
      }
      const solver = new Solver(m.oop, m.ip, m.board, m.pot, m.stack, ...m.z, false, 1500);
      const mem = solver.memory_mb();
      const target = 0.5; // % банка
      let it = 0, expl = Infinity;
      const t0 = performance.now();
      while (it < 600) {
        expl = solver.step(it, 10);
        it += 10;
        const t = performance.now() - t0;
        postMessage({ id: m.id, progress: { it, expl, t } });
        if (expl <= target || t > MAX_SEC * 1000) break;
      }
      solver.finish();
      const tree = ++lastTree;
      cache.set(key, { s: solver, mem, tree });
      evict(key);
      postMessage({ id: m.id, ok: true, it, expl, t: performance.now() - t0, mem, tree, hands: JSON.parse(solver.hands()) });
    } else if (m.cmd === "node") {
      const hit = [...cache.values()].find((v) => v.tree === m.tree);
      if (!hit) throw new Error("расчёт этой улицы уже выгружен из памяти");
      postMessage({ id: m.id, node: JSON.parse(hit.s.node(new Uint32Array(m.hist))) });
    }
  } catch (err) {
    postMessage({ id: m.id, error: String((err && err.message) || err) });
  }
};
