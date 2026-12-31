'use strict';

// CPM engine for FS, SS, FF and SF logic with signed working-day lag.
// Durations and float are measured in Monday-Friday working days.
const DAY = 86400000;
const dateOnly = value => {
  if (!value) return null;
  const d = new Date(String(value).slice(0,10) + 'T00:00:00Z');
  return Number.isNaN(d.getTime()) ? null : d;
};
function isWorkday(d) { const day=d.getUTCDay(); return day!==0 && day!==6; }
function shift(date, days) {
  if (!date) return null;
  let d=new Date(date), remaining=Math.abs(Math.trunc(days)), step=days<0?-1:1;
  while(remaining){d=new Date(d.getTime()+step*DAY);if(isWorkday(d))remaining--;}
  return d;
}
function workdayDistance(from,to) {
  if (!from || !to || from.getTime()===to.getTime()) return 0;
  const direction=to>from?1:-1; let cursor=new Date(from), count=0;
  while(cursor.getTime()!==to.getTime()) {
    cursor=shift(cursor,direction); count+=direction;
    if(Math.abs(count)>1000000) throw new Error('Schedule date range is too large.');
  }
  return count;
}
function durationDays(a) {
  const value=Number(a.duration);
  if (!Number.isFinite(value) || value<0) throw new Error('Activity duration must be a non-negative number.');
  return Math.ceil(value);
}
function finishFromStart(start,duration) { return duration===0?new Date(start):shift(start,Math.max(0,duration-1)); }
function startFromFinish(finish,duration) { return duration===0?new Date(finish):shift(finish,-Math.max(0,duration-1)); }
function calculateSchedule(input) {
  if (!Array.isArray(input)) throw new TypeError('Activities must be an array');
  if (!input.length) return [];
  const nodes=new Map();
  for (const a of input) {
    const id=String(a.activity_code||a.id||'').trim();
    if (!id) throw new Error('Every activity needs an Activity ID or record ID.');
    if (nodes.has(id)) throw new Error('Duplicate activity ID: '+id);
    const start=dateOnly(a.start_date), duration=durationDays(a);
    if(a.start_date&&!start) throw new Error('Invalid start date for '+id+'.');
    nodes.set(id,{...a,_id:id,_duration:duration,_start:start,_finish:start?finishFromStart(start,duration):null,_pred:[]});
  }
  for (const n of nodes.values()) {
    const raw=String(n.predecessor||'').trim();
    if (!raw) continue;
    for (const token of raw.split(',').map(x=>x.trim()).filter(Boolean)) {
      const match=token.match(/^([^:]+?)(?::(FS|SS|FF|SF))?(?:([+-])([0-9]+))?$/i);
      if (!match) throw new Error('Invalid predecessor expression for '+n._id+': '+token);
      const pred=nodes.get(match[1].trim());
      if (!pred) throw new Error('Predecessor '+match[1]+' not found for '+n._id);
      n._pred.push({node:pred,type:(match[2]||n.relationship_type||'FS').toUpperCase(),lag:(match[3]==='-'?-1:1)*Number(match[4]||0)});
    }
  }
  const indegree=new Map([...nodes].map(([id,n])=>[id,n._pred.length]));
  const successors=new Map([...nodes].map(([id])=>[id,[]]));
  for (const n of nodes.values()) for(const p of n._pred) successors.get(p.node._id).push({node:n,link:p});
  const queue=[...nodes.values()].filter(n=>!n._pred.length), order=[];
  while(queue.length){const n=queue.shift();order.push(n);for(const s of successors.get(n._id)){const k=indegree.get(s.node._id)-1;indegree.set(s.node._id,k);if(k===0)queue.push(s.node);}}
  if(order.length!==nodes.size) throw new Error('Schedule logic contains a dependency cycle.');
  const projectStart=order.reduce((v,n)=>n._start&&(!v||n._start<v)?n._start:v,null);
  if(!projectStart) throw new Error('At least one activity must have a planned start date.');
  for(const n of order){
    let start=n._start;
    for(const p of n._pred){
      const predStart=p.node._start, predFinish=p.node._finish;
      const laggedStart=shift(predStart,p.lag), laggedFinish=shift(predFinish,p.lag);
      let candidate;
      if(p.type==='FS') candidate=shift(laggedFinish,1);
      else if(p.type==='SS') candidate=laggedStart;
      else if(p.type==='FF') candidate=startFromFinish(laggedFinish,n._duration);
      else candidate=startFromFinish(laggedStart,n._duration);
      if(candidate&&(!start||candidate>start))start=candidate;
    }
    if(!start)start=projectStart;
    n._start=start;n._finish=finishFromStart(start,n._duration);
  }
  const projectFinish=order.reduce((v,n)=>!v||n._finish>v?n._finish:v,null);
  for(const n of [...order].reverse()){
    let latestStart=startFromFinish(projectFinish,n._duration);
    for(const s of successors.get(n._id)){
      const successor=s.node, lag=s.link.lag;
      let candidate;
      if(s.link.type==='FS') candidate=shift(shift(successor._lateStart,-lag-1),-(n._duration? n._duration-1:0));
      else if(s.link.type==='SS') candidate=shift(successor._lateStart,-lag);
      else if(s.link.type==='FF') candidate=shift(shift(successor._lateFinish,-lag),-(n._duration? n._duration-1:0));
      else candidate=shift(successor._lateFinish,-lag);
      if(candidate&&candidate<latestStart)latestStart=candidate;
    }
    n._lateStart=latestStart;n._lateFinish=finishFromStart(latestStart,n._duration);
  }
  return order.map(n=>{
    const totalFloat=workdayDistance(n._start,n._lateStart);
    return {id:n._id,start_date:n._start.toISOString().slice(0,10),finish_date:n._finish.toISOString().slice(0,10),
      early_start:n._start.toISOString().slice(0,10),early_finish:n._finish.toISOString().slice(0,10),
      late_start:n._lateStart.toISOString().slice(0,10),late_finish:n._lateFinish.toISOString().slice(0,10),
      total_float:totalFloat,critical:totalFloat<=0};
  });
}
module.exports={calculateSchedule};
