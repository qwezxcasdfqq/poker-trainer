#!/bin/bash
# Расчёт библиотеки флопов по списку flops.txt (сейчас 300 флопов × обычный и 3-бет банк, ~6–7 часов).
# Запуск:  bash ~/клод/покер/run_library.sh
# Можно прервать и запустить снова — посчитанные флопы пропускаются.
# Мак не уснёт, пока идёт расчёт (caffeinate), но крышку ноутбука не закрывайте.
# Каждые 5 минут новые флопы сами добавляются в приложение (sync_app.sh).
cd "$(dirname "$0")"
source "$HOME/.cargo/env"
export RUSTFLAGS="--cap-lints=warn"
node make_ranges.js > /dev/null
[ -f flops.txt ] || node make_flops.js 300
cd postflop-solver
cargo build --release --example flop_lib 2>&1 | grep -E "^error|Finished"
cd ..
( while sleep 300; do bash sync_app.sh > /dev/null; done ) &
SYNC=$!
trap 'kill $SYNC 2>/dev/null' EXIT
cd postflop-solver
caffeinate -i target/release/examples/flop_lib both 2>&1 | tee -a ../library-log.txt
cd .. && bash sync_app.sh
