// Обёртка солвера b-inary/postflop-solver для браузера (WebAssembly).
// Лицензия AGPL-3.0, как у самого солвера.
use postflop_solver::*;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Solver {
    game: PostFlopGame,
    mem_mb: f64,
}

#[wasm_bindgen]
impl Solver {
    /// board: "Kh7d2c" (флоп), "Kh7d2c5s" (тёрн) или "Kh7d2c5s9h" (ривер).
    /// pot, stack — в фишках (у нас 1bb = 10). sizes: "75%" или "33%, 75%"; raise: "2.5x" или "" (без рейзов).
    /// river_sizes, river_raise — то же для ривера (на тёрне его можно упростить, чтобы считать быстрее).
    #[wasm_bindgen(constructor)]
    pub fn new(
        oop: &str, ip: &str, board: &str, pot: i32, stack: i32,
        sizes: &str, raise: &str, river_sizes: &str, river_raise: &str, compress: bool, max_mb: f64,
    ) -> Result<Solver, JsError> {
        let b = board.replace(' ', "");
        if b.len() < 6 || b.len() % 2 != 0 || b.len() > 10 {
            return Err(JsError::new("борд: 3–5 карт, например Kh7d2c5s"));
        }
        let card = |i: usize| -> Result<u8, JsError> {
            if b.len() >= i + 2 { card_from_str(&b[i..i + 2]).map_err(|e| JsError::new(&e)) } else { Ok(NOT_DEALT) }
        };
        let state = match b.len() { 6 => BoardState::Flop, 8 => BoardState::Turn, _ => BoardState::River };
        let card_config = CardConfig {
            range: [
                oop.parse().map_err(|e: String| JsError::new(&e))?,
                ip.parse().map_err(|e: String| JsError::new(&e))?,
            ],
            flop: flop_from_str(&b[0..6]).map_err(|e| JsError::new(&e))?,
            turn: card(6)?,
            river: card(8)?,
        };
        let bs = BetSizeOptions::try_from((sizes, raise)).map_err(|e| JsError::new(&e))?;
        let rv = BetSizeOptions::try_from((river_sizes, river_raise)).map_err(|e| JsError::new(&e))?;
        let tree_config = TreeConfig {
            initial_state: state,
            starting_pot: pot,
            effective_stack: stack,
            rake_rate: 0.0,
            rake_cap: 0.0,
            flop_bet_sizes: [bs.clone(), bs.clone()],
            turn_bet_sizes: [bs.clone(), bs],
            river_bet_sizes: [rv.clone(), rv],
            turn_donk_sizes: None,
            river_donk_sizes: None,
            add_allin_threshold: 1.5,
            force_allin_threshold: 0.15,
            merging_threshold: 0.1,
        };
        let tree = ActionTree::new(tree_config).map_err(|e| JsError::new(&e))?;
        let mut game = PostFlopGame::with_config(card_config, tree).map_err(|e| JsError::new(&e))?;
        let (m, mc) = game.memory_usage();
        let mem_mb = (if compress { mc } else { m }) as f64 / 1048576.0;
        if mem_mb > max_mb {
            return Err(JsError::new(&format!("нужно {:.0} МБ, лимит {:.0} МБ", mem_mb, max_mb)));
        }
        game.allocate_memory(compress);
        Ok(Solver { game, mem_mb })
    }

    pub fn memory_mb(&self) -> f64 {
        self.mem_mb
    }

    /// Делает итерации from..from+n и возвращает эксплуатируемость в % банка.
    pub fn step(&mut self, from: u32, n: u32) -> f32 {
        for i in from..from + n {
            solve_step(&self.game, i);
        }
        100.0 * compute_exploitability(&self.game) / self.game.tree_config().starting_pot as f32
    }

    /// Завершает расчёт (после этого можно читать узлы).
    pub fn finish(&mut self) {
        finalize(&mut self.game);
    }

    /// Списки рук обоих игроков (порядок совпадает с w0/w1 в node): JSON [[...],[...]]
    pub fn hands(&self) -> String {
        let f = |p: usize| holes_to_strings(self.game.private_cards(p)).unwrap()
            .iter().map(|s| format!("\"{}\"", s)).collect::<Vec<_>>().join(",");
        format!("[[{}],[{}]]", f(0), f(1))
    }

    /// Узел дерева по истории: индексы действий, а в узлах раздачи карты — номер карты (ранг*4+масть, c=0 d=1 h=2 s=3).
    /// Ответ JSON: {"t":"end"} | {"t":"chance","mask":"<u64>"} |
    /// {"t":"act","p":0|1,"a":["x","b17",...],"hands":[...],"s":[[...]...],"w":[...]}
    pub fn node(&mut self, hist: Vec<u32>) -> String {
        self.game.back_to_root();
        let h: Vec<usize> = hist.iter().map(|&x| x as usize).collect();
        self.game.apply_history(&h);
        self.game.cache_normalized_weights();
        let wj = |g: &PostFlopGame, p: usize| -> String {
            g.normalized_weights(p).iter().map(|x| format!("{:.3}", x)).collect::<Vec<_>>().join(",")
        };
        let ww = format!("\"w0\":[{}],\"w1\":[{}]", wj(&self.game, 0), wj(&self.game, 1));
        if self.game.is_terminal_node() {
            return format!("{{\"t\":\"end\",{}}}", ww);
        }
        if self.game.is_chance_node() {
            return format!("{{\"t\":\"chance\",\"mask\":\"{}\",{}}}", self.game.possible_cards(), ww);
        }
        let p = self.game.current_player();
        let acts: Vec<String> = self.game.available_actions().iter().map(|a| format!("\"{}\"", act(a))).collect();
        let hands: Vec<String> = holes_to_strings(self.game.private_cards(p)).unwrap()
            .iter().map(|s| format!("\"{}\"", s)).collect();
        let n = hands.len();
        let strat = self.game.strategy();
        let rows: Vec<String> = (0..acts.len()).map(|a| {
            let v: Vec<String> = (0..n).map(|k| format!("{}", (strat[a * n + k] * 1000.0).round() as i32)).collect();
            format!("[{}]", v.join(","))
        }).collect();
        let w: Vec<String> = self.game.normalized_weights(p).iter().map(|x| format!("{:.3}", x)).collect();
        format!(
            "{{\"t\":\"act\",\"p\":{},\"a\":[{}],\"hands\":[{}],\"s\":[{}],\"w\":[{}],{}}}",
            p, acts.join(","), hands.join(","), rows.join(","), w.join(","), ww
        )
    }
}

fn act(a: &Action) -> String {
    match a {
        Action::Fold => "f".into(),
        Action::Check => "x".into(),
        Action::Call => "c".into(),
        Action::Bet(n) => format!("b{}", n),
        Action::Raise(n) => format!("r{}", n),
        Action::AllIn(n) => format!("a{}", n),
        _ => "?".into(),
    }
}
