// ---------- ИИ-тренер: чат с разбором раздачи (Gemini через наш посредник на Cloudflare) ----------
let COACH_URL = "https://poker-coach.qwezxcasdfqq.workers.dev"; // адрес посредника, заполняется после выкладки на Cloudflare

const coach = { key: null, ctx: "", quick: [], msgs: [], busy: false };
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Простой Markdown: **жирный**, списки, заголовки
function mdHTML(t) {
  const lines = esc(t).split("\n");
  let html = "", inList = false;
  for (let l of lines) {
    l = l.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, "$1<i>$2</i>");
    const li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);
    if (li) { if (!inList) { html += "<ul>"; inList = true; } html += `<li>${li[1]}</li>`; continue; }
    if (inList) { html += "</ul>"; inList = false; }
    const h = l.match(/^#{1,4}\s+(.*)/);
    if (h) html += `<p><b>${h[1]}</b></p>`;
    else if (l.trim()) html += `<p>${l}</p>`;
  }
  return html + (inList ? "</ul>" : "");
}

// Всё, что известно о раздаче, — текстом для модели
function coachContext(cur) {
  const P = cur.post;
  const L = [];
  L.push(`Хедз-ап, эффективные стеки ${cur.stack}bb. Ученик (герой) — ${cur.heroPos === "SB" ? "SB (баттон, ходит первым на префлопе и последним после флопа)" : "BB (большой блайнд, ходит первым после флопа)"}.`);
  L.push(`Рука героя: ${cur.cards.map(cardText).join(" ")} (${cur.hand}).`);
  if (cur.revealed) L.push(`Рука бота (соперника) после вскрытия: ${cur.botCards.map(cardText).join(" ")} (${cur.botHand}). Во время раздачи герой её не знал.`);
  if (P) L.push(`Борд: ${P.board.map(cardText).join(" ")}.`);
  L.push("", "Ход раздачи:");
  let di = 0;
  for (const e of cur.log) {
    if (e.street) { L.push(`— ${e.street}`); continue; }
    let s = `${e.who === "hero" ? "Герой" : "Бот"} (${e.pos}): ${e.label}`;
    if (e.who === "hero" && !e.pre) {
      const d = cur.decisions[di++];
      if (d) s += d.ok ? " — решение верное" : " — ОШИБКА";
    }
    L.push(s);
  }
  L.push("", "Стратегия солвера в решениях героя:");
  cur.decisions.forEach((d, k) => {
    if (d.post) {
      L.push(`${k + 1}. ${d.title}. Частоты солвера для руки героя: ${d.freqs.map((f) => `${f.label} ${Math.round(f.f * 100)}%`).join(", ")}. Герой выбрал «${postChosenLabel(d)}» — ${d.ok ? "верно" : `ошибка, солвер в основном играет «${d.correctName}»`}.`);
      if (d.rangeMix) L.push(`   Весь диапазон героя в этом месте солвер играет так: ${d.rangeMix.map((f) => `${f.label} ${Math.round(f.f * 100)}%`).join(", ")}.`);
    } else {
      const sp = d.spot, range = sp.heroRange;
      let tot = 0; const mix = {};
      for (const h of range) { const a = sp.strat[h]; mix[a] = (mix[a] || 0) + combos(h); tot += combos(h); }
      const mixTxt = Object.entries(mix).map(([a, c]) => `${ACTIONS[a].name} ${Math.round(c / tot * 100)}%`).join(", ");
      L.push(`${k + 1}. Префлоп, спот «${sp.title}». С рукой ${cur.hand} солвер играет «${ACTIONS[d.correct].name}». Герой выбрал «${ACTIONS[d.chosen].name}» — ${d.ok ? "верно" : "ошибка"}. Весь диапазон героя в этом споте: ${mixTxt}.`);
    }
  });
  if (cur.endText) L.push("", `Итог: ${cur.endText}`);
  return L.join("\n");
}
function postChosenLabel(d) {
  const f = d.freqs.find((x) => x.code === d.chosen);
  return f ? f.label : d.chosen;
}

function openCoach() {
  const cur = state.cur;
  openCoachWith(cur, coachContext(cur), COACH_QUICK);
}
// key — о чём разговор (раздача или сводка ошибок); новый key — новый чат
// msgs — сохранённая переписка (для избранного), onSave — куда сохранять новые ответы
function openCoachWith(key, ctx, quick, msgs = null, onSave = null) {
  if (coach.key !== key) { coach.key = key; coach.msgs = msgs ? msgs.slice() : []; }
  coach.ctx = ctx; coach.quick = quick; coach.onSave = onSave;
  $("#coachScreen").hidden = false;
  document.querySelector(".app").hidden = true;
  if (tg && tg.BackButton) tg.BackButton.show();
  renderCoach();
}
function closeCoach() {
  $("#coachScreen").hidden = true;
  document.querySelector(".app").hidden = false;
  if (tg && tg.BackButton) tg.BackButton.hide();
}

const COACH_QUICK = ["Разбери раздачу подробно", "Почему моё решение — ошибка?", "Как играть эту руку на следующих улицах?", "Какое правило вынести из этой раздачи?"];
function renderCoach() {
  const box = $("#coachMsgs");
  let html = "";
  if (!coach.msgs.length) {
    html += coach.key === "mistakes"
      ? `<div class="coach-hint">Тренер видит твою статистику по типам ситуаций и последние ошибки. Спроси, что улучшить.</div>`
      : `<div class="coach-hint">Спроси тренера про эту раздачу. Он видит ход раздачи, борд и частоты солвера.</div>`;
  }
  for (const m of coach.msgs) html += `<div class="msg ${m.role === "user" ? "me" : m.err ? "err" : "ai"}">${m.role === "user" ? esc(m.text) : mdHTML(m.text)}</div>`;
  if (coach.busy) html += `<div class="msg ai typing">Тренер думает…</div>`;
  box.innerHTML = html;
  $("#coachQuick").innerHTML = coach.busy ? "" : coach.quick.map((q) => `<button>${q}</button>`).join("");
  $("#coachSend").disabled = coach.busy;
  box.scrollTop = box.scrollHeight;
}

async function coachAsk(text) {
  text = text.trim();
  if (!text || coach.busy) return;
  coach.msgs.push({ role: "user", text });
  coach.busy = true; renderCoach();
  try {
    if (!COACH_URL) throw new Error("Тренер ещё не подключён");
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 120000);
    const r = await fetch(COACH_URL, {
      method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        initData: (tg && tg.initData) || "",
        context: coach.ctx,
        messages: coach.msgs.filter((m) => !m.err).map((m) => ({ role: m.role, text: m.text })),
      }),
    });
    const data = await r.json().catch(() => ({}));
    clearTimeout(timer);
    if (!r.ok || data.error) throw new Error(data.error || "Сервер тренера не отвечает");
    coach.msgs.push({ role: "model", text: data.text });
  } catch (e) {
    coach.msgs.push({ role: "model", err: true, text: "⚠️ " + (e.name === "AbortError" ? "Тренер не ответил за 2 минуты, попробуйте ещё раз" : (e.message || e)) });
  }
  coach.busy = false; renderCoach();
  if (coach.onSave) coach.onSave();
}

function initCoach() {
  $("#closeCoach").onclick = closeCoach;
  $("#coachQuick").onclick = (e) => { const b = e.target.closest("button"); if (b) coachAsk(b.textContent); };
  const inp = $("#coachInput");
  const send = () => { const t = inp.value; inp.value = ""; coachAsk(t); };
  $("#coachSend").onclick = send;
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
}
