'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const db=require('../backend/db');
const router=require('../backend/routes/people');

const routeHandler=(routePath,method)=>{
 const route=router.stack.find(layer=>layer.route?.path===routePath&&layer.route.methods[method]);
 assert.ok(route,`Expected ${method.toUpperCase()} ${routePath}`);
 return route.route.stack.at(-1).handle;
};
const response=()=>({statusCode:200,status(code){this.statusCode=code;return this;},json(data){this.data=data;return this;}});

test('paginated learner directory caps page size and applies bounded class/search filters',async()=>{
 const previous=db.query,calls=[];
 db.query=async(sql,args=[])=>{
  calls.push({sql,args});
  if(/COUNT\(DISTINCT l\.id\)/.test(sql))return {rows:[{total:225}]};
  return {rows:Array.from({length:201},(_,index)=>({id:`learner-${index}`}))};
 };
 try{
  const res=response();
  await routeHandler('/:schoolId/learners','get')({
   params:{schoolId:'school-1'},
   query:{limit:'5000',offset:'25',class_id:'class-1',status:'ACTIVE',search:'Ada'},
   user:{role:'ADMIN',user_id:'admin-1'}
  },res);
  assert.equal(res.statusCode,200);
  assert.equal(res.data.rows.length,200);
  assert.equal(res.data.page_size,200);
  assert.equal(res.data.offset,25);
  assert.equal(res.data.has_more,true);
  assert.equal(res.data.total,225);
  assert.equal(calls.length,2);
  assert.match(calls[0].sql,/LIMIT \$5 OFFSET \$6/);
  assert.match(calls[0].sql,/ILIKE \$4/);
  assert.deepEqual(calls[0].args.slice(-2),[201,25]);
  assert.match(calls[1].sql,/COUNT\(DISTINCT l\.id\)/);
 }finally{db.query=previous;}
});

test('removing a learner requires a reason and academic year before beginning a transaction',async()=>{
 const previous=db.pool.connect;
 let statements=[];
 db.pool.connect=async()=>({release(){},async query(sql){statements.push(sql);return {rows:[]};}});
 try{
  const res=response();
  await routeHandler('/:schoolId/learners/:learnerId/remove-from-class','post')({
   params:{schoolId:'school-1',learnerId:'learner-1'},body:{academic_year_id:'year-1'},user:{role:'ADMIN',user_id:'admin-1'}
  },res);
  assert.equal(res.statusCode,400);
  assert.match(res.data.error,/reason is required/i);
  assert.deepEqual(statements,[]);
 }finally{db.pool.connect=previous;}
});

test('learner removal ends enrollment, records movement and audit, and preserves learner data',async()=>{
 const previousPool=db.pool.connect,previousQuery=db.query,statements=[];
 db.query=async(sql,args=[])=>({rows:[{id:args[0]}]});
 db.pool.connect=async()=>({release(){},async query(sql,args=[]){
  statements.push({sql,args});
  if(sql.includes('SELECT id,class_id FROM learners'))return {rows:[{id:'learner-1',class_id:'class-1'}]};
  if(sql.includes('SELECT * FROM learner_enrollments'))return {rows:[{id:'enrollment-1',class_id:'class-1',status:'ACTIVE'}]};
  return {rows:[],rowCount:1};
 }});
 try{
  const res=response();
  await routeHandler('/:schoolId/learners/:learnerId/remove-from-class','post')({
   params:{schoolId:'school-1',learnerId:'learner-1'},
   body:{academic_year_id:'year-1',reason:'Family transfer'},
   user:{role:'ADMIN',user_id:'admin-1'}
  },res);
  assert.equal(res.statusCode,200);
  assert.equal(res.data.status,'TRANSFERRED_OUT');
  assert.ok(statements.some(x=>x.sql.includes("SET status='TRANSFERRED_OUT'")));
  assert.ok(statements.some(x=>x.sql.includes('INSERT INTO learner_movement_events')&&x.args.includes('Family transfer')));
  assert.ok(statements.some(x=>x.sql.includes('LEARNER_REMOVED_FROM_CLASS')));
  assert.ok(!statements.some(x=>/DELETE\s+FROM\s+learners/i.test(x.sql)));
  assert.equal(statements.at(-1).sql,'COMMIT');
 }finally{db.pool.connect=previousPool;db.query=previousQuery;}
});

