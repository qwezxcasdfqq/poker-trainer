#!/bin/bash
# Собирает сайт (приложение + исходники солвера) в папку site/ и выкладывает на GitHub Pages.
# Запуск: bash ~/клод/покер/publish.sh ["описание изменений"]
set -e
cd "$(dirname "$0")"
GH="$(command -v gh || echo "$(pwd)/tools/gh/gh")"
MSG="${1:-Обновление}"
bash sync_app.sh

mkdir -p site
rsync -a --delete --exclude ".git" --exclude ".DS_Store" --exclude "source" poker-trainer/ site/
# Исходники (требование лицензии AGPL-3.0: код солвера и наша обёртка открыты)
mkdir -p site/source/solver-wasm/src site/source/solver-wasm/.cargo site/source/tools
cp solver-wasm/Cargo.toml site/source/solver-wasm/
cp solver-wasm/src/lib.rs site/source/solver-wasm/src/
cp solver-wasm/.cargo/config.toml site/source/solver-wasm/.cargo/
cp make_ranges.js make_kinds.js make_flops.js run_library.sh sync_app.sh publish.sh site/source/tools/
cp postflop-solver/examples/flop_lib.rs postflop-solver/examples/hu_bench.rs site/source/tools/
cp postflop-solver/LICENSE site/LICENSE
# Telegram долго держит старые файлы в кэше: добавляем версию к адресам скриптов и стилей
V=$(date +%s)
sed -i.bak -E "s/(src|href)=\"([a-z]+\.(js|css))\"/\1=\"\2?v=$V\"/g" site/index.html
rm -f site/index.html.bak
cp SOURCE.md site/source/README.md

cd site
if [ ! -d .git ]; then
  git init -q -b main
  git config user.name "qwezxcasdfqq"
  git config user.email "365283405+qwezxcasdfqq@users.noreply.github.com"
fi
git config http.postBuffer 524288000
git add -A
git commit -q -m "$MSG" || echo "Изменений нет"
if ! git remote | grep -q origin; then
  "$GH" auth setup-git
  "$GH" repo create poker-trainer --public --source . --push --description "HU GTO тренер: Telegram Mini App"
  OWNER=$("$GH" api user -q .login)
  "$GH" api -X POST "repos/$OWNER/poker-trainer/pages" -f "source[branch]=main" -f "source[path]=/" > /dev/null
  echo "Адрес: https://$OWNER.github.io/poker-trainer/"
else
  "$GH" auth setup-git >/dev/null 2>&1 || true
  git push -q origin main
fi
echo "== Выложено"
