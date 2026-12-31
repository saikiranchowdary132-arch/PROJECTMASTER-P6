'use strict';

// Deterministic CPM engine for finish-to-start, start-to-start,
// finish-to-finish and start-to-finish relationships.
// Durations are working days (Monday-Friday); lag may be negative.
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
function durationDays(a) { return Math.max(0,Math.ceil(Number(a.duration)||0)); }
function finishFromStart(start,duration) { return duration===0?new Date(start):shift(start,Math.max(0,duration-1)); }
function startFromFinish(finish,duration) { return duration===0?new Date(finish):shift(finish,-Math.max(0,duration-1)); }
function relationship(a) {
  const type=String(a.relationship_type||'FS').toUpperCase();
  return ['FS','SS','FF','SF'].includes(type)?type:'FS';
}
function calculateSchedule(input) {
  if (!Array.isArray(input)) throw new TypeError('Activities must be an array');
  const nodes=new Map();
  for (const a of input) {
    const id=String(a.activity_code||a.id||'').trim();
    if (!id) throw new Error('Every activity needs an Activity ID or record ID.');
    if (nodes.has(id)) throw new Error('Duplicate activity ID: '+id);
    const start=dateOnly(a.start_date), duration=durationDays(a);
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
  for(const n of order){
    let start=n._start;
    for(const p of n._pred){
      const lagged=shift(p.node._start||projectStart,p.lag);
      const lagFinish=shift(p.node._finish||finishFromStart(lagged,p.node._duration),p.lag);
      let candidate;
      if(p.type==='FS') candidate=shift(lagFinish,1);
      else if(p.type==='SS') candidate=lagged;
      else if(p.type==='FF') candidate=startFromFinish(lagFinish,n._duration);
      else candidate=startFromFinish(lagged,n._duration);
      if(candidate&&(!start||candidate>start))start=candidate;
    }
    if(!start)start=projectStart||new Date();
    n._start=start;n._finish=finishFromStart(start,n._duration);
  }
  const projectFinish=order.reduce((v,n)=>!v||n._finish>v?n._finish:v,null);
  for(const n of [...order].reverse()){
    let latestFinish=projectFinish;
    for(const s of successors.get(n._id)){
      const t=s.node._lateStart||s.node._start, lag=s.link.lag;
      let candidate;
      if(s.link.type==='FS')candidate=shift(t,-lag-1);
      else if(s.link.type==='SS')candidate=shift(s.node._lateStart||s.node._start,-lag);
      else if(s.link.type==='FF')candidate=shift(s.node._lateFinish||s.node._finish,-lag);
      else candidate=shift(s.node._lateFinish||s.node._finish,-lag);
      if(candidate&&candidate<latestFinish)latestFinish=candidate;
    }
    n._lateFinish=latestFinish;n._lateStart=startFromFinish(latestFinish,n._duration);
  }
  return order.map(n=>{
    const totalFloat=Math.max(0,Math.round((n._lateStart-n._start)/DAY));
    return {id:n._id,start_date:n._start.toISOString().slice(0,10),finish_date:n._finish.toISOString().slice(0,10),
      early_start:n._start.toISOString().slice(0,10),early_finish:n._finish.toISOString().slice(0,10),
      late_start:n._lateStart.toISOString().slice(0,10),late_finish:n._lateFinish.toISOString().slice(0,10),
      total_float:totalFloat,critical:totalFloat===0};
  });
}
module.exports={calculateSchedule};
