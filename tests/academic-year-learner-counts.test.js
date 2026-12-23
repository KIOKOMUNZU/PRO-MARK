'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const db=require('../backend/db');
const schoolRouter=require('../backend/routes/school');
const peopleRouter=require('../backend/routes/people');
const operationsRouter=require('../backend/routes/operations');
const financeRouter=require('../backend/routes/finance');
const communicationsRouter=require('../backend/routes/communications');

const routeHandler=(router,routePath,method)=>{
 const route=router.stack.find(layer=>layer.route?.path===routePath&&layer.route.methods[method]);
 assert.ok(route,`Expected ${method.toUpperCase()} ${routePath}`);
 return route.route.stack.at(-1).handle;
};
const response=()=>({statusCode:200,status(code){this.statusCode=code;return this;},json(data){this.data=data;return this;}});

test('school learner total counts enrollments in the selected academic year',async()=>{
 const previous=db.query,queries=[];
 db.query=async(sql,args=[])=>{
  queries.push({sql,args});
  return {rows:sql.includes('SELECT id FROM academic_years')?[{id:'year-1'}]:[{learner_count:4}]};
 };
 try{
  const res=response();
  await routeHandler(schoolRouter,'/:schoolId/overview','get')({
   params:{schoolId:'school-1'},query:{academic_year_id:'year-1'}
  },res);
  const countQuery=queries.at(-1);
  assert.equal(res.data.learner_count,4);
  assert.deepEqual(countQuery.args,['school-1','year-1']);
  assert.match(countQuery.sql,/FROM learner_enrollments e/);
  assert.match(countQuery.sql,/e\.academic_year_id=\$2/);
  assert.match(countQuery.sql,/COALESCE\(e\.status,'ACTIVE'\) IN \('ACTIVE','COMPLETED'\)/);
 }finally{db.query=previous;}
});

test('class learner totals use the selected year enrollments',async()=>{
 const previous=db.query,queries=[];
 db.query=async(sql,args=[])=>{
  queries.push({sql,args});
  return {rows:sql.includes('SELECT id FROM academic_years')?[{id:'year-1'}]:[]};
 };
 try{
  const res=response();
  await routeHandler(peopleRouter,'/:schoolId/classes','get')({
   params:{schoolId:'school-1'},query:{academic_year_id:'year-1'}
  },res);
  const countQuery=queries.at(-1);
  assert.deepEqual(countQuery.args,['school-1','year-1']);
  assert.match(countQuery.sql,/e\.academic_year_id=\$2 AND e\.class_id=c\.id/);
 }finally{db.query=previous;}
});

test('learner directory resolves class membership from the selected year',async()=>{
 const previous=db.query,queries=[];
 db.query=async(sql,args=[])=>{
  queries.push({sql,args});
  return {rows:sql.includes('SELECT id FROM academic_years')?[{id:'year-1'}]:[]};
 };
 try{
  const res=response();
  await routeHandler(peopleRouter,'/:schoolId/learners','get')({
   params:{schoolId:'school-1'},query:{academic_year_id:'year-1'},user:{role:'ADMIN'}
  },res);
  const rosterQuery=queries.at(-1);
  assert.deepEqual(rosterQuery.args,['school-1','year-1']);
  assert.match(rosterQuery.sql,/JOIN learner_enrollments le/);
  assert.match(rosterQuery.sql,/le\.academic_year_id=\$2/);
  assert.match(rosterQuery.sql,/cl\.id=le\.class_id/);
 }finally{db.query=previous;}
});

test('Command Centre learner KPI counts enrollments in the selected year',async()=>{
 const previous=db.query,queries=[];
 db.query=async(sql,args=[])=>{
  queries.push({sql,args});
  if(sql.includes('SELECT id FROM academic_years'))return {rows:[{id:'year-1'}]};
  if(sql.includes('FROM learner_enrollments e'))return {rows:[{n:5,enrollment_records:5}]};
  return {rows:[{}]};
 };
 try{
  const res=response();
  await routeHandler(operationsRouter,'/:schoolId/overview','get')({
   params:{schoolId:'school-1'},query:{academic_year_id:'year-1'},user:{role:'ADMIN'}
  },res);
  const countQuery=queries.find(query=>query.sql.includes('FROM learner_enrollments e'));
  assert.equal(res.data.learners,5);
  assert.equal(res.data.learner_enrollment_records,5);
  assert.deepEqual(countQuery.args,['school-1','year-1']);
  assert.match(countQuery.sql,/upper\(COALESCE\(e\.status,'ACTIVE'\)\) IN \('ACTIVE','COMPLETED'\)/);
 }finally{db.query=previous;}
});

