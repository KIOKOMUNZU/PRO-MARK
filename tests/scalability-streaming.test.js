'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const db=require('../backend/db');
const router=require('../backend/routes/operations');
const communicationsRouter=require('../backend/routes/communications');

const routeHandler=(routePath,method,sourceRouter=router)=>{
 const layer=sourceRouter.stack.find(item=>item.route?.path===routePath&&item.route.methods[method]);
 assert.ok(layer,`Expected ${method.toUpperCase()} ${routePath}`);
 return layer.route.stack.at(-1).handle;
};

test('Command Centre polling is capped to five minutes with refresh-on-return',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../public/js/zelimu-approved-dashboard.js'),'utf8');
 assert.match(source,/setInterval\(\(\)=>\{if\(document\.visibilityState==='visible'\)load\(\);\},300000\)/);
 assert.match(source,/document\.addEventListener\('visibilitychange',\(\)=>\{if\(document\.visibilityState==='visible'\)load\(\);\}\)/);
});

test('school summary export writes bounded database batches as a JSON stream',async()=>{
 const previous=db.query,chunks=[],learnerQueries=[];
 db.query=async(sql,args=[])=>{
  if(sql.includes('FROM schools s'))return {rows:[{id:'school-1',name:'Example School'}]};
  if(sql.includes('FROM learners')){
   learnerQueries.push(args);
   if(args[1]===null)return {rows:Array.from({length:500},(_,index)=>({id:`learner-${index}`}))};
   if(args[1]==='learner-499')return {rows:[{id:'learner-500'}]};
  }
  return {rows:[]};
 };
 const res={
  headersSent:false,destroyed:false,
  status(code){this.statusCode=code;return this;},
  setHeader(name,value){this.headers??={};this.headers[name]=value;},
  write(chunk){this.headersSent=true;chunks.push(String(chunk));return true;},
  end(chunk=''){if(chunk)chunks.push(String(chunk));this.ended=true;},
  json(data){this.data=data;this.headersSent=true;},
  destroy(){this.destroyed=true;}
 };
 try{
  await routeHandler('/:schoolId/export/summary','get')({
   params:{schoolId:'school-1'},query:{},user:{role:'ADMIN',user_id:'admin-1'}
  },res);
  assert.equal(res.ended,true);
  assert.equal(res.destroyed,false);
  assert.equal(res.headers['Content-Type'],'application/json; charset=utf-8');
  assert.equal(learnerQueries.length,2);
  assert.equal(learnerQueries[0][1],null);
  assert.equal(learnerQueries[1][1],'learner-499');
  const data=JSON.parse(chunks.join(''));
  assert.equal(data.school.id,'school-1');
  assert.equal(data.learners.length,501);
  assert.deepEqual(data.academic_years,[]);
 }finally{db.query=previous;}
});

test('deep analytics consumes SQL-bounded learner summaries instead of materializing learner-subject rows',async()=>{
 const previous=db.query,queries=[];
 db.query=async(sql)=>{
  queries.push(sql);
  if(sql.includes('term_no<$3'))return {rows:[]};
  if(sql.includes('SELECT id,term_no,name FROM terms'))return {rows:[{id:'term-1',term_no:1,name:'Term 1'}]};
  if(sql.includes('SELECT gs.id'))return {rows:[{id:'grading-1'}]};
  if(sql.includes('SELECT gb.label'))return {rows:[{label:'A',min_mark:80,max_mark:100,points:4}]};
  if(sql.includes('COUNT(DISTINCT m.learner_id)::int learners'))return {rows:[{learners:1,mean_mark:85,median_mark:85,min_mark:85,max_mark:85,mark_entries:2}]};
  if(sql.includes('expected_mark_entries'))return {rows:[{expected_mark_entries:2}]};
  if(sql.includes('WITH learner_subject_scores AS MATERIALIZED'))return {rows:[{
   grade_distribution:{A:1},
   learner_averages:[{learner_id:'learner-1',learner_name:'Ada Learner',average:85}],
   subject_top_learners:[{subject_id:'subject-1',subject_name:'Math',learners:[{learner_id:'learner-1',rank:1}]}],
   gender_by_subject:[],subject_grade_distribution:[]
  }]};
  return {rows:[]};
 };
 try{
  const res={statusCode:200,status(code){this.statusCode=code;return this;},json(data){this.data=data;return this;}};
  await routeHandler('/:schoolId/analytics','get',communicationsRouter)({
   params:{schoolId:'scale-analytics-school'},query:{academic_year_id:'year-1',term_id:'term-1'},
   user:{role:'ADMIN',user_id:'admin-1'}
  },res);
  assert.equal(res.statusCode,200);
  assert.equal(res.data.learner_averages[0].learner_name,'Ada Learner');
  assert.deepEqual(res.data.grade_distribution,{A:1});
  assert.equal(res.data.subject_top_learners[0].learners[0].learner_id,'learner-1');
  assert.ok(queries.some(sql=>sql.includes('WITH learner_subject_scores AS MATERIALIZED')));
 }finally{db.query=previous;}
});
