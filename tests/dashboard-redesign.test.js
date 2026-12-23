const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const test=require('node:test');

const dashboard=require('../scripts/dashboard-source')();
const dashboardLogic=fs.readFileSync(path.join(__dirname,'../public/js/dashboard/02-dashboard.js'),'utf8');
const dashboardLifecycle=fs.readFileSync(path.join(__dirname,'../public/js/dashboard/16-dashboard.js'),'utf8');
const assessmentHub=fs.readFileSync(path.join(__dirname,'../public/js/dashboard/12-dashboard.js'),'utf8');
const approvedDashboard=fs.readFileSync(path.join(__dirname,'../public/js/zelimu-approved-dashboard.js'),'utf8');
const dashboardStartup=fs.readFileSync(path.join(__dirname,'../public/js/zelimu-gold-theme.js'),'utf8');
const peopleRoutes=fs.readFileSync(path.join(__dirname,'../backend/routes/people.js'),'utf8');
const assessmentRoutes=fs.readFileSync(path.join(__dirname,'../backend/routes/assessments.js'),'utf8');
const financeRoutes=fs.readFileSync(path.join(__dirname,'../backend/routes/finance.js'),'utf8');
const portalStyles=fs.readFileSync(path.join(__dirname,'../public/css/zelimu-approved-dashboard.css'),'utf8');
const lateModuleStyles=fs.readFileSync(path.join(__dirname,'../public/css/dashboard/16-zaV5Styles.css'),'utf8');
const appStyles=fs.readFileSync(path.join(__dirname,'../public/css/app.css'),'utf8');
const feesStyles=fs.readFileSync(path.join(__dirname,'../public/css/zelimu-fees-workspace.css'),'utf8');

test('the approved portal stylesheet follows dashboard and module-specific styles',()=>{
  const moduleStyles=dashboard.indexOf('/css/assessment-hub.css');
  const portalStyle=dashboard.indexOf('/css/zelimu-approved-dashboard.css');
  const modernStyle=dashboard.indexOf('/css/zelimu-dashboard-modern.css');
  const lastModuleStyle=dashboard.indexOf('/css/dashboard/16-zaV5Styles.css');
  const startupScript=dashboard.indexOf('<script defer src="/js/zelimu-gold-theme.js');

  assert.notEqual(moduleStyles,-1,'Assessment module stylesheet must be present.');
  assert.notEqual(portalStyle,-1,'Approved portal stylesheet must be present.');
  assert.notEqual(startupScript,-1,'Dashboard startup script must be present.');
  assert.ok(portalStyle>moduleStyles,'Shared portal styles must load after module-specific styles.');
  assert.ok(lastModuleStyle>moduleStyles,'Late module styles must load before approved dashboard styles.');
  assert.ok(portalStyle>lastModuleStyle,'Approved dashboard styles must follow all module styles.');
  assert.ok(modernStyle>portalStyle,'Modern dashboard presentation must load after approved dashboard styles.');
  assert.ok(modernStyle>lastModuleStyle,'Modern dashboard presentation must load after all earlier themes.');
  assert.doesNotMatch(lateModuleStyles,/(?:^|\})\s*\.z7(?:\s|[{,])/,'Legacy dashboard theme rules must not compete with the modern layer.');
  assert.ok(portalStyle<startupScript,'Shared portal styles must load before dashboard scripts run.');
  const modernStyles=fs.readFileSync(path.join(__dirname,'../public/css/zelimu-dashboard-modern.css'),'utf8');
  assert.match(modernStyles,/body:has\(\.z7-teacher-view\) \.z7-teacher-view \.z7-teacher-guide/);
});