test('Command Centre staff KPI counts teachers assigned in the selected period',async()=>{
 const previous=db.query,queries=[];
 db.query=async(sql,args=[])=>{
  queries.push({sql,args});
  if(sql.includes('SELECT id FROM academic_years'))return {rows:[{id:'year-1'}]};
  if(sql.includes('SELECT id FROM terms'))return {rows:[{id:'term-1'}]};
  if(sql.includes('count(DISTINCT t.id)'))return {rows:[{n:3}]};
  return {rows:[{}]};
 };
 try{
  const res=response();
  await routeHandler(operationsRouter,'/:schoolId/overview','get')({
   params:{schoolId:'school-1'},query:{academic_year_id:'year-1',term_id:'term-1'},user:{role:'ADMIN'}
  },res);
  const staffQuery=queries.find(query=>query.sql.includes('count(DISTINCT t.id)'));
  assert.equal(res.data.teachers,3);
  assert.deepEqual(staffQuery.args,['school-1','year-1','term-1']);
  assert.match(staffQuery.sql,/tsa\.academic_year_id=\$2/);
  assert.match(staffQuery.sql,/cta\.academic_year_id=\$2/);
 }finally{db.query=previous;}
});

test('Command Centre finance dashboard filters charges and payments by the selected period',async()=>{
 const previous=db.query,queries=[];
 db.query=async(sql,args=[])=>{
  queries.push({sql,args});
  if(sql.includes('SELECT id FROM academic_years'))return {rows:[{id:'year-1'}]};
  if(sql.includes('SELECT id FROM terms'))return {rows:[{id:'term-1'}]};
  if(sql.includes('FROM school_fee_payments p'))return {rows:[{}]};
  return {rows:[{charged:100,collected:40,outstanding:60}]};
 };
 try{
  const res=response();
  await routeHandler(financeRouter,'/:schoolId/dashboard-overview','get')({
   params:{schoolId:'school-1'},query:{academic_year_id:'year-1',term_id:'term-1'},user:{role:'SCHOOL_ADMIN'}
  },res);
  const periodQueries=queries.filter(query=>/school_fee_(charges|payments)|school_finance_adjustments/.test(query.sql));
  assert.ok(periodQueries.length>=2);
  assert.ok(periodQueries.every(query=>query.args.includes('term-1')));
  const paymentQuery=periodQueries.find(query=>query.sql.includes('SELECT amount,payment_date,status'));
  assert.match(paymentQuery.sql,/status='CONFIRMED'/);
  assert.match(paymentQuery.sql,/school_fee_payment_reversals/);
  const overdueQuery=periodQueries.find(query=>query.sql.includes('WITH due_charges AS'));
  assert.ok(overdueQuery);
  assert.match(overdueQuery.sql,/ch\.academic_year_id=\$2/);
  assert.match(overdueQuery.sql,/ch\.term_id=\$3/);
  assert.match(overdueQuery.sql,/JOIN school_fee_payment_allocations a ON a\.charge_id=ch\.id/);
  assert.doesNotMatch(overdueQuery.sql,/WHERE a\.school_id=\$1\s+GROUP BY a\.charge_id/);
 }finally{db.query=previous;}
});

