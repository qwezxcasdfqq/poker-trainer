// ---------- Мои раздачи: избранное и история чатов с ИИ-тренером ----------
const FAV = { list: [], tab: "fav", chats: null, chatErr: "", onlyBad: false };
const MAX_FAV = 100;

async function favInit() {
  const v = await bigLoad("fav");
  if (Array.isArray(v)) FAV.list = v;
  uploadOldChats();
}
const favChatId = (f) => f.chatId || "fav-" + f.id;
const favChat = (f) => ({ id: favChatId(f), t: f.t, title: f.title, ok: f.ok, end: f.end, seed: f.seed });
// Один раз переносим в историю переписку, которая раньше хранилась только в избранном
async function uploadOldChats() {
  if (!(tg && tg.initData) || await Store.get("chats_up")) return;
  try {
    for (const f of FAV.list) if (f.msgs && f.msgs.length) await serverCall("saveChat", { chat: { ...favChat(f), at: f.t, ctx: f.ctx, msgs: f.msgs } });
    Store.set("chats_up", "1");
  } catch (e) { console.warn("chats", e); }
}
const saveFav = () => bigSave("fav", FAV.list);

// Всё, что нужно, чтобы сыграть раздачу ещё раз точно так же (те же карты, борд и ходы бота)
function replaySeed(cur) {
  const clone = (x) => (x ? JSON.parse(JSON.stringify(x)) : x);
  return {
    mode: cur.mode, stack: cur.stack, heroPos: cur.heroPos, hand: cur.hand, cards: cur.cards, botHand: cur.botHand, botCards: cur.botCards,
    postSeed: clone(cur.postSeed), startSpotId: cur.startSpot ? cur.startSpot.id : null, sit: clone(cur.sit),
    single: !!cur.single, stopAt: cur.stopAt || null,
  };
}

function favTitle(cur) {
  const P = cur.post;
  const where = P ? `${KINDS[P.kind].title} · ${P.board.map(cardText).join(" ")}` : `Префлоп ${cur.stack}bb · ${cur.spot ? cur.spot.title : ""}`;
  return `${cur.cards.map(cardText).join(" ")} (${posName(cur.heroPos)}) · ${where}`;
}

function toggleFav() {
  const cur = state.cur;
  if (!cur) return;
  if (cur.favId) {
    FAV.list = FAV.list.filter((f) => f.id !== cur.favId);
    cur.favId = null;
    toast("Убрано из избранного");
  } else {
    const f = {
      id: Date.now().toString(36), t: Date.now(), title: favTitle(cur),
      ok: cur.decisions.every((d) => d.ok), end: cur.endText,
      ctx: coachContext(cur), seed: replaySeed(cur), msgs: [],
    };
    if (!cur.chatId) cur.chatId = newChatId();
    f.chatId = cur.chatId;
    if (coach.key === f.chatId) f.msgs = coach.msgs.filter((m) => !m.err).slice(-30);
    FAV.list.unshift(f);
    if (FAV.list.length > MAX_FAV) FAV.list.length = MAX_FAV;
    cur.favId = f.id;
    toast("⭐ Раздача в избранном");
  }
  saveFav();
  renderFeedback();
}

function replayFav(id) {
  const f = FAV.list.find((x) => x.id === id);
  if (!f) return;
  playSeed(f.seed);
  state.cur.favId = f.id;
}
function playSeed(seed) {
  closeFav();
  stopPlay(); clearTimeout(botTimer); postAbort();
  const s = JSON.parse(JSON.stringify(seed));
  if (s.mode === "sit") startSituation(s.sit, { single: s.single, postSeed: s.single ? null : s.postSeed });
  else if (s.mode === "spot") startSpot(SPOTS[s.stack][s.startSpotId], s.hand, s.cards, s);
  else {
    dealPlay(s);
    Object.assign(state.cur, { stopAt: s.stopAt, single: s.single });
    render();
  }
}

// Открыть чат раздачи: сначала то, что есть под рукой, затем полная переписка с сервера
async function askFav(id) {
  const f = FAV.list.find((x) => x.id === id);
  if (!f) return;
  const back = openFav;
  closeFav();
  const key = favChatId(f);
  openCoachWith(favChat(f), f.ctx, COACH_QUICK, f.msgs, (msgs) => { f.msgs = msgs.filter((m) => !m.err).slice(-30); saveFav(); }, back);
  try {
    const { chat } = await serverCall("getChat", { id: key });
    if (chat && coach.key === key && !coach.busy && chat.msgs.length > coach.msgs.length) { coach.msgs = chat.msgs; renderCoach(); }
  } catch { /* без сети показываем то, что сохранено в избранном */ }
}
async function openChat(id) {
  toast("Открываю чат…");
  try {
    const { chat } = await serverCall("getChat", { id });
    if (!chat) return toast("Чат не найден");
    if ($("#favScreen").hidden) return; // пока грузилось, экран закрыли
    closeFav();
    coach.key = null;
    const fav = FAV.list.find((f) => favChatId(f) === id);
    openCoachWith({ id: chat.id, t: chat.t, title: chat.title, ok: chat.ok, end: chat.end, seed: chat.seed }, chat.ctx, chat.seed ? COACH_QUICK : MIST_QUICK, chat.msgs,
      fav ? (msgs) => { fav.msgs = msgs.filter((m) => !m.err).slice(-30); saveFav(); } : null, openFav);
  } catch (e) { toast(e.message || "Не удалось открыть чат"); }
}
async function loadChats() {
  FAV.chatErr = "";
  try { FAV.chats = (await serverCall("listChats")).chats; } catch (e) { FAV.chatErr = e.message || "Не удалось загрузить чаты"; }
  if (FAV.tab === "chats") renderFav();
}