test('partial learner edits update only submitted fields and do not rewrite enrollment',async()=>{
 const previous=db.pool.connect,statements=[];
 db.pool.connect=async()=>({release(){},async query(sql,args=[]){
  statements.push({sql,args});
  if(sql.includes('SELECT l.* FROM learners'))return {rows:[{id:'learner-1',school_id:'school-1',first_name:'Ari',middle_name:'M',last_name:'K',admission_no:'A1',class_id:'class-1'}]};
  if(sql.startsWith('UPDATE learners SET first_name='))return {rows:[{id:'learner-1',first_name:'Aria',last_name:'K'}]};
  return {rows:[],rowCount:1};
 }});
 try{
  const res=response();
  await routeHandler('/:schoolId/learners/:learnerId','patch')({
   params:{schoolId:'school-1',learnerId:'learner-1'},body:{first_name:'Aria'},user:{role:'ADMIN',user_id:'admin-1'}
  },res);
  assert.equal(res.statusCode,200);
  const update=statements.find(x=>x.sql.startsWith('UPDATE learners SET'));
  assert.ok(update);
  assert.match(update.sql,/first_name=\$3/);
  assert.doesNotMatch(update.sql,/admission_no|class_id|last_name/);
  assert.ok(!statements.some(x=>x.sql.includes('learner_enrollments')));
  assert.ok(statements.some(x=>x.sql.includes('LEARNER_PROFILE_UPDATED')));
 }finally{db.pool.connect=previous;}
});

test('selecting a year enrolls a learner in the same class without requiring a movement reason',async()=>{
 const previousPool=db.pool.connect,previousQuery=db.query,statements=[];
 db.query=async(sql,args=[])=>({rows:[{id:args[0]}]});
 db.pool.connect=async()=>({release(){},async query(sql,args=[]){
  statements.push({sql,args});
  if(sql.includes('SELECT l.* FROM learners'))return {rows:[{id:'learner-1',school_id:'school-1',class_id:'class-1'}]};
  if(sql.includes('SELECT id FROM academic_years'))return {rows:[{id:'year-2'}]};
  if(sql.includes('SELECT id,is_active FROM classes'))return {rows:[{id:'class-1',is_active:true}]};
  return {rows:[],rowCount:1};
 }});
 try{
  const res=response();
  await routeHandler('/:schoolId/learners/:learnerId','patch')({
   params:{schoolId:'school-1',learnerId:'learner-1'},
   body:{academic_year_id:'year-2',class_id:'class-1'},
   user:{role:'ADMIN',user_id:'admin-1'}
  },res);
  assert.equal(res.statusCode,200);
  assert.ok(statements.some(x=>x.sql.includes('INSERT INTO learner_enrollments')&&x.args.includes('year-2')));
  assert.ok(!statements.some(x=>x.sql.includes('INSERT INTO learner_movement_events')));
 }finally{db.pool.connect=previousPool;db.query=previousQuery;}
});

test('changing a learner class still requires a movement reason',async()=>{
 const previousPool=db.pool.connect,previousQuery=db.query,statements=[];
 db.query=async(sql,args=[])=>({rows:[{id:args[0]}]});
 db.pool.connect=async()=>({release(){},async query(sql,args=[]){
  statements.push({sql,args});
  if(sql.includes('SELECT l.* FROM learners'))return {rows:[{id:'learner-1',school_id:'school-1',class_id:'class-1'}]};
  if(sql.includes('SELECT id FROM academic_years'))return {rows:[{id:'year-2'}]};
  if(sql.includes('SELECT id,is_active FROM classes'))return {rows:[{id:'class-2',is_active:true}]};
  return {rows:[],rowCount:1};
 }});
 try{
  const res=response();
  await routeHandler('/:schoolId/learners/:learnerId','patch')({
   params:{schoolId:'school-1',learnerId:'learner-1'},
   body:{academic_year_id:'year-2',class_id:'class-2'},
   user:{role:'ADMIN',user_id:'admin-1'}
  },res);
  assert.equal(res.statusCode,400);
  assert.match(res.data.error,/movement reason/i);
  assert.ok(!statements.some(x=>x.sql.includes('INSERT INTO learner_enrollments')));
 }finally{db.pool.connect=previousPool;db.query=previousQuery;}
});

