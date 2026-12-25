#!/bin/bash
# Расчёт библиотеки флопов (300 флопов из flops.txt) с тремя размерами ставок.
# Запуск:  bash run_library.sh [типы банков] [лимит памяти, ГБ]
# Например: bash run_library.sh 6srp,srp,3bp,40srp 12
# Лимит ставь на 3-4 ГБ меньше, чем памяти в компьютере. Чем он больше, тем богаче набор ставок.
# Можно прервать (Ctrl+C) и запустить снова — посчитанные флопы пропускаются. Результат — папка library-v2.
cd "$(dirname "$0")"
KINDS="${1:-6srp,6-3bp,srp,3bp,40srp}"
GB="${2:-6}"
[ -f "$HOME/.cargo/env" ] && source "$HOME/.cargo/env"
export RUSTFLAGS="--cap-lints=warn"
node make_kinds.js || exit 1
[ -f flops.txt ] || node make_flops.js 300
cd postflop-solver
cargo build --release --example flop_lib || exit 1
RUN="target/release/examples/flop_lib"
command -v caffeinate >/dev/null && RUN="caffeinate -i $RUN" # Мак не уснёт, пока идёт расчёт
$RUN "$KINDS" "$GB" 2>&1 | tee -a ../library-log.txt
cd .. && bash sync_app.sh
