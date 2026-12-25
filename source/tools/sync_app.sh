#!/bin/bash
# Копирует в приложение солвер (WASM) и посчитанную библиотеку флопов, обновляет library/index.json
cd "$(dirname "$0")"
mkdir -p poker-trainer/solver/pkg poker-trainer/library
cp solver-wasm/www/pkg/solver_wasm.js solver-wasm/www/pkg/solver_wasm_bg.wasm poker-trainer/solver/pkg/
cp library/*.json poker-trainer/library/ 2>/dev/null
# library-v2 — новые расчёты (больше размеров ставок), они заменяют старые файлы с тем же именем
cp library-v2/*.json poker-trainer/library/ 2>/dev/null
node -e '
const fs=require("fs"); const f=fs.readdirSync("poker-trainer/library").filter(x=>/_[0-9a-z-]+\.json$/.test(x));
const idx={}; for(const x of f){const [fl,k]=x.replace(".json","").split("_"); (idx[k]=idx[k]||[]).push(fl);}
const count=Object.entries(idx).map(([k,l])=>k+" "+l.length).join(", "); idx.v=Date.now(); // v — чтобы телефон не брал старые файлы из кэша
fs.writeFileSync("poker-trainer/library/index.json",JSON.stringify(idx));
console.log("Флопов в приложении: "+count);'
