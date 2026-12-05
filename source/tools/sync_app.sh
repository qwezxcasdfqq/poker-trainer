#!/bin/bash
# Копирует в приложение солвер (WASM) и посчитанную библиотеку флопов, обновляет library/index.json
cd "$(dirname "$0")"
mkdir -p poker-trainer/solver/pkg poker-trainer/library
cp solver-wasm/www/pkg/solver_wasm.js solver-wasm/www/pkg/solver_wasm_bg.wasm poker-trainer/solver/pkg/
cp library/*.json poker-trainer/library/ 2>/dev/null
node -e '
const fs=require("fs"); const f=fs.readdirSync("poker-trainer/library").filter(x=>/_(srp|3bp)\.json$/.test(x));
const idx={srp:[],"3bp":[]}; for(const x of f){const [fl,k]=x.replace(".json","").split("_"); idx[k].push(fl);}
fs.writeFileSync("poker-trainer/library/index.json",JSON.stringify(idx));
console.log("Флопов в приложении: обычный банк",idx.srp.length,", 3-бет",idx["3bp"].length);'