test('Command Centre attendance returns a latest-day aggregate for the selected period',async()=>{
 const previous=db.query,queries=[];
 db.query=async(sql,args=[])=>{
  queries.push({sql,args});
  return {rows:[{attendance_date:'2026-10-12',class_id:'class-1',class_name:'Grade 1',stream:'A',total_count:35,present_count:32}]};
 };
 try{
  const res=response();
  await routeHandler(operationsRouter,'/:schoolId/attendance','get')({
   params:{schoolId:'school-1'},
   query:{academic_year_id:'year-1',term_id:'term-1',summary:'latest'},
   user:{role:'ADMIN'}
  },res);
  assert.equal(res.data[0].total_count,35);
  assert.equal(res.data[0].present_count,32);
  assert.deepEqual(queries[0].args,['school-1','year-1','term-1']);
  assert.match(queries[0].sql,/ORDER BY ar\.attendance_date DESC LIMIT 1/);
  assert.match(queries[0].sql,/ar\.academic_year_id=\$2/);
  assert.match(queries[0].sql,/ar\.term_id=\$3/);
  assert.match(queries[0].sql,/count\(\*\) FILTER\(WHERE ar\.status IN \('PRESENT','LATE'\)\)/);
  assert.doesNotMatch(queries[0].sql,/JOIN learners/);
 }finally{db.query=previous;}
});

test('Command Centre academic trend endpoint returns only the selected-year class aggregates',async()=>{
 const previous=db.query,queries=[];
 db.query=async(sql,args=[])=>{
  queries.push({sql,args});
  if(sql.includes('SELECT id FROM academic_years'))return {rows:[{id:'year-1'}]};
  return {rows:[{term_no:1,term_name:'Term 1',class_id:'class-1',class_name:'Grade 1',average:'74.50',learners:30}]};
 };
 try{
  const res=response();
  await routeHandler(communicationsRouter,'/:schoolId/analytics/dashboard','get')({
   params:{schoolId:'school-1'},
   query:{academic_year_id:'year-1'},
   user:{role:'ADMIN'}
  },res);
  assert.equal(res.data.academic_year_id,'year-1');
  assert.equal(res.data.class_trends[0].average,'74.50');
  const trendQuery=queries.find(query=>query.sql.includes('FROM marks m'));
  assert.deepEqual(trendQuery.args,['school-1','year-1']);
  assert.match(trendQuery.sql,/m\.academic_year_id=\$2/);
  assert.match(trendQuery.sql,/tm\.academic_year_id=m\.academic_year_id/);
  assert.match(trendQuery.sql,/a\.academic_year_id=m\.academic_year_id/);
 }finally{db.query=previous;}
});

test('changing the portal year refreshes year-specific learner counts and rosters',()=>{
 const dashboard=fs.readFileSync(path.join(__dirname,'..','public','js','dashboard','02-dashboard.js'),'utf8');
 const commandCentre=fs.readFileSync(path.join(__dirname,'..','public','js','zelimu-approved-dashboard.js'),'utf8');
 assert.match(dashboard,/await refreshAcademicYearRoster\(yearId\)/);
 assert.match(dashboard,/api\(`\/api\/school\/\$\{sid\}\/overview\$\{query\}`\)/);
 assert.match(dashboard,/api\(`\/api\/people\/\$\{sid\}\/classes\$\{query\}`\)/);
 assert.match(dashboard,/api\(`\/api\/people\/\$\{sid\}\/learners\$\{query\}`\)/);
 assert.match(commandCentre,/No learner enrollment records for '\+yearLabel/);
 assert.match(commandCentre,/\/api\/finance\/\$\{sid\}\/dashboard-overview\$\{periodQuery\}/);
 assert.match(commandCentre,/\/api\/people\/\$\{sid\}\/admission-applications\$\{periodQuery\}/);
 assert.match(commandCentre,/z7_cache_' \+ sid \+ '_' \+ periodKey/);
 assert.match(commandCentre,/attendance\$\{attendanceQuery\}/);
 assert.match(commandCentre,/analytics\/dashboard\?\$\{analyticsFilters\}/);
 assert.match(commandCentre,/if\(yearId&&termId\)\{/);
 assert.match(commandCentre,/return \{overdue,outstanding:number\(summary\.outstanding\)\}/);
 assert.match(commandCentre,/pendingFees=financeResult\?financeResult\.overdue:null/);
 assert.doesNotMatch(commandCentre,/\/api\/communications\/\$\{sid\}\/analytics\$\{periodQuery\}/);
});
