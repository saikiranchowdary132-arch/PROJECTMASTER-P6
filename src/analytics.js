'use strict';

function money(value,label){const n=Number(value??0);if(!Number.isFinite(n)||n<0)throw new Error((label||'Cost')+' must be a non-negative number.');return n;}
function calculateEarnedValue({activities=[],dataDate,budgetAtCompletion}={}){
 if(!Array.isArray(activities))throw new TypeError('Activities must be an array.');
 const date=dataDate?new Date(String(dataDate).slice(0,10)+'T00:00:00Z'):new Date();
 if(Number.isNaN(date.getTime()))throw new Error('Invalid data date.');
 const BAC=budgetAtCompletion==null?activities.reduce((s,a)=>s+money(a.budgeted_cost,'Budgeted cost'),0):money(budgetAtCompletion,'Budget at completion');
 let PV=0,EV=0,AC=0;
 for(const a of activities){
  const budget=money(a.budgeted_cost,'Budgeted cost'),actual=money(a.actual_cost,'Actual cost');
  const pct=Math.min(100,Math.max(0,Number(a.percent_complete)||0))/100;
  EV+=budget*pct;AC+=actual;
  const start=a.baseline_start||a.start_date,finish=a.baseline_finish||a.finish_date;
  if(start&&finish){const s=new Date(String(start).slice(0,10)+'T00:00:00Z'),f=new Date(String(finish).slice(0,10)+'T00:00:00Z');
   if(!Number.isNaN(s.getTime())&&!Number.isNaN(f.getTime())){const total=Math.max(1,f-s),elapsed=Math.max(0,Math.min(1,(date-s)/total));PV+=budget*elapsed;}
  }
 }
 const CV=EV-AC,SV=EV-PV,CPI=AC===0?null:EV/AC,SPI=PV===0?null:EV/PV;
 return {BAC,PV,EV,AC,CV,SV,CPI,SPI,EAC:CPI&&CPI>0?BAC/CPI:null,ETC:CPI&&CPI>0?BAC/CPI-AC:null,VAC:CPI&&CPI>0?BAC-BAC/CPI:null};
}

function levelResources({activities=[],assignments=[],resources=[],maxIterations=10000}={}){
 if(!Array.isArray(activities)||!Array.isArray(assignments)||!Array.isArray(resources))throw new TypeError('Activities, assignments and resources must be arrays.');
 const byId=new Map(activities.map(a=>[a.id,a]));
 const resourceMap=new Map(resources.map(r=>[r.id,r]));
 const load=new Map(),result=[];
 for(const a of activities){if(!a.start_date)continue;const duration=Math.max(1,Math.ceil(Number(a.duration)||1));let start=new Date(String(a.start_date).slice(0,10)+'T00:00:00Z');let moved=false;
  const related=assignments.filter(x=>x.activity_id===a.id).map(x=>({assignment:x,resource:resourceMap.get(x.resource_id)})).filter(x=>x.resource);
  for(let attempt=0;attempt<maxIterations;attempt++){
   let conflict=false;
   for(let day=0;day<duration&&!conflict;day++){const d=new Date(start.getTime()+day*86400000).toISOString().slice(0,10);
    for(const x of related){const cap=Number(x.resource.max_units_per_day)||0,units=Number(x.assignment.remaining_units??x.assignment.budgeted_units)||0,key=x.resource.id+'|'+d,used=load.get(key)||0;if(used+units>cap+1e-9){conflict=true;break;}}
   }
   if(!conflict)break;start=new Date(start.getTime()+86400000);moved=true;
   if(attempt===maxIterations-1)throw new Error('Resource leveling exceeded its search limit.');
  }
  for(let day=0;day<duration;day++){const d=new Date(start.getTime()+day*86400000).toISOString().slice(0,10);for(const x of related){const key=x.resource.id+'|'+d;load.set(key,(load.get(key)||0)+(Number(x.assignment.remaining_units??x.assignment.budgeted_units)||0));}}
  result.push({activity_id:a.id,activity_code:a.activity_code||'',original_start:a.start_date,leveled_start:start.toISOString().slice(0,10),finish_date:new Date(start.getTime()+(duration-1)*86400000).toISOString().slice(0,10),delayed:moved});
 }
 return result;
}
module.exports={calculateEarnedValue,levelResources};
