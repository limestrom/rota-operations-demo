import { readFile, writeFile } from 'node:fs/promises';

const workerPath = new URL('../worker/index.js', import.meta.url);
const uiPath = new URL('../worker/ui.html', import.meta.url);
const workPath = new URL('../worker/work.html', import.meta.url);
const [worker, html, workHtml, transferModel, transferImport, transferBook, transferImportUi, transferApi, transferUi, monthlyModel, monthlyApi, monthlyUi, confirmModel, confirmApi, confirmUi, calModel, calApi, calUi, handoverModel, handoverApi, handoverUi, fieldModel, fieldApi, fieldUi, teamApi, teamHtml, docsModel, docsApi, docsHtml, gxModel, gxApi, gxHtml, finModel, finApi, finHtml, feedbackApi, feedbackHtml, assistantApi, assistantHtml, personalApi, personalHtml, installApi, installHtml, icon180, icon192, icon512, historyApi, historyHtml, serverTail, groupExcelHtml, groupExcelClient, contractsApi, contractsHtml, regionHtml, regionClient] = await Promise.all([
  readFile(workerPath, 'utf8'),
  readFile(uiPath, 'utf8'),
  readFile(workPath, 'utf8'),
  readFile(new URL('../worker/transfer-model.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/transfer-import-model.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/transfer-workbook.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/transfer-import-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/transfer-api.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/transfer-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/monthly-model.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/monthly-api.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/monthly-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/confirmations-model.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/confirmations-api.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/confirmations-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/calendars-model.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/calendars-api.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/calendars-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/handover-model.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/handover-api.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/handover-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/field-model.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/field-api.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/field-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/team-api.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/team.html', import.meta.url), 'utf8'),
  readFile(new URL('../worker/docs-model.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/docs-api.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/docs.html', import.meta.url), 'utf8'),
  readFile(new URL('../worker/group-import-model.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/group-import-api.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/group-import.html', import.meta.url), 'utf8'),
  readFile(new URL('../worker/finance-model.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/finance-api.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/finance.html', import.meta.url), 'utf8'),
  readFile(new URL('../worker/feedback-api.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/feedback.html', import.meta.url), 'utf8'),
  readFile(new URL('../worker/assistant-api.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/assistant.html', import.meta.url), 'utf8'),
  readFile(new URL('../worker/personal-tools-api.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/personal-tools.html', import.meta.url), 'utf8'),
  readFile(new URL('../worker/mobile-install.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/mobile-install.html', import.meta.url), 'utf8'),
  readFile(new URL('../worker/install-icons/180.png', import.meta.url)),
  readFile(new URL('../worker/install-icons/192.png', import.meta.url)),
  readFile(new URL('../worker/install-icons/512.png', import.meta.url)),
  readFile(new URL('../worker/operation-history.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/operation-history.html', import.meta.url), 'utf8'),
  readFile(new URL('../worker/server-tail.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/group-program-excel.html', import.meta.url), 'utf8'),
  readFile(new URL('../worker/group-program-excel.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/contracts-api.js', import.meta.url), 'utf8'),
  readFile(new URL('../worker/contracts.html', import.meta.url), 'utf8'),
  readFile(new URL('../worker/region-excel.html', import.meta.url), 'utf8'),
  readFile(new URL('../worker/region-excel.js', import.meta.url), 'utf8'),
]);
const [groupsModel,groupsApi,groupsHtml,groupsOperations]=await Promise.all([
  readFile(new URL('../worker/groups-model.js',import.meta.url),'utf8'),
  readFile(new URL('../worker/groups-api.js',import.meta.url),'utf8'),
  readFile(new URL('../worker/groups.html',import.meta.url),'utf8'),
  readFile(new URL('../worker/groups-operations.js',import.meta.url),'utf8')
]);
const start = worker.indexOf('const WORK_HTML =');
const end = worker.indexOf('\nexport default ', start);
const work = workHtml.match(/^([\s\S]*)<script>([\s\S]*)<\/script>\s*$/);
if (start < 0 || end < 0 || !work) throw new Error('UI blocks not found');
const [centre,style,land]=await Promise.all(['centre.js','centre.css','land.html'].map(f=>readFile(new URL('../worker/'+f,import.meta.url),'utf8')));
const [referenceHtml,referenceJs]=await Promise.all(['reference-dashboard.html','reference-dashboard.js'].map(f=>readFile(new URL('../worker/'+f,import.meta.url),'utf8')));
const [regionDesignHtml,regionDesignJs,regionDesignCss]=await Promise.all(['region-design.html','region-design.js','region-design.css'].map(f=>readFile(new URL('../worker/'+f,import.meta.url),'utf8')));
const transferDesign=await readFile(new URL('../worker/transfer-design.css',import.meta.url),'utf8');
const [fleetCss,fleetHtml,fleetUi,fleetApi,fleetViews]=await Promise.all(['fleet-design.css','fleet.html','fleet-ui.js','fleet-api.js','fleet-views.js'].map(f=>readFile(new URL('../worker/'+f,import.meta.url),'utf8')));
const [svcModel,svcApi,svcUi]=await Promise.all(['services-model.js','services-api.js','services-ui.js'].map(f=>readFile(new URL('../worker/'+f,import.meta.url),'utf8')));
const [accModel,accApi,accHtml]=await Promise.all(['accounting-model.js','accounting-api.js','accounting.html'].map(f=>readFile(new URL('../worker/'+f,import.meta.url),'utf8')));
const settingsWorkspace=await readFile(new URL('../worker/settings-workspace.js',import.meta.url),'utf8');
const settingsPreferences=await readFile(new URL('../worker/preferences-settings.js',import.meta.url),'utf8');
const integrated = html
  .replace('/* SETTINGS_WORKSPACE_CLIENT */',()=>settingsWorkspace+'\n'+settingsPreferences)
  .replace('/* FLEET_STYLE */',()=>fleetCss)
  .replace('<!-- FLEET_LAYOUT -->',()=>fleetHtml)
  .replace('/* FLEET_CLIENT */',()=>fleetUi.replace('/* FLEET_VIEWS */',()=>fleetViews))
  .replace('/* TRANSFER_DESIGN_STYLE */',()=>transferDesign)
  .replace('<!-- REGION_DESIGN -->',()=>'<style>'+regionDesignCss+'</style>'+regionDesignHtml)
  .replace('<!-- REFERENCE_DASHBOARD -->',()=>referenceHtml)
  .replace('/* REFERENCE_CLIENT */',()=>referenceJs)
  .replace('/* CENTRE_JS */',()=>centre).replace('/* CENTRE_STYLE */',()=>style).replace('<!-- LAND -->',()=>land)
  .replace('/* TRANSFER_IMPORT_CLIENT */', () => transferImport + '\n' + transferBook + '\n' + transferImportUi)
  .replace('/* FIELD_CLIENT */', () => fieldModel + "\n" + fieldUi)
  .replace('/* HANDOVER_CLIENT */', () => handoverModel + '\n' + handoverUi)
  .replace('/* CALENDAR_CLIENT */', () => calModel + '\n' + calUi + '\n' + regionDesignJs)
  .replace('/* CONFIRM_CLIENT */', () => confirmModel + '\n' + confirmUi)
  .replace('/* MONTHLY_CLIENT */', () => monthlyModel + '\n' + monthlyUi)
  .replace('/* TRANSFER_CLIENT */', () => transferModel + '\n' + transferUi)
  .replace('<template id="projectTemplate"></template>', () => '<template id="projectTemplate">' + work[1] + '</template>')
  .replace('/* PROJECT_SCRIPT */', () => 'function initializeProjects(root){\n' + work[2] + '\n}');
