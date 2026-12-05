// Замер солвера на диапазонах тренажёра (100bb, флоп Kh7d2c).
// Запуск: cargo run --release --example hu_bench -- <номер_варианта|all>
use postflop_solver::*;
use std::time::Instant;

const LIMIT_GB: f64 = 5.0;

struct Case {
    name: &'static str,
    three_bet: bool,
    state: BoardState,
    flop: &'static str,
    turn: &'static str,
    river: &'static str,
    flop_sizes: &'static str,
    later_sizes: &'static str,
    later_raise: &'static str,
}

fn main() {
    let arg = std::env::args().nth(1).unwrap_or("all".into());
    let txt = std::fs::read_to_string("../solver_ranges.txt").expect("нет ../solver_ranges.txt");
    let r: Vec<&str> = txt.lines().collect();

    let cases = [
        Case { name: "1. SRP ривер (33/75%)", three_bet: false, state: BoardState::River,
               flop: "Kh7d2c", turn: "5s", river: "9h", flop_sizes: "33%", later_sizes: "33%, 75%", later_raise: "2.5x" },
        Case { name: "2. SRP тёрн+ривер (33/75%)", three_bet: false, state: BoardState::Turn,
               flop: "Kh7d2c", turn: "5s", river: "", flop_sizes: "33%", later_sizes: "33%, 75%", later_raise: "2.5x" },
        Case { name: "3. SRP тёрн+ривер (1 размер 75%)", three_bet: false, state: BoardState::Turn,
               flop: "Kh7d2c", turn: "5s", river: "", flop_sizes: "33%", later_sizes: "75%", later_raise: "2.5x" },
        Case { name: "4. 3-бет флоп (1 размер)", three_bet: true, state: BoardState::Flop,
               flop: "Kh7d2c", turn: "", river: "", flop_sizes: "33%", later_sizes: "75%", later_raise: "2.5x" },
        Case { name: "5. SRP флоп (1 размер)", three_bet: false, state: BoardState::Flop,
               flop: "Kh7d2c", turn: "", river: "", flop_sizes: "33%", later_sizes: "75%", later_raise: "2.5x" },
        Case { name: "6. SRP флоп (2 размера)", three_bet: false, state: BoardState::Flop,
               flop: "Kh7d2c", turn: "", river: "", flop_sizes: "33%, 75%", later_sizes: "50%, 100%", later_raise: "2.5x" },
        Case { name: "7. SRP флоп (1 размер, на тёрне/ривере без рейзов)", three_bet: false, state: BoardState::Flop,
               flop: "Kh7d2c", turn: "", river: "", flop_sizes: "33%", later_sizes: "75%", later_raise: "" },
        Case { name: "8. SRP флоп (флоп 33%, тёрн/ривер 50/100%, без рейзов)", three_bet: false, state: BoardState::Flop,
               flop: "Kh7d2c", turn: "", river: "", flop_sizes: "33%", later_sizes: "50%, 100%", later_raise: "" },
    ];

    for (i, c) in cases.iter().enumerate() {
        if arg != "all" && arg != (i + 1).to_string() {
            continue;
        }
        run(c, &r);
    }
}

fn run(c: &Case, r: &[&str]) {
    println!("\n=== {}", c.name);
    let (oop, ip, pot, stack) = if c.three_bet {
        (r[2], r[3], 200, 900) // в 0.1bb: банк 20bb, стек 90bb
    } else {
        (r[0], r[1], 50, 975) // банк 5bb, стек 97.5bb
    };
    let card = |s: &str| if s.is_empty() { NOT_DEALT } else { card_from_str(s).unwrap() };
    let card_config = CardConfig {
        range: [oop.parse().unwrap(), ip.parse().unwrap()],
        flop: flop_from_str(c.flop).unwrap(),
        turn: card(c.turn),
        river: card(c.river),
    };
    let fs = BetSizeOptions::try_from((c.flop_sizes, "3x")).unwrap();
    let ls = BetSizeOptions::try_from((c.later_sizes, c.later_raise)).unwrap();
    let tree_config = TreeConfig {
        initial_state: c.state,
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
    let tree = ActionTree::new(tree_config).unwrap();
    let mut game = PostFlopGame::with_config(card_config, tree).unwrap();
    let (m, mc) = game.memory_usage();
    let gb = |x: u64| x as f64 / 1073741824.0;
    println!("Память: {:.2} ГБ (float), {:.2} ГБ (сжатая)", gb(m), gb(mc));
    let compress = gb(m) > 2.5;
    if gb(if compress { mc } else { m }) > LIMIT_GB {
        println!("ПРОПУСК: больше {} ГБ", LIMIT_GB);
        return;
    }
    game.allocate_memory(compress);
    println!("Сжатие: {}, построение: {:.1} c", if compress { "да" } else { "нет" }, t0.elapsed().as_secs_f64());

    let t1 = Instant::now();
    let target = pot as f32 * 0.005; // 0.5% банка
    let mut expl = f32::MAX;
    let mut iters = 0;
    for i in 0..1000 {
        solve_step(&game, i);
        iters = i + 1;
        if iters % 10 == 0 {
            expl = compute_exploitability(&game);
            if expl <= target {
                break;
            }
        }
    }
    finalize(&mut game);
    println!(
        "Решено: {:.1} c, итераций {}, эксплуатируемость {:.2}% банка",
        t1.elapsed().as_secs_f64(), iters, 100.0 * expl / pot as f32
    );

    // Стратегия OOP в корне (усреднённая по диапазону)
    game.cache_normalized_weights();
    let acts = game.available_actions();
    let strat = game.strategy();
    let w = game.normalized_weights(game.current_player());
    let n = w.len();
    let tot: f32 = w.iter().sum();
    let mix: Vec<String> = acts.iter().enumerate().map(|(a, act)| {
        let f: f32 = (0..n).map(|h| strat[a * n + h] * w[h]).sum::<f32>() / tot;
        format!("{:?} {:.0}%", act, 100.0 * f)
    }).collect();
    println!("Корень (OOP): {}", mix.join(", "));

    // Размер файла для библиотеки: только флоп-уровень
    if c.state == BoardState::Flop {
        game.set_target_storage_mode(BoardState::Flop).unwrap();
        let path = format!("../bench_{}.bin", if c.three_bet { "3bp" } else { "srp" });
        save_data_to_file(&game, "", &path, None).unwrap();
        let sz = std::fs::metadata(&path).unwrap().len();
        println!("Файл (только флоп): {:.2} МБ", sz as f64 / 1048576.0);
    }
}
