// Генератор библиотеки флопов для тренажёра.
// Запуск (из postflop-solver): target/release/examples/flop_lib <srp|3bp|both> [с_номера] [по_номер]
// Читает ../flops.txt и ../solver_ranges.txt, пишет ../library/<флоп>_<srp|3bp>.json.
// Уже посчитанные файлы пропускает — прогон можно прерывать и продолжать.
//
// Формат JSON:
// { flop, kind, pot, stack, expl, sec,
//   hands: [ ["AhKh", ...] (OOP), [...] (IP) ],    // порядок комбо
//   nodes: { "<путь>": { p: 0|1, a: ["x","b17",...], s: [[%...по рукам] на каждое действие] } },
//   ends:  { "<путь>": банк_к_тёрну }  }            // линии, где флоп закончился коллом/чеками
// Путь — действия через "-": "" корень, "x", "x-b17", "b17-r51-c" ...
// Действия: f фолд, x чек, c колл, bN ставка, rN рейз (N — до скольки, в 0.1bb), aN олл-ин.
use postflop_solver::*;
use std::fmt::Write as _;
use std::time::Instant;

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

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let kind = args.get(1).map(|s| s.as_str()).unwrap_or("both").to_string();
    let from: usize = args.get(2).and_then(|s| s.parse().ok()).unwrap_or(1);
    let to: usize = args.get(3).and_then(|s| s.parse().ok()).unwrap_or(usize::MAX);
    let flops: Vec<String> = std::fs::read_to_string("../flops.txt").expect("нет ../flops.txt")
        .lines().map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect();
    let rtxt = std::fs::read_to_string("../solver_ranges.txt").expect("нет ../solver_ranges.txt");
    let r: Vec<&str> = rtxt.lines().collect();
    std::fs::create_dir_all("../library").unwrap();

    let kinds: Vec<&str> = match kind.as_str() { "srp" => vec!["srp"], "3bp" => vec!["3bp"], _ => vec!["srp", "3bp"] };
    let t_all = Instant::now();
    for (i, flop) in flops.iter().enumerate() {
        let n = i + 1;
        if n < from || n > to { continue; }
        for k in &kinds {
            let path = format!("../library/{}_{}.json", flop, k);
            if std::path::Path::new(&path).exists() { continue; }
            let t0 = Instant::now();
            match solve_one(flop, k, &r) {
                Ok((json, mem, expl)) => {
                    std::fs::write(&path, json).unwrap();
                    println!("[{}/{}] {} {}: {:.0} c, {:.1} ГБ, экспл. {:.2}%, всего {:.0} мин",
                        n, flops.len(), flop, k, t0.elapsed().as_secs_f64(), mem, expl, t_all.elapsed().as_secs_f64() / 60.0);
                }
                Err(e) => println!("[{}/{}] {} {}: ОШИБКА {}", n, flops.len(), flop, k, e),
            }
        }
    }
    println!("== ГОТОВО за {:.0} мин", t_all.elapsed().as_secs_f64() / 60.0);
}

