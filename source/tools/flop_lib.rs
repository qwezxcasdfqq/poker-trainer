// Генератор библиотеки флопов для тренажёра.
// Запуск (из postflop-solver): target/release/examples/flop_lib <типы через запятую> <лимит памяти, ГБ> [с_номера] [по_номер]
// Например: flop_lib 6srp,srp 12
// Читает ../flops.txt и ../solver_kinds.txt (make_kinds.js), пишет ../library-v2/<флоп>_<тип>.json.
// Набор ставок выбирается сам: самый богатый из SIZES, который влезает в лимит памяти.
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

// Наборы ставок от богатого к бедному: флоп, рейз на флопе, тёрн, рейз на тёрне, ривер.
// Тёрн и ривер здесь упрощены: приложение считает их заново и с большим выбором.
const SIZES: [[&str; 5]; 5] = [
    ["33%, 75%, 125%", "3x", "33%, 75%", "2.5x", "75%"],
    ["33%, 75%, 125%", "3x", "75%", "2.5x", "75%"],
    ["33%, 75%, 125%", "3x", "75%", "", "75%"],
    ["33%, 75%", "3x", "75%", "", "75%"],
    ["33%", "3x", "75%", "", "75%"],
];

struct Kind { name: String, oop: String, ip: String, pot: i32, stack: i32 }

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let want: Vec<&str> = args.get(1).expect("какие типы банков считать?").split(',').collect();
    let max_gb: f64 = args.get(2).and_then(|s| s.parse().ok()).expect("лимит памяти в ГБ?");
    let from: usize = args.get(3).and_then(|s| s.parse().ok()).unwrap_or(1);
    let to: usize = args.get(4).and_then(|s| s.parse().ok()).unwrap_or(usize::MAX);
    let flops: Vec<String> = std::fs::read_to_string("../flops.txt").expect("нет ../flops.txt")
        .lines().map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect();
    let kinds: Vec<Kind> = std::fs::read_to_string("../solver_kinds.txt").expect("нет ../solver_kinds.txt").lines().map(|l| {
        let f: Vec<&str> = l.trim_end().split('\t').collect();
        Kind { name: f[0].into(), oop: f[1].into(), ip: f[2].into(), pot: f[3].parse().unwrap(), stack: f[4].parse().unwrap() }
    }).collect();
    for w in &want { assert!(kinds.iter().any(|k| k.name == *w), "неизвестный тип {}", w); }
    std::fs::create_dir_all("../library-v2").unwrap();

    let t_all = Instant::now();
    for (i, flop) in flops.iter().enumerate() {
        let n = i + 1;
        if n < from || n > to { continue; }
        for k in kinds.iter().filter(|k| want.contains(&k.name.as_str())) {
            let path = format!("../library-v2/{}_{}.json", flop, k.name);
            if std::path::Path::new(&path).exists() { continue; }
            let t0 = Instant::now();
            match solve_one(flop, k, max_gb) {
                Ok((json, mem, expl, set)) => {
                    // сначала во временный файл: прерванный прогон не оставит половину файла
                    std::fs::write(format!("{}.tmp", path), json).unwrap();
                    std::fs::rename(format!("{}.tmp", path), &path).unwrap();
                    println!("[{}/{}] {} {}: {:.0} c, {:.1} ГБ, экспл. {:.2}%, набор {} ({}), всего {:.0} мин",
                        n, flops.len(), flop, k.name, t0.elapsed().as_secs_f64(), mem, expl, set + 1, SIZES[set][0], t_all.elapsed().as_secs_f64() / 60.0);
                }
                Err(e) => println!("[{}/{}] {} {}: ОШИБКА {}", n, flops.len(), flop, k.name, e),
            }
        }
    }
    println!("== ГОТОВО за {:.0} мин", t_all.elapsed().as_secs_f64() / 60.0);
}

fn build(flop: &str, k: &Kind, z: &[&str; 5]) -> Result<PostFlopGame, String> {
    let o = |s: &str, r: &str| BetSizeOptions::try_from((s, r));
    let (f, t, r) = (o(z[0], z[1])?, o(z[2], z[3])?, o(z[4], "")?);
    let card_config = CardConfig {
        range: [k.oop.parse()?, k.ip.parse()?],
        flop: flop_from_str(flop)?,
        turn: NOT_DEALT,
        river: NOT_DEALT,
    };
    let tree_config = TreeConfig {
        initial_state: BoardState::Flop,
        starting_pot: k.pot,
        effective_stack: k.stack,
        rake_rate: 0.0,
        rake_cap: 0.0,
        flop_bet_sizes: [f.clone(), f],
        turn_bet_sizes: [t.clone(), t],
        river_bet_sizes: [r.clone(), r],
        turn_donk_sizes: None,
        river_donk_sizes: None,
        add_allin_threshold: 1.5,
        force_allin_threshold: 0.15,
        merging_threshold: 0.1,
    };
    PostFlopGame::with_config(card_config, ActionTree::new(tree_config)?)
}

fn solve_one(flop: &str, k: &Kind, max_gb: f64) -> Result<(String, f64, f32, usize), String> {
    let t0 = Instant::now();
    let gb = |x: u64| x as f64 / 1073741824.0;
    let mut found = None;
    for (i, z) in SIZES.iter().enumerate() {
        let g = build(flop, k, z)?;
        let (m, mc) = g.memory_usage();
        if gb(m) <= max_gb { found = Some((g, i, gb(m), false)); break; }
        if gb(mc) <= max_gb { found = Some((g, i, gb(mc), true)); break; }
    }
    let (mut game, set, mem, compress) = found.ok_or("не хватает памяти даже на самый простой набор ставок")?;
    game.allocate_memory(compress);
    let (pot, stack) = (k.pot, k.stack);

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
    write!(j, "{{\"flop\":\"{}\",\"kind\":\"{}\",\"pot\":{},\"stack\":{},\"expl\":{:.3},\"sec\":{:.0},\"set\":{},\"hands\":[",
        flop, k.name, pot, stack, 100.0 * expl / pot as f32, t0.elapsed().as_secs_f64(), set + 1).unwrap();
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
    Ok((j, mem, 100.0 * expl / pot as f32, set))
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