const prefix = worker.slice(0, start).replace(/(\/\* TRANSFER_SERVER \*\/)[\s\S]*$/, () => '/* TRANSFER_SERVER */\n' + transferModel + '\n' + transferImport + '\n' + transferApi + '\n' + monthlyModel + '\n' + monthlyApi + '\n' + confirmModel + '\n' + confirmApi + '\n' + calModel + '\n' + calApi + '\n' + handoverModel + '\n' + handoverApi + '\n' + fieldModel + '\n' + fieldApi + '\n' + teamApi + '\n' + docsModel + '\n' + docsApi + '\n' + gxModel + '\n' + gxApi + '\n' + finModel + '\n' + finApi + '\n' + accModel + '\n' + accApi + '\n' + svcModel + '\n' + svcApi + '\n' + feedbackApi + '\n' + assistantApi + '\n' + personalApi + '\n' + installApi + '\n' + historyApi + '\n' + groupsModel + '\n' + groupsApi + '\n' + fleetApi + '\n' + contractsApi + '\n');
const next = prefix + "const WORK_HTML = '';\nconst HTML = " + JSON.stringify(integrated) + ';\nconst TEAM_HTML = ' + JSON.stringify(teamHtml) + ';\nconst DOCS_HTML = ' + JSON.stringify(docsHtml.replace('/* DOCS_CLIENT */', () => docsModel + '\n' + transferBook)) + ';\nconst GROUP_IMPORT_HTML = ' + JSON.stringify(gxHtml.replace('/* GX_CLIENT */', () => docsModel + '\n' + transferModel + '\n' + transferImport + '\n' + transferBook + '\n' + gxModel)) + ';\n';
const fin = 'const FINANCE_HTML = ' + JSON.stringify(finHtml.replace('/* FIN_CLIENT */', () => docsModel + '\n' + transferModel + '\n' + transferImport + '\n' + gxModel + '\n' + finModel)) + ';\n';
const accounting = 'const ACCOUNTING_HTML = ' + JSON.stringify(accHtml.replace('/* ACC_CLIENT */', () => docsModel + '\n' + transferBook + '\n' + accModel + '\n' + svcModel)) + ';\n';
const groupExcel = 'const GROUP_EXCEL_HTML = ' + JSON.stringify(groupExcelHtml.replace('/* GP_CLIENT */',()=>transferImport+'\n'+transferBook+'\n'+groupExcelClient)) + ';\n';
const contracts = 'const CONTRACTS_HTML = ' + JSON.stringify(contractsHtml) + ';\n';
const regionExcel = 'const REGION_EXCEL_HTML = ' + JSON.stringify(regionHtml.replace('/* REGION_CLIENT */',()=>transferModel+'\n'+transferImport+'\n'+transferBook+'\n'+regionClient)) + ';\n';
const [workspaceList,workspaceModel,workspaceClient]=await Promise.all(['groups-workspace-list.html','groups-workspace-model.js','groups-workspace.js'].map(f=>readFile(new URL('../worker/'+f,import.meta.url),'utf8')));
const finalGroupsHtml = groupsHtml.replace('<!-- GROUPS_WORKSPACE_LIST -->',()=>workspaceList).replace('/* GROUPS_WORKBOOK */',()=>transferBook).replace('/* GROUPS_WORKSPACE_CLIENT */',()=>workspaceModel+'\n'+workspaceClient).replace('/* GROUPS_OPERATIONS_CLIENT */',()=>groupsOperations).replace('/* GROUPS_SERVICES_CLIENT */',()=>docsModel+'\n'+accModel+'\n'+svcModel+'\n'+svcUi).replace(/\$\(/g,'byId(').replace(/\bconst \$=/g,'const byId=');
await writeFile(workerPath, next + fin + accounting + groupExcel + contracts + regionExcel + 'const FEEDBACK_HTML = ' + JSON.stringify(feedbackHtml) + ';\nconst ASSISTANT_HTML = ' + JSON.stringify(assistantHtml) + ';\nconst PERSONAL_TOOLS_HTML = ' + JSON.stringify(personalHtml) + ';\nconst INSTALL_HTML = ' + JSON.stringify(installHtml) + ';\nconst INSTALL_ICONS = ' + JSON.stringify({'/rota-icon-180.png':icon180.toString('base64'),'/rota-icon-192.png':icon192.toString('base64'),'/rota-icon-512.png':icon512.toString('base64')}) + ';\n' + 'const OPERATION_HISTORY_HTML = ' + JSON.stringify(historyHtml) + ';\n' + 'const GROUPS_HTML = ' + JSON.stringify(finalGroupsHtml) + ';\n' + serverTail.replace('/* TRANSFER_SERVER */', '/* TRANSFER_SERVER */\n'+contractsApi), 'utf8');
