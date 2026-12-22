'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const db=require('../backend/db');
const schoolRouter=require('../backend/routes/school');
const peopleRouter=require('../backend/routes/people');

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

test('changing the portal year refreshes year-specific learner counts and rosters',()=>{
 const dashboard=fs.readFileSync(path.join(__dirname,'..','public','js','dashboard','02-dashboard.js'),'utf8');
 assert.match(dashboard,/await refreshAcademicYearRoster\(yearId\)/);
 assert.match(dashboard,/api\(`\/api\/school\/\$\{sid\}\/overview\$\{query\}`\)/);
 assert.match(dashboard,/api\(`\/api\/people\/\$\{sid\}\/classes\$\{query\}`\)/);
 assert.match(dashboard,/api\(`\/api\/people\/\$\{sid\}\/learners\$\{query\}`\)/);
});
