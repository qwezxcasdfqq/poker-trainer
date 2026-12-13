// ---------- Избранные раздачи: сохранить, переиграть, обсудить с ИИ-тренером ----------
const FAV = { list: [] };
const MAX_FAV = 100;

async function favInit() {
  const v = await bigLoad("fav");
  if (Array.isArray(v)) FAV.list = v;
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
  const where = P ? `${P.kind === "3bp" ? "3-бет банк" : "Обычный банк"} · ${P.board.map(cardText).join(" ")}` : `Префлоп ${cur.stack}bb · ${cur.spot ? cur.spot.title : ""}`;
  return `${cur.cards.map(cardText).join(" ")} (${cur.heroPos}) · ${where}`;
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
  closeFav();
  stopPlay(); clearTimeout(botTimer); postAbort();
  const s = JSON.parse(JSON.stringify(f.seed));
  if (s.mode === "sit") startSituation(s.sit, { single: s.single });
  else if (s.mode === "spot") startSpot(SPOTS[s.stack][s.startSpotId], s.hand, s.cards, s);
  else {
    dealPlay(s);
    Object.assign(state.cur, { stopAt: s.stopAt, single: s.single });
    render();
  }
  state.cur.favId = f.id;
}

function askFav(id) {
  const f = FAV.list.find((x) => x.id === id);
  if (!f) return;
  closeFav();
  openCoachWith("fav:" + f.id, f.ctx, COACH_QUICK, f.msgs, () => { f.msgs = coach.msgs.filter((m) => !m.err).slice(-30); saveFav(); });
}

function removeFav(id) {
  FAV.list = FAV.list.filter((f) => f.id !== id);
  if (state.cur && state.cur.favId === id) state.cur.favId = null;
  saveFav(); renderFav();
}

function renderFav() {
  const box = $("#favBody");
  if (!FAV.list.length) {
    box.innerHTML = `<p class="hint">Пока пусто. После раздачи нажми «☆ В избранное», чтобы сохранить её: потом можно переиграть и разобрать с тренером.</p>`;
    return;
  }
  box.innerHTML = FAV.list.map((f) => `
    <div class="fav-item" data-id="${f.id}">
      <div class="fav-top"><b>${f.ok ? "✅" : "❌"} ${f.title}</b><span class="fav-date">${new Date(f.t).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}</span></div>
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
  $("#closeFav").onclick = closeFav;
  $("#favBody").onclick = (e) => {
    const b = e.target.closest("button[data-act]"); if (!b) return;
    const id = b.closest(".fav-item").dataset.id;
    if (b.dataset.act === "replay") replayFav(id);
    else if (b.dataset.act === "ask") askFav(id);
    else if (b.dataset.act === "del") {
      if (favDelArmed === id) { favDelArmed = null; removeFav(id); }
      else { favDelArmed = id; b.textContent = "Удалить?"; setTimeout(() => { if (favDelArmed === id) { favDelArmed = null; renderFav(); } }, 3000); }
    }
  };
}