fn solve_one(flop: &str, kind: &str, r: &[&str]) -> Result<(String, f64, f32), String> {
    let three = kind == "3bp";
    let (oop, ip, pot, stack) = if three { (r[2], r[3], 200, 900) } else { (r[0], r[1], 50, 975) };
    // SRP: на тёрне/ривере без рейзов (иначе не влезает в 8 ГБ). 3-бет: с рейзами.
    let later_raise = if three { "2.5x" } else { "" };
    let fs = BetSizeOptions::try_from(("33%", "3x"))?;
    let ls = BetSizeOptions::try_from(("75%", later_raise))?;
    let card_config = CardConfig {
        range: [oop.parse()?, ip.parse()?],
        flop: flop_from_str(flop)?,
        turn: NOT_DEALT,
        river: NOT_DEALT,
    };
    let tree_config = TreeConfig {
        initial_state: BoardState::Flop,
        starting_pot: pot,
        effective_stack: stack,
        rake_rate: 0.0,
        rake_cap: 0.0,
        flop_bet_sizes: [fs.clone(), fs],
        turn_bet_sizes: [ls.clone(), ls.clone()],
        river_bet_sizes: [ls.clone(), ls],
        turn_donk_sizes: None,
        river_donk_sizes: None,
        add_allin_threshold: 1.5,
        force_allin_threshold: 0.15,
        merging_threshold: 0.1,
    };
    let t0 = Instant::now();
    let mut game = PostFlopGame::with_config(card_config, ActionTree::new(tree_config)?)?;
    let (m, mc) = game.memory_usage();
    let gb = |x: u64| x as f64 / 1073741824.0;
    let compress = gb(m) > 2.5;
    let mem = gb(if compress { mc } else { m });
    if mem > 5.0 { return Err(format!("нужно {:.1} ГБ", mem)); }
    game.allocate_memory(compress);

    let target = pot as f32 * 0.005;
    let mut expl = f32::MAX;
    for i in 0..1000 {
        solve_step(&game, i);
        if (i + 1) % 10 == 0 {
            expl = compute_exploitability(&game);
            if expl <= target { break; }
        }
    }
    finalize(&mut game);

    let mut j = String::new();
    write!(j, "{{\"flop\":\"{}\",\"kind\":\"{}\",\"pot\":{},\"stack\":{},\"expl\":{:.3},\"sec\":{:.0},\"hands\":[",
        flop, kind, pot, stack, 100.0 * expl / pot as f32, t0.elapsed().as_secs_f64()).unwrap();
    for p in 0..2 {
        let h = holes_to_strings(game.private_cards(p))?;
        let q: Vec<String> = h.iter().map(|s| format!("\"{}\"", s)).collect();
        write!(j, "{}[{}]", if p == 1 { "," } else { "" }, q.join(",")).unwrap();
    }
    j.push_str("],\"nodes\":{");
    let mut nodes = Vec::new();
    let mut ends = Vec::new();
    walk(&mut game, &mut Vec::new(), &mut nodes, &mut ends);
    j.push_str(&nodes.join(","));
    j.push_str("},\"ends\":{");
    j.push_str(&ends.join(","));
    j.push_str("}}");
    Ok((j, mem, 100.0 * expl / pot as f32))
}

// Обход узлов флопа: записываем стратегию в каждом узле решения до раздачи тёрна.
fn walk(game: &mut PostFlopGame, hist: &mut Vec<usize>, nodes: &mut Vec<String>, ends: &mut Vec<String>) {
    game.back_to_root();
    game.apply_history(hist);
    let key = path_key(game, hist);
    if game.is_terminal_node() { return; }
    if game.is_chance_node() {
        let [a, b] = game.total_bet_amount();
        let pot = game.tree_config().starting_pot + a + b;
        ends.push(format!("\"{}\":{}", key, pot));
        return;
    }
    let acts: Vec<String> = game.available_actions().iter().map(act).collect();
    let n = game.private_cards(game.current_player()).len();
    let strat = game.strategy();
    let rows: Vec<String> = (0..acts.len()).map(|a| {
        let v: Vec<String> = (0..n).map(|h| format!("{}", (strat[a * n + h] * 100.0).round() as i32)).collect();
        format!("[{}]", v.join(","))
    }).collect();
    let names: Vec<String> = acts.iter().map(|s| format!("\"{}\"", s)).collect();
    nodes.push(format!("\"{}\":{{\"p\":{},\"a\":[{}],\"s\":[{}]}}",
        key, game.current_player(), names.join(","), rows.join(",")));
    for i in 0..acts.len() {
        hist.push(i);
        walk(game, hist, nodes, ends);
        hist.pop();
    }
}

fn path_key(game: &mut PostFlopGame, hist: &[usize]) -> String {
    // восстанавливаем названия действий по индексам
    game.back_to_root();
    let mut parts = Vec::new();
    for &i in hist {
        parts.push(act(&game.available_actions()[i]));
        game.play(i);
    }
    parts.join("-")
}
