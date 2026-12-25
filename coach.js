// ---------- ИИ-тренер: чат с разбором раздачи (Gemini через наш посредник на Cloudflare) ----------
let COACH_URL = "https://poker-coach.qwezxcasdfqq.workers.dev"; // адрес посредника, заполняется после выкладки на Cloudflare

// chat — к чему привязан разговор: { id, t, title, ok, end, seed }; переписка хранится на нашем сервере Cloudflare
const coach = { key: null, ctx: "", quick: [], msgs: [], busy: false, chat: null, pick: -1 };
const newChatId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// Запрос к хранилищу (история чатов, статистика). Работает только внутри Telegram.
async function serverCall(action, data = {}) {
  const r = await fetch(COACH_URL, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ initData: (tg && tg.initData) || "", action, ...data }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(d.error || "Сервер не отвечает");
  return d;
}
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
  L.push(cur.six ? `Кэш 6-max, стеки ${cur.stack}bb. Все, кроме BTN и BB, сбросили. Ученик (герой) — ${posName(cur.heroPos)}. После флопа BB ходит первым, BTN последним.` : `Хедз-ап, эффективные стеки ${cur.stack}bb. Ученик (герой) — ${cur.heroPos === "SB" ? "SB (баттон, ходит первым на префлопе и последним после флопа)" : "BB (большой блайнд, ходит первым после флопа)"}.`);
  L.push(`Карты героя: ${cur.cards.map(cardWord).join(" и ")}.`);
  if (cur.revealed) L.push(`Карты бота (соперника), открылись в конце: ${cur.botCards.map(cardWord).join(" и ")}. Во время раздачи герой её не знал.`);
  if (P) {
    L.push(`Карты на борде: ${P.board.map(cardWord).join(", ")}.`);
    L.push("", "Комбинации по улицам (проверено программой, это точно):");
    for (const [n, name] of [[3, "Флоп"], [4, "Тёрн"], [5, "Ривер"]]) if (P.board.length >= n) {
      const b = P.board.slice(0, n);
      L.push(`${name} ${b.map(cardText).join(" ")}. Рука героя: ${handLine(cur.cards, b)}${cur.revealed ? ` Рука бота: ${handLine(cur.botCards, b)}` : ""}`);
    }
  }
  L.push("", "Ход раздачи:");
  let di = 0;
  for (const e of cur.log) {
    if (e.street) { L.push(`— ${e.street}`); continue; }
    let s = `${e.who === "hero" ? "Герой" : "Бот"} (${posName(e.pos)}): ${e.label}`;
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
      if (d.facts && d.facts.length) L.push("   Что было в этот момент (проверено программой):", ...d.facts.map((x) => `   • ${x}`));
      if (d.rangeMix) L.push(`   Весь диапазон героя в этом месте солвер играет так: ${d.rangeMix.map((f) => `${f.label} ${Math.round(f.f * 100)}%`).join(", ")}.`);
    } else {
      const sp = d.spot, range = sp.heroRange;
      let tot = 0; const mix = {};
      for (const h of range) { const a = sp.strat[h]; mix[a] = (mix[a] || 0) + combos(h); tot += combos(h); }
      const mixTxt = Object.entries(mix).map(([a, c]) => `${ACTIONS[a].name} ${Math.round(c / tot * 100)}%`).join(", ");
      L.push(`${k + 1}. Префлоп, спот «${sp.title}». С рукой ${cur.hand} солвер играет «${ACTIONS[d.correct].name}». Герой выбрал «${ACTIONS[d.chosen].name}» — ${d.ok ? "верно" : "ошибка"}. Весь диапазон героя в этом споте: ${mixTxt}.`);
    }
  });
  const wrong = cur.decisions.find((d) => !d.ok);
  if (wrong && wrong.rule) L.push("", `Правило, которое приложение уже показало ученику: ${[wrong.rule.title, wrong.rule.text, wrong.rule.more].filter(Boolean).join(". ")}`);
  if (cur.endText) L.push("", `Итог: ${cur.endText}`);
  return L.join("\n");
}
function postChosenLabel(d) {
  const f = d.freqs.find((x) => x.code === d.chosen);
  return f ? f.label : d.chosen;
}

function openCoach() {
  const cur = state.cur;
  if (!cur.chatId) cur.chatId = newChatId();
  openCoachWith({ id: cur.chatId, t: Date.now(), title: favTitle(cur), ok: cur.decisions.every((d) => d.ok), end: cur.endText, seed: replaySeed(cur) }, coachContext(cur), COACH_QUICK);
}
// chat — к чему привязан разговор; msgs — уже известная переписка; onSave — что сделать после ответа; back — куда вернуться
function openCoachWith(chat, ctx, quick, msgs = null, onSave = null, back = null) {
  if (coach.key !== chat.id) { coach.key = chat.id; coach.msgs = msgs ? msgs.slice() : []; coach.pick = -1; }
  Object.assign(coach, { chat, ctx, quick, onSave, back });
  $("#coachScreen").hidden = false;
  document.querySelector(".app").hidden = true;
  if (tg && tg.BackButton) tg.BackButton.show();
  renderCoach();
}
function closeCoach() {
  $("#coachScreen").hidden = true;
  document.querySelector(".app").hidden = false;
  if (tg && tg.BackButton) tg.BackButton.hide();
  if (coach.back) coach.back();
}