function removeFav(id) {
  FAV.list = FAV.list.filter((f) => f.id !== id);
  if (state.cur && state.cur.favId === id) state.cur.favId = null;
  saveFav(); renderFav();
}

const favDate = (t) => new Date(t).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
function chatsHTML() {
  if (FAV.chatErr) return `<p class="hint">${esc(FAV.chatErr)}</p>`;
  if (!FAV.chats) return `<p class="hint">Загружаю чаты…</p>`;
  if (!FAV.chats.length) return `<p class="hint">Пока пусто. Здесь появится каждый разговор с ИИ-тренером вместе с раздачей.</p>`;
  const bad = FAV.chats.filter((c) => c.reported), list = FAV.onlyBad ? bad : FAV.chats;
  return `<label class="only-bad"><input type="checkbox" id="onlyBad" ${FAV.onlyBad ? "checked" : ""}> Только с отмеченными ошибками тренера (${bad.length})</label>` + list.map((c) => `
    <div class="fav-item" data-id="${esc(c.id)}">
      <div class="fav-top"><b>${c.id.startsWith("mist-") ? "📊" : c.ok ? "✅" : "❌"} ${esc(c.title)}</b><span class="fav-date">${favDate(c.updated)}</span></div>
      <div class="fav-end">${esc(c.ending || "")}</div>
      <div class="fav-chat">💬 вопросов: ${c.nq}${c.reported ? " · ⚠️ отмечена ошибка" : ""}</div>
      <div class="fav-btns"><button data-act="chat">💬 Открыть чат</button>${c.id.startsWith("mist-") ? "" : `<button data-act="chatReplay">↺ Переиграть</button>`}</div>
    </div>`).join("");
}
function renderFav() {
  const box = $("#favBody");
  document.querySelectorAll("#favTabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === FAV.tab));
  if (FAV.tab === "chats") { box.innerHTML = chatsHTML(); return; }
  if (!FAV.list.length) {
    box.innerHTML = `<p class="hint">Пока пусто. После раздачи нажми «☆ В избранное», чтобы сохранить её: потом можно переиграть и разобрать с тренером.</p>`;
    return;
  }
  box.innerHTML = FAV.list.map((f) => `
    <div class="fav-item" data-id="${f.id}">
      <div class="fav-top"><b>${f.ok ? "✅" : "❌"} ${f.title}</b><span class="fav-date">${favDate(f.t)}</span></div>
      <div class="fav-end">${f.end || ""}</div>
      ${f.msgs && f.msgs.length ? `<div class="fav-chat">💬 ${f.msgs.filter((m) => m.role === "user").length} вопр. тренеру</div>` : ""}
      <div class="fav-btns">
        <button data-act="replay">↺ Переиграть</button>
        <button data-act="ask">🤖 Спросить тренера</button>
        <button data-act="del" class="del">🗑</button>
      </div>
    </div>`).join("");
}

function openFav() {
  if (FAV.tab === "chats") loadChats();
  renderFav();
  $("#favScreen").hidden = false;
  document.querySelector(".app").hidden = true;
  if (tg && tg.BackButton) tg.BackButton.show();
}
function closeFav() {
  $("#favScreen").hidden = true;
  document.querySelector(".app").hidden = false;
  if (tg && tg.BackButton) tg.BackButton.hide();
}

let favDelArmed = null;
function initFav() {
  $("#favBtn").onclick = openFav;
  $("#favTabs").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    FAV.tab = b.dataset.tab;
    if (FAV.tab === "chats") loadChats();
    renderFav();
  };
  $("#favBody").onchange = (e) => { if (e.target.id === "onlyBad") { FAV.onlyBad = e.target.checked; renderFav(); } };
  $("#closeFav").onclick = closeFav;
  $("#favBody").onclick = (e) => {
    const b = e.target.closest("button[data-act]"); if (!b) return;
    const id = b.closest(".fav-item").dataset.id;
    if (b.dataset.act === "replay") replayFav(id);
    else if (b.dataset.act === "ask") askFav(id);
    else if (b.dataset.act === "chat") openChat(id);
    else if (b.dataset.act === "chatReplay") serverCall("getChat", { id }).then(({ chat }) => { if (chat && chat.seed) playSeed(chat.seed); }).catch((e) => toast(e.message));
    else if (b.dataset.act === "del") {
      if (favDelArmed === id) { favDelArmed = null; removeFav(id); }
      else { favDelArmed = id; b.textContent = "Удалить?"; setTimeout(() => { if (favDelArmed === id) { favDelArmed = null; renderFav(); } }, 3000); }
    }
  };
}