test('learner directory renders separate non-nested actions and keeps unassigned learners discoverable',()=>{
 const dashboard=fs.readFileSync(path.join(__dirname,'..','public','js','dashboard','02-dashboard.js'),'utf8');
 assert.match(dashboard,/value="__unassigned__">Unassigned \/ removed from class/);
 assert.match(dashboard,/data-action="view"/);
 assert.match(dashboard,/data-action="edit"/);
 assert.match(dashboard,/data-action="remove"/);
 assert.match(dashboard,/addEventListener\('click',event=>\{[\s\S]{0,400}\.learner-action/);
 assert.match(dashboard,/limit:String\(pageSize\)/);
 assert.doesNotMatch(dashboard,/Promise\.allSettled\(\[[\s\S]{0,800}\/api\/people\/\$\{sid\}\/learners/);
});

test('class-list Edit opens the learner edit modal immediately instead of prompts',()=>{
 const dashboard=fs.readFileSync(path.join(__dirname,'..','public','js','dashboard','02-dashboard.js'),'utf8');
 assert.match(dashboard,/class-list-edit-learner[\s\S]{0,260}openLearner\(edit\.dataset\.learnerId,true\)/);
 assert.doesNotMatch(dashboard,/class-list-edit-learner[\s\S]{0,700}const v=\(label,current=''\)=>prompt/);
 assert.match(dashboard,/if\(modal\.parentElement!==document\.body\)document\.body\.append\(modal\)/);
 const css=fs.readFileSync(path.join(__dirname,'..','public','css','app.css'),'utf8');
 assert.match(css,/\.modal\{[^}]*z-index:500/);
 const mobileCss=fs.readFileSync(path.join(__dirname,'..','public','css','zelimu-dashboard-modern.css'),'utf8');
 assert.match(mobileCss,/body #profileModal\{\s*z-index:6200!important/);
 assert.match(mobileCss,/@media\(max-width:700px\)\{[\s\S]{0,500}body \.modal \.modal-card/);
 assert.match(mobileCss,/-webkit-overflow-scrolling:touch/);
 assert.match(mobileCss,/classListLearners \.class-register-table td:nth-child\(8\)::before\{content:"CBC Pathway"\}/);
 assert.match(mobileCss,/classListLearners \.class-register-table td:nth-child\(9\)::before\{content:"Parent Phone"\}/);
 assert.match(mobileCss,/classListLearners \.class-register-table td:nth-child\(10\)::before\{\s*content:"Status"/);
});

test('Class Lists add action opens learner enrollment and keeps the selected class',()=>{
 const dashboard=fs.readFileSync(path.join(__dirname,'..','public','js','dashboard','02-dashboard.js'),'utf8');
 assert.match(dashboard,/zelimuOpenPeopleMode\('learner-entry',true\)/);
 assert.match(dashboard,/lForm\.style\.display=admission\|\|learnerEntry\?'':'none'/);
 assert.match(dashboard,/\$\('learnerClass'\)\)\$\('learnerClass'\)\.value=c\.id/);
 assert.match(dashboard,/classTeacherAddBox[\s\S]{0,160}box\.style\.display='block'/);
});

test('Admissions navigation restores the shared learner form and successful enrollment keeps Admissions open',()=>{
 const dashboard=fs.readFileSync(path.join(__dirname,'..','public','js','dashboard','02-dashboard.js'),'utf8');
 assert.match(dashboard,/target!=='zelimuAdmissionsWorkspaceV2'\)restoreLearnerFormToPeople\(\)/);
 assert.match(dashboard,/marker\.parentNode\.insertBefore\(form,marker\.nextSibling\)/);
 assert.match(dashboard,/if\(admissionWorkspace\)\{[\s\S]{0,240}showSection\('zelimuAdmissionsWorkspaceV2',true\)/);
});
