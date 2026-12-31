'use strict';
function parseXer(source){
 if(typeof source!=='string'||!source.includes('%T'))throw new Error('File does not look like a Primavera XER text export.');
 const lines=source.replace(/^\uFEFF/,'').split(/\r?\n/),tables={};let table=null,fields=[];
 for(const line of lines){if(!line)continue;const parts=line.split('\t');
  if(parts[0]==='%T'){table=parts[1];if(!table)throw new Error('XER table name is missing.');tables[table]=[];fields=[];}
  else if(parts[0]==='%F'){if(!table)throw new Error('XER field list appears before a table.');fields=parts.slice(1);}
  else if(parts[0]==='%R'){if(!table||!fields.length)throw new Error('XER record appears before a field list.');const row={};fields.forEach((f,i)=>row[f]=parts[i+1]??'');tables[table].push(row);}
 }
 return tables;
}
function xerEscape(v){return String(v??'').replace(/\t/g,' ').replace(/\r?\n/g,' ');}
function exportXer({project,activities=[]}={}){
 if(!project||!project.id)throw new Error('A project with an ID is required for XER export.');
 const lines=['ERMHDR\t23.12\tProjectMaster P6\tProjectMaster P6\t2026-12-31','%T\tPROJECT','%F\tproj_id\tproj_short_name\tproj_name\tplan_start_date\tscd_end_date','%R\t'+[project.id,project.code,project.name,project.start_date,project.finish_date].map(xerEscape).join('\t'),
 '%T\tTASK','%F\ttask_id\tproj_id\ttask_code\ttask_name\ttarget_start_date\ttarget_end_date\ttarget_drtn_hr_cnt\tphys_complete_pct'];
 activities.forEach((a,i)=>lines.push('%R\t'+[a.id||'ACT'+(i+1),project.id,a.activity_code,a.name,a.start_date,a.finish_date,Number(a.duration||0)*8,a.percent_complete].map(xerEscape).join('\t')));
 lines.push('%E');return lines.join('\r\n');
}
function importXer(source){
 const tables=parseXer(source),projects=(tables.PROJECT||[]).map(p=>({code:p.proj_short_name||'',name:p.proj_name||'Imported project',start_date:p.plan_start_date||null,finish_date:p.scd_end_date||null}));
 const activities=(tables.TASK||[]).map(t=>({activity_code:t.task_code||'',name:t.task_name||'Imported activity',start_date:t.target_start_date||null,finish_date:t.target_end_date||null,duration:Number(t.target_drtn_hr_cnt||0)/8,percent_complete:Number(t.phys_complete_pct||0),wbs:'1.0',predecessor:''}));
 return {projects,activities,warnings:['XER import currently maps core PROJECT and TASK fields only. WBS hierarchy, relationships, resources, calendars, costs and codes require additional mapping.']};
}
module.exports={parseXer,exportXer,importXer};
