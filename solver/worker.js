// Фоновый поток: солвер тёрна и ривера (WebAssembly).
// Сообщения: {id, cmd:"solve", oop, ip, board, pot, stack} -> прогресс {id, progress} и {id, ok, cached}
//            {id, cmd:"node", hist:[...]}                  -> {id, node:{...}}
// Посчитанные деревья запоминаются (до ~400 МБ), повторный запрос с теми же данными отвечает сразу.
import init, { Solver } from "./pkg/solver_wasm.js";

const ready = init();
const MAX_MB = 400;
const MAX_SEC = 120; // дольше не считаем — берём то, что есть
const cache = new Map(); // ключ -> { s, mem }
let s = null;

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
      const key = [m.oop, m.ip, m.board, m.pot, m.stack].join("|");
      const hit = cache.get(key);
      if (hit) {
        cache.delete(key); cache.set(key, hit); // свежий — в конец очереди
        s = hit.s;
        return postMessage({ id: m.id, ok: true, cached: true, t: 0, mem: hit.mem, hands: JSON.parse(s.hands()) });
      }
      const solver = new Solver(m.oop, m.ip, m.board, m.pot, m.stack, "33%, 75%", "2.5x", false, 1500);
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
      s = solver;
      cache.set(key, { s, mem });
      evict(key);
      postMessage({ id: m.id, ok: true, it, expl, t: performance.now() - t0, mem, hands: JSON.parse(s.hands()) });
    } else if (m.cmd === "node") {
      postMessage({ id: m.id, node: JSON.parse(s.node(new Uint32Array(m.hist))) });
    }
  } catch (err) {
    postMessage({ id: m.id, error: String((err && err.message) || err) });
  }
};
