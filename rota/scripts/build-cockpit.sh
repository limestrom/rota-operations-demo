#!/usr/bin/env bash
set -euo pipefail
project=$(cd "$(dirname "$0")/.." && pwd)
if [ ! -x "$project/cockpit/node_modules/.bin/esbuild" ]; then
  (cd "$project/cockpit"; npm_config_cache="${npm_config_cache:-/tmp/rota-npm-cache}" npm ci --ignore-scripts --no-audit --no-fund)
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$project/cockpit"
./node_modules/.bin/esbuild src/web/main.tsx --bundle --format=esm --platform=browser --jsx=automatic --minify --charset=utf8 --outfile="$tmp/rota.js"
sed 's|src="/src/web/main.tsx"|src="/rota-cockpit/assets/rota.js"|; s|</head>|<link rel="stylesheet" href="/rota-cockpit/assets/rota.css" /><link rel="manifest" href="/rota.webmanifest" crossorigin="use-credentials" /><link rel="apple-touch-icon" href="/rota-icon-180.png" /></head>|' index.html >"$tmp/rota.html"
node --input-type=module - "$tmp" "$project/dist/server/index.js" <<'NODE'
import {readFileSync,appendFileSync} from 'node:fs';
const cockpitCSS=readFileSync('src/web/styles.css','utf8');
const shellCSS=readFileSync('src/web/shell.css','utf8');
const tokens=cockpitCSS.slice(0,cockpitCSS.indexOf('\n* {'));
const header=cockpitCSS.slice(cockpitCSS.indexOf('.floating-header-wrap {'),cockpitCSS.indexOf('/* =========================================================\n   Main Container'));
const nav=readFileSync('src/web/navigation.js','utf8').replace(/^export /gm,'');
const view=readFileSync('../worker/unified-ui.js','utf8');
const unifiedCSS=tokens+'\n'+header+'\n'+readFileSync('../worker/unified-ui.css','utf8')+'\n'+readFileSync('../worker/reference-dashboard.css','utf8')+'\n'+readFileSync('../worker/groups-workspace.css','utf8')+'\n'+readFileSync('../worker/group-editor-theme.css','utf8')+'\n'+shellCSS;
const tabs=nav.slice(nav.indexOf('const rotaDashboardTabs'));
const messages='const ROTA_INTERFACE_MESSAGES='+JSON.stringify(JSON.parse(readFileSync('../worker/interface-messages.json','utf8')))+';\n';
const unifiedJS=messages+tabs+'\n'+readFileSync('../worker/device-preferences.js','utf8')+'\n'+readFileSync('../worker/unified-client.js','utf8')+'\n'+readFileSync('../worker/route-client.js','utf8')+'\n'+readFileSync('../worker/interface-language.js','utf8');
const [folder,bundle]=process.argv.slice(2);
const assets={COCKPIT_JS:'rota.js',COCKPIT_CSS:'rota.css',COCKPIT_HTML:'rota.html'};
const contents=Object.entries(assets).map(([key,file])=>'const '+key+'='+JSON.stringify(readFileSync(folder+'/'+file,'utf8'))+';').join('\n');
const unified='const ROTA_LANDSCAPE='+JSON.stringify(readFileSync('public/rota-kapadokya.webp').toString('base64'))+';\nconst UNIFIED_CSS='+JSON.stringify(unifiedCSS)+';\nconst UNIFIED_JS='+JSON.stringify(unifiedJS)+';\n';
const http="function cockpitStatic(body,type){return new Response(body,{headers:{'Content-Type':type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})}";
appendFileSync(bundle,'\n'+contents+'\n'+http+'\n'+readFileSync('bridge.js','utf8')+'\n'+unified+messages+nav+'\n'+view+'\n');
NODE
