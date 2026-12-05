# Исходный код

Приложение использует солвер **postflop-solver** (© Wataru Inariba, лицензия AGPL-3.0):
https://github.com/b-inary/postflop-solver — без изменений в коде, собран в WebAssembly.
Для сборки на Rust 2026 закреплены версии: `cargo update -p bincode --precise 2.0.0-rc.3`,
`cargo update -p bincode_derive --precise 2.0.0-rc.3`.

Всё приложение распространяется под той же лицензией AGPL-3.0 (файл LICENSE в корне).

## Что здесь
- `solver-wasm/` — обёртка солвера для браузера (`src/lib.rs`). Сборка:
  положить рядом папку `postflop-solver`, затем
  `wasm-pack build --release --target web --out-dir pkg --no-typescript`.
- `tools/flop_lib.rs` — генератор библиотеки флопов (пример для postflop-solver, класть в `examples/`).
- `tools/make_ranges.js`, `tools/make_flops.js` — диапазоны из чартов и выбор флопов.
- `tools/run_library.sh`, `tools/sync_app.sh`, `tools/publish.sh` — расчёт, сборка и публикация.

Код самого приложения (`index.html`, `app.js`, `postflop.js`, `ranges.js`, `style.css`, `solver/worker.js`) лежит в корне сайта.