const BAD_REASONS = ["Перепутал комбинацию", "Перепутал карты или масти", "Непонятно объяснил", "Другое"];
// «Сообщить об ошибке»: помечаем ответ и сохраняем весь чат, чтобы потом разобрать
async function reportMsg(i, reason) {
  const m = coach.msgs[i], old = m.bad;
  coach.pick = -1;
  if (reason) m.bad = reason; else delete m.bad;
  renderCoach(true);
  try {
    await serverCall("saveChat", { chat: { ...coach.chat, at: Date.now(), ctx: coach.ctx, msgs: coach.msgs.filter((x) => !x.err) } });
    toast(reason ? "⚠️ Отмечено, чат сохранён для разбора" : "Отметка снята");
    if (coach.onSave) coach.onSave(coach.msgs);
  } catch (e) {
    if (old) m.bad = old; else delete m.bad;
    renderCoach(true); toast("Не получилось сохранить отметку, попробуй ещё раз");
  }
}

const COACH_QUICK = ["Разбери подробно", "Какой вопрос надо было задать себе?", "Объясни проще", "Какое правило запомнить?", "Задай мне похожий вопрос"];
function renderCoach(keepScroll = false) {
  const box = $("#coachMsgs"), top = box.scrollTop;
  let html = "";
  // Комбинация посчитана программой: можно сверить с тем, что пишет тренер
  const fact = coach.ctx.split("\n").filter((l) => /^(Флоп|Тёрн|Ривер) .*Рука героя: /.test(l)).pop();
  if (fact) html += `<div class="coach-fact"><b>Точно, посчитано программой.</b> ${esc(fact.replace("Рука героя:", "Твоя рука:").replace(/ Рука бота: .*/, ""))}</div>`;
  if (!coach.msgs.length) {
    html += String(coach.key).startsWith("mist-")
      ? `<div class="coach-hint">Тренер видит твою статистику по типам ситуаций и последние ошибки. Спроси, что улучшить.</div>`
      : `<div class="coach-hint">Спроси тренера про эту раздачу. Он видит ход раздачи, борд и частоты солвера.</div>`;
  }
  coach.msgs.forEach((m, i) => {
    html += `<div class="msg ${m.role === "user" ? "me" : m.err ? "err" : "ai"}">${m.role === "user" ? esc(m.text) : mdHTML(m.text)}</div>`;
    if (m.role === "user" || m.err) return;
    if (m.bad) html += `<div class="msg-rep"><span>⚠️ Отмечено: ${esc(m.bad)}</span><button data-unrep="${i}">Снять</button></div>`;
    else if (coach.pick === i) html += `<div class="msg-rep pick">${BAD_REASONS.map((r, k) => `<button data-rep="${i}" data-why="${k}">${r}</button>`).join("")}<button data-pick="-1">Отмена</button></div>`;
    else html += `<div class="msg-rep"><button data-pick="${i}">⚠️ Сообщить об ошибке</button></div>`;
  });
  if (coach.busy) html += `<div class="msg ai typing">Тренер думает…</div>`;
  box.innerHTML = html;
  $("#coachQuick").innerHTML = coach.busy ? "" : coach.quick.map((q) => `<button>${q}</button>`).join("");
  $("#coachSend").disabled = coach.busy;
  box.scrollTop = keepScroll ? top : box.scrollHeight;
}

async function coachAsk(text) {
  text = text.trim();
  if (!text || coach.busy) return;
  // Разговор могли закрыть и открыть другой, пока тренер думает: ответ попадёт в свой чат
  const { chat, ctx, msgs, onSave } = coach;
  msgs.push({ role: "user", text, t: Date.now() });
  coach.busy = true; coach.pick = -1; renderCoach();
  try {
    if (!COACH_URL) throw new Error("Тренер ещё не подключён");
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 120000);
    const r = await fetch(COACH_URL, {
      method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        initData: (tg && tg.initData) || "",
        context: ctx,
        messages: msgs.filter((m) => !m.err).map((m) => ({ role: m.role, text: m.text })),
        chat: { ...chat, msgs: msgs.filter((m) => !m.err) },
      }),
    });
    const data = await r.json().catch(() => ({}));
    clearTimeout(timer);
    if (!r.ok || data.error) throw new Error(data.error || "Сервер тренера не отвечает");
    msgs.push({ role: "model", text: data.text, model: data.model, t: Date.now() });
  } catch (e) {
    msgs.push({ role: "model", err: true, text: "⚠️ " + (e.name === "AbortError" ? "Тренер не ответил за 2 минуты, попробуйте ещё раз" : (e.message || e)) });
  }
  coach.busy = false; renderCoach();
  if (onSave) onSave(msgs);
}

function initCoach() {
  $("#closeCoach").onclick = closeCoach;
  $("#coachQuick").onclick = (e) => { const b = e.target.closest("button"); if (b) coachAsk(b.textContent); };
  $("#coachMsgs").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.pick) { coach.pick = +b.dataset.pick; renderCoach(true); }
    else if (b.dataset.rep) reportMsg(+b.dataset.rep, BAD_REASONS[+b.dataset.why]);
    else if (b.dataset.unrep) reportMsg(+b.dataset.unrep, null);
  };
  const inp = $("#coachInput");
  const send = () => { const t = inp.value; inp.value = ""; coachAsk(t); };
  $("#coachSend").onclick = send;
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
}