test('communication recipient fields respect hidden state and the send action stays prominent',()=>{
  assert.match(dashboard,/#pm24Data\.cm-workspace>\.cm-compose-panel\{overflow-x:hidden;overflow-y:auto\}/);
  assert.match(dashboard,/\.cm-compose-panel \[data-cm-target\]\[hidden\]\{display:none!important\}/);
  assert.match(dashboard,/\.cm-compose-panel \.actions \.btn\{width:100%;min-height:48px/);
});

test('opening Communication scrolls to the module and exposes manual SMS sending',()=>{
  assert.match(dashboard,/if\(isCommunication\)panel\?\.scrollIntoView\(\{behavior:'auto',block:'start'\}\)/);
  assert.match(dashboard,/id="cmManualSmsOpen"[^>]*>SEND SMS TO ANY NUMBER/);
  assert.match(dashboard,/\$\('cmManualSmsOpen'\)\.onclick=async\(\)=>\{\s*\$\('cmRecipient'\)\.value='manual'/);
});

test('module workspaces are mounted outside the hidden legacy bridge',()=>{
  assert.match(dashboard,/const commandCentre=main\.querySelector\(':scope > \.zelimu-command-v1'\);[\s\S]*?commandCentre\.insertAdjacentElement\('afterend',display\)/);
});

test('opening modules jumps to the complete workspace without smooth-scroll delay',()=>{
  assert.match(dashboard,/#zelimuWorkspaceDisplay>\.nav-managed-section\.nav-active\{display:block!important;max-height:none;min-height:calc\(100dvh - 120px\);overflow:visible/);
  assert.match(dashboard,/display\.scrollIntoView\(\{behavior:'instant',block:'start'\}\)/);
  assert.doesNotMatch(dashboard,/if\(n===28\)\{\s*requestAnimationFrame\(\(\)=>panel\?\.scrollIntoView\(\{behavior:'smooth'/);
});

test('mark entry and focused modules provide clear back navigation',()=>{
  assert.match(dashboard,/id="teacherMarkingBack"[^>]*>← Back to Assessment Control Centre/);
  assert.match(dashboardLogic,/safeOn\('teacherMarkingBack','click'/);
  assert.match(dashboardLogic,/close\.textContent='← Back to dashboard'/);
});

test('teacher login shows the role-filtered module dashboard without opening Mark Entry',()=>{
  assert.doesNotMatch(dashboardLogic,/if\(isTeacher && !isAdmin\) openPM24\(8\)/);
  assert.match(dashboardLogic,/if\(t==='teacherMarking'\) allowed=isTeacher;/);
  assert.match(dashboardLogic,/b\.classList\.toggle\('role-hidden',!allowed\)/);
  assert.match(dashboardLogic,/if\(isAnyTeacher\)allowed=teacherNavTargets\.has\(t\)/);
  assert.match(approvedDashboard,/const teacherRole=\['TEACHER','CLASS_TEACHER'\]\.includes\(dashboardRole\)/);
  assert.match(approvedDashboard,/host\.querySelectorAll\('\.z7-grid'\)\.forEach\(section=>section\.remove\(\)\)/);
  assert.match(approvedDashboard,/if\(teacherRole\)return;/);
});

test('exam setup reloads saved assessments and supports maximum-mark proportions',()=>{
  assert.match(dashboardLogic,/window\.zelimuRefreshAssessmentSetup=loadAssessmentClassSubjects/);
  assert.match(dashboardLogic,/window\.addEventListener\('zelimu:dashboard-data-loaded',\(\)=>loadAssessmentClassSubjects\(\),\{once:true\}\)/);
  assert.match(assessmentHub,/openPane\(target\);window\.zelimuRefreshAssessmentSetup\?\.\(\)/);
  assert.match(dashboardLogic,/classLabel=\[x\.class_name,x\.stream\]\.filter\(Boolean\)\.join\(' '\)/);
  assert.match(dashboardLogic,/Use maximum-mark proportions/);
  assert.match(dashboardLogic,/Opener \/50 and End Term \/100 gives 33\.33% and 66\.67%/);
});

test('merit setup shows max marks and per-exam contributions and removes unused assessments',()=>{
  assert.match(dashboard,/class="assessment-max"[^>]*value="50"/);
  assert.match(dashboardLogic,/Calculation method<select id="meritCalculationMode"/);
  assert.match(dashboardLogic,/Custom weight \/ actual contribution \(%\)/);
  assert.match(dashboardLogic,/\$\{weight\.toFixed\(2\)\}% of average/);
  assert.match(dashboardLogic,/Selected contribution total:/);
  assert.match(dashboardLogic,/remove-configured-assessment/);
  assert.match(assessmentRoutes,/Cannot remove this assessment because/);
  assert.match(assessmentRoutes,/SAVEPOINT merit_profile_cleanup/);
  assert.match(assessmentRoutes,/selected_assessment_ids=COALESCE/);
});

test('class teacher assignments show their class and can be reassigned',()=>{
  const renderer=dashboardLogic.slice(dashboardLogic.indexOf('function renderClassTeachers('),dashboardLogic.indexOf('async function openLearner('));
  assert.doesNotMatch(renderer,/state\.academicPeriod/);
  assert.match(renderer,/Class: \$\{esc\(className\)\}/);
  assert.match(renderer,/class-teacher-replacement/);
  assert.match(renderer,/class-teacher-reassign/);
  assert.match(renderer,/academic_year_id:button\.dataset\.yearId/);
  assert.match(peopleRoutes,/targetRole&&!\['TEACHER','CLASS_TEACHER'\]\.includes/);
  assert.match(peopleRoutes,/UPDATE user_school_roles SET role='TEACHER'/);
  assert.match(peopleRoutes,/currentRole==='CLASS_TEACHER'&&next!=='CLASS_TEACHER'/);
  assert.match(peopleRoutes,/DISTINCT ON \(a\.class_id,a\.academic_year_id,a\.term_id\)/);
  assert.match(peopleRoutes,/term_id IS NOT DISTINCT FROM \$4::uuid/);
});

test('dashboard loads the instant academic period and opens modules as full-screen workspaces',()=>{
  const modernStyles=fs.readFileSync(path.join(__dirname,'../public/css/zelimu-dashboard-modern.css'),'utf8');
  assert.match(dashboard,/\/js\/zelimu-instant-period\.js\?v=20261222-stable-period1/);
  assert.doesNotMatch(dashboardStartup,/zelimu-instant-period/);
  assert.doesNotMatch(dashboardStartup,/zelimu-official-theme|zelimu-clear-text/);
  assert.match(dashboard,/function enterZelimuModuleView\(\)[\s\S]*document\.body\?\.classList\.add\('z7-module-open'\)/);
  assert.match(approvedDashboard,/id="z7PeriodSummary"[^>]*role="status"/);
  assert.match(approvedDashboard,/Selected: \$\{year\} · \$\{term\}/);
  assert.match(approvedDashboard,/zelimu:academic-period-updated',event=>\{[\s\S]*load\(\)/);
  assert.match(modernStyles,/body\.z7-module-open #zelimuWorkspaceDisplay\{[\s\S]*position:fixed!important/);
  assert.match(modernStyles,/body\.z7-module-open #zelimuWorkspaceDisplay > \.nav-managed-section\.nav-active\{[\s\S]*min-height:100dvh!important/);
  assert.match(modernStyles,/color:#fff!important;[\s\S]*text-shadow:0 1px 2px/);
  assert.match(modernStyles,/\.z7-kpi:nth-child\(4\)\{--g1:#875900;--g2:#704900\}/);
  assert.match(modernStyles,/\.z7-panel \.z7-panelhead h2\{color:var\(--zd-ink\)!important\}/);
  assert.doesNotMatch(modernStyles,/\.z7-panel \.z7-panelhead h2\{color:oklch\(\.99 0 0\)!important\}/);
});

test('dashboard loading feedback and mobile navigation remain accessible',()=>{
  const modernStyles=fs.readFileSync(path.join(__dirname,'../public/css/zelimu-dashboard-modern.css'),'utf8');
  assert.match(approvedDashboard,/const setDashboardBusy=busy=>\{[\s\S]*setAttribute\('aria-busy',String\(busy\)\)/);
  assert.match(approvedDashboard,/class="z7-chart-loading z7-loading"[^>]*role="status" aria-busy="true"/);
  assert.match(approvedDashboard,/node\.setAttribute\('aria-live',isError\?'assertive':'polite'\)/);
  assert.match(dashboardLogic,/selected\.focus\(\{preventScroll:true\}\)/);
  assert.match(modernStyles,/prefers-reduced-motion:reduce[\s\S]*\.z7-loading[\s\S]*animation:none!important/);
  assert.match(modernStyles,/z7-mobile-menu-open \.z7-side[\s\S]*position:fixed!important/);
});

test('class lifecycle observer does not rewrite its own watched DOM repeatedly',()=>{
  assert.match(dashboardLifecycle,/if\(button\.textContent!=='Close \/ Archive'\)button\.textContent='Close \/ Archive'/);
  assert.match(dashboard,/16-dashboard\.js\?v=report-panels-trim1/);
});

test('dashboard API requests time out instead of holding startup indefinitely',()=>{
  assert.match(dashboardLogic,/AbortSignal\.timeout\(20000\)/);
  assert.match(dashboardLogic,/if\(e\.name==='AbortError'\|\|e\.name==='TimeoutError'\)break/);
  assert.match(dashboardLogic,/Request timed out after 20 seconds:/);
  assert.match(approvedDashboard,/signal:AbortSignal\.timeout\(20000\)/);
  assert.match(approvedDashboard,/finally\{[\s\S]*setDashboardBusy\(false\)[\s\S]*loading=false/);
  assert.match(dashboard,/zelimu-approved-dashboard\.js\?v=20261223-scale-refresh1/);
  assert.match(dashboard,/02-dashboard\.js\?v=20261223-scale-roster1/);
});

test('year changes refresh promptly and ignore stale term requests',()=>{
  assert.doesNotMatch(approvedDashboard,/z7YearSelect.*setTimeout\(load,900\)/);
  const periodReady=dashboardLogic.indexOf("window.dispatchEvent(new CustomEvent('zelimu:academic-period-updated'");
  const rosterRefresh=dashboardLogic.indexOf('await refreshAcademicYearRoster(yearId)',periodReady);
  assert.ok(periodReady>=0&&rosterRefresh>periodReady);
  assert.match(dashboardLogic,/let academicPeriodRequest=0/);
  assert.match(dashboardLogic,/if\(request!==academicPeriodRequest\)return/);
  assert.match(dashboardLogic,/localStorage\.getItem\(`z_period_\$\{sid\}`\)/);
  assert.match(approvedDashboard,/if\(\$\('z7TermSelect'\)\?\.disabled\)\{queued=true;return;\}/);
  assert.match(approvedDashboard,/year!==String\(\$\('z7YearSelect'\)\?\.value\|\|''\)\|\|term!==String\(\$\('z7TermSelect'\)\?\.value\|\|''\)/);
});

test('year changes during startup apply as soon as the school year list is available',()=>{
  assert.match(dashboardLogic,/let schoolDataReady=false/);
  assert.match(dashboardLogic,/function hydrateCachedAcademicYears\(\)[\s\S]*cached\.years/);
  assert.match(dashboardLogic,/hydrateCachedAcademicYears\(\);\s*if\(!state\.years\.some/);
  assert.match(dashboardLogic,/if\(!schoolDataReady\)\{\s*pendingAcademicPeriod=detail;\s*if\(!pendingAcademicPeriodTimer\)pendingAcademicPeriodTimer=setInterval/);
  assert.match(dashboardLogic,/if\(state\.years\.some\(year=>String\(year\.id\)===String\(pending\.yearId\|\|''\)\)\)/);
  assert.match(dashboardLogic,/applyGlobalAcademicPeriod\(pending,false\)/);
  assert.match(dashboardLogic,/applyGlobalAcademicPeriod\(event\.detail,schoolDataReady\)/);
  assert.match(dashboardLogic,/if\(!schoolDataReady\)pendingAcademicPeriod=detail/);
  const applyPeriod=dashboardLogic.slice(dashboardLogic.indexOf('async function applyGlobalAcademicPeriod('),dashboardLogic.indexOf('let academicRosterRequest=0'));
  assert.ok(applyPeriod.indexOf('state.academicPeriod={yearId,termId:')<applyPeriod.indexOf('const rows=state.terms[yearId]'));
  assert.match(dashboardLogic,/const period=pendingAcademicPeriod\|\|state\.academicPeriod/);
  assert.match(dashboardLogic,/await applyGlobalAcademicPeriod\(period\)/);
  assert.match(dashboardLogic,/if\(headerTerm\)\{headerTerm\.disabled=false;headerTerm\.value='';\}/);
});

test('opening core modules does not rerun the full dashboard bootstrap and year-based controls keep the active period',()=>{
  const moduleRefresh=dashboardLogic.slice(dashboardLogic.indexOf('async function refreshModuleOnOpen('),dashboardLogic.indexOf('async function refreshVisibleModule('));
  assert.doesNotMatch(moduleRefresh,/await load\(\)/);
  assert.match(moduleRefresh,/if\(target==='people'\)\{renderLearnerFilters\(\);renderLearners\(\);return;\}/);
  assert.match(moduleRefresh,/if\(target==='teacherMarking'\)\{if\(schoolDataReady\)await setupTeacher\(\);return;\}/);
  assert.match(dashboardLogic,/const activeYear=String\(state\.academicPeriod\?\.yearId/);
  assert.match(dashboardLogic,/await loadControlAssessments\(false\)/);
});

test('global academic-period changes synchronize Report Cards without re-emitting internal changes',()=>{
  assert.match(dashboardLogic,/\['reportYear','reportTerm'\]/);
  assert.match(dashboardLogic,/if\(syncingGlobalPeriod\|\|!\(control instanceof HTMLSelectElement\)\)return/);
  assert.match(dashboardLogic,/window\.addEventListener\('zelimu:academic-period-updated',refreshReportsForPeriod\)/);
  assert.doesNotMatch(dashboardLogic,/safeOn\('reportYear','change'/);
  assert.doesNotMatch(dashboardLogic,/safeOn\('reportTerm','change'/);
});

test('Report Cards use the requested filter order and phone-sized controls',()=>{
  const filters=dashboard.match(/<div class="grid report-card-filters">([\s\S]*?)<\/div>/)?.[1]||'';
  const order=[...filters.matchAll(/id="(reportYear|reportTerm|reportClass|reportLearner)"/g)].map(match=>match[1]);
  const reportSection=dashboard.slice(dashboard.indexOf('<section id="reports"'),dashboard.indexOf('</section>',dashboard.indexOf('<section id="reports"')));
  assert.deepEqual(order,['reportYear','reportTerm','reportClass','reportLearner']);
  assert.match(dashboard,/\/css\/app\.css\?v=20261222-report-card-lean-ui1/);
  assert.match(appStyles,/#reports \.report-card-filters select\{width:100%;min-width:0;min-height:46px\}/);
  assert.match(appStyles,/@media\(max-width:700px\)[\s\S]*#reports \.report-card-actions>button\{width:100%;min-height:48px/);
  assert.match(reportSection,/id="reportInfo" class="notice" role="status" aria-live="polite"><\/div>/);
  assert.doesNotMatch(reportSection,/designation|pathway|classReportRows|termExamBreakdown|reportPreview|termReportPreview/i);
  assert.doesNotMatch(dashboard,/\/report-pathway-guidance\.js/);
});

test('Report Cards retain PDF actions and historical class-teacher context without supplemental panels',()=>{
  assert.match(dashboardLogic,/async function loadReportLearners\(\)/);
  assert.match(dashboardLogic,/safeOn\('reportClass','change',loadReportLearners\)/);
  assert.match(dashboardLogic,/reportPath\('class',classId,yearId,termId,'learners'\)/);
  assert.match(dashboardLogic,/reportPath\('term',context\.learnerId,context\.yearId,context\.termId,'pdf'\)/);
  assert.match(dashboardLogic,/reportPath\('year',context\.learnerId,context\.yearId,'pdf'\)/);
  assert.match(dashboardLogic,/reportPath\('class',classId,yearId,termId,'pdf'\)/);
  assert.match(dashboardLogic,/safeOn\('termReport','click'/);
  assert.match(dashboardLogic,/safeOn\('annualReport','click'/);
  assert.match(dashboardLogic,/safeOn\('classReport','click',downloadClassReportPdf\)/);
  assert.match(dashboardLogic,/safeOn\('classReportPrint','click',openClassReportPdf\)/);
  assert.doesNotMatch(dashboardLogic,/reportPath\('designation'|loadReportDesignation|saveReportDesignation|loadTermExamBreakdown|reportPreview|classReportRows/);
  const historical=dashboardLogic.slice(dashboardLogic.indexOf("if(b.classList.contains('class-teacher-report'))"),dashboardLogic.indexOf("if(b.classList.contains('class-teacher-promote'))"));
  assert.match(historical,/terms\(y,\$\('reportTerm'\)\)/);
  assert.match(historical,/state\.classTeacherAssignments\|\|\[\]/);
  assert.match(historical,/reportClass\.add\(new Option/);
  assert.match(historical,/loadReportLearners\(\)/);
  assert.doesNotMatch(historical,/dispatchEvent/);
});

test('command-centre finance uses a compact role-protected summary endpoint',()=>{
  assert.match(financeRoutes,/router\.get\('\/:schoolId\/dashboard-overview',schoolBoundary,roles\(\.\.\.FINANCE_READ\)/);
  assert.match(financeRoutes,/res\.json\(\{summary:summary\.rows\[0\],payments:payments\.rows\}\)/);
  assert.match(approvedDashboard,/loadOptional\(canFinance,`\/api\/finance\/\$\{sid\}\/dashboard-overview\$\{periodQuery\}`\)/);
  assert.doesNotMatch(approvedDashboard,/loadOptional\(canFinance,`\/api\/finance\/\$\{sid\}\/overview`\)/);
});

test('fee schedules connect table entry, whole-schedule assignment, item payment and print',()=>{
  assert.match(dashboardLogic,/financeYears=await api\(`\/api\/school\/\$\{sid\}\/academic-years`\)/);
  assert.match(dashboardLogic,/No academic years found\. Create an academic year first\./);
  assert.match(dashboardLogic,/id="sfScheduleItems"/);
  assert.match(dashboardLogic,/structures\/schedule/);
  assert.match(financeRoutes,/router\.post\('\/:schoolId\/structures\/schedule',schoolBoundary,roles\(\.\.\.FINANCE_ACCESS\)/);
  assert.match(financeRoutes,/router\.post\('\/:schoolId\/structures\/assign-schedule',schoolBoundary,roles\(\.\.\.FINANCE_ACCESS\)/);
  assert.match(dashboardLogic,/class="sf-allocation-table"/);
  assert.match(dashboardLogic,/class="sfItemSelect"/);
  assert.match(dashboardLogic,/feeStructureSchedules=new Map\(\)/);
  assert.match(dashboardLogic,/sfRemoveSchedule/);
  assert.match(financeRoutes,/router\.delete\('\/:schoolId\/structures\/schedule',schoolBoundary,roles\(\.\.\.FINANCE_ACCESS\)/);
  assert.match(dashboardLogic,/sfPaymentAllocationMode'\)\.value='MANUAL'/);
  assert.match(financeRoutes,/json_agg\(json_build_object\('description',ch\.description,'fee_category',fs\.fee_category,'amount',a\.amount\)/);
  assert.match(dashboardLogic,/heading\.textContent='Applied to'/);
  assert.match(dashboardLogic,/PRINT FULL SCHEDULE/);
});

test('finance balances can hide statement print controls without deleting learner ledger data',()=>{
  assert.match(dashboardLogic,/\$\('sfBulkStatements'\)\?\.remove\(\)/);
  assert.match(dashboardLogic,/\$\('sfLearnerBalances'\)\.querySelectorAll\('table tr'\)/);
  assert.match(dashboardLogic,/PRINT STATEMENT/);
});

test('CSV and streamed school-export downloads preserve the fallback object URL',()=>{
  assert.match(dashboard,/document\.body\.append\(link\);link\.click\(\);link\.remove\(\);setTimeout\(\(\)=>URL\.revokeObjectURL\(link\.href\),4000\)/);
  assert.match(dashboard,/response\.body\.pipeTo\(await handle\.createWritable\(\)\)/);
  assert.match(dashboard,/link\.click\(\);link\.remove\(\);setTimeout\(\(\)=>URL\.revokeObjectURL\(url\),4000\)/);
  assert.doesNotMatch(dashboard,/link\.click\(\);URL\.revokeObjectURL\(link\.href\)/);
  assert.doesNotMatch(dashboard,/link\.click\(\);URL\.revokeObjectURL\(url\)/);
});

test('the command centre uses crisp readable type and softened panel surfaces',()=>{
  assert.match(portalStyles,/body \.z7,body \.z7 \*\{-webkit-font-smoothing:auto!important;text-rendering:auto!important\}/);
  assert.match(portalStyles,/body \.z7 \.z7-nav button\{font-size:14px!important\}/);
  assert.match(portalStyles,/body \.z7 \.z7-panel,\s*body \.z7 \.z7-ringinner\{background:#f8fbf9!important\}/);
});

test('communication history, terms and parent lists load independently',()=>{
  assert.match(dashboard,/await Promise\.all\(\[loadTerms\(\),loadParents\(\),loadHistory\(\)\]\)/);
  assert.match(dashboard,/Unable to load academic terms:/);
});

test('fees-only styling does not override academic workspace tables or history groups',()=>{
  assert.match(feesStyles,/#pm24Data\.sfw table:not\(\.merit-sheet\):not\(\.zrc-table\):not\(\.zrc-matrix\) tbody td/);
  assert.match(feesStyles,/#pm24Data\.sfw \.record-class-group>summary/);
  assert.doesNotMatch(feesStyles,/body main\.page #zelimuWorkspaceDisplay table|(?<!#pm24Data\.sfw )\.record-class-group\{/);
});
