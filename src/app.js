let projects=[], activities=[], selected=0, view='dashboard';
const $=id=>document.getElementById(id);
const dateMs=s=>s?new Date(s+'T00:00:00').getTime():0;
const fmt=s=>s||'—';
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function refresh(){
  projects=await window.pm.projects();
  if(!selected||!projects.some(p=>p.id===selected))selected=projects[0]?.id||0;
  activities=selected?await window.pm.activities(selected):[];
  $('projectSelect').innerHTML=projects.map(p=>'<option value="'+p.id+'" '+(p.id===selected?'selected':'')+'>'+esc(p.name)+'</option>').join('');
  render();
}
function render(){
  $('mProjects').textContent=projects.length;$('mActivities').textContent=activities.length;
  const avg=activities.length?Math.round(activities.reduce((s,a)=>s+Number(a.percent||0),0)/activities.length):0;
  $('mComplete').textContent=avg+'%';$('mProgress').textContent=activities.filter(a=>a.percent>0&&a.percent<100).length;
  $('portfolio').innerHTML=projects.map(p=>{const count=p.id===selected?activities.length:0;return '<div class="projectcard" data-project="'+p.id+'"><b>'+esc(p.name)+'</b><small>'+esc(p.code||'No project ID')+' · '+esc(p.status)+'</small><div class="pbar"><i style="width:'+(p.id===selected?avg:0)+'%"></i></div><div class="pcaption">'+(p.id===selected?avg+'% complete · '+count+' activities':'Select to open project')+'</div></div>';}).join('')||'<p>No projects yet. Create your first project.</p>';
  $('projectList').innerHTML=projects.map(p=>'<div class="ganttrow"><div class="ganttname"><b>'+esc(p.code)+'</b>　'+esc(p.name)+'</div><div class="ganttname">'+fmt(p.start_date)+'　→　'+fmt(p.finish_date)+'　<button class="action" data-project="'+p.id+'">Open schedule</button></div></div>').join('');
  $('activityRows').innerHTML=activities.map(a=>'<tr><td>'+esc(a.wbs)+'</td><td>'+esc(a.code)+'</td><td>'+esc(a.name)+'</td><td>'+fmt(a.start_date)+'</td><td>'+fmt(a.finish_date)+'</td><td>'+a.duration+'</td><td>'+a.percent+'%</td><td>'+esc(a.predecessor||'—')+'</td><td>'+esc(a.type)+'</td><td><button class="action" data-edit="'+a.id+'">Edit</button> <button class="action" data-delete="'+a.id+'">Delete</button></td></tr>').join('')||'<tr><td colspan="10">No activities in this project.</td></tr>';
  $('recent').innerHTML='<div class="tablewrap"><table><thead><tr><th>Activity</th><th>Start</th><th>Finish</th><th>Progress</th><th>Status</th></tr></thead><tbody>'+activities.slice(0,6).map(a=>'<tr><td>'+esc(a.code)+' · '+esc(a.name)+'</td><td>'+fmt(a.start_date)+'</td><td>'+fmt(a.finish_date)+'</td><td>'+a.percent+'%</td><td>'+(a.percent===100?'Complete':a.percent>0?'In progress':'Not started')+'</td></tr>').join('')+'</tbody></table></div>';
  renderGantt();
}
function renderGantt(){
  const valid=activities.filter(a=>a.start_date&&a.finish_date);if(!valid.length){$('ganttChart').innerHTML='<p>No dated activities. Add start and finish dates to display the timeline.</p>';return;}
  const min=Math.min(...valid.map(a=>dateMs(a.start_date))),max=Math.max(...valid.map(a=>dateMs(a.finish_date))),span=Math.max(86400000,max-min+86400000);
  $('ganttChart').innerHTML=valid.map(a=>{const left=(dateMs(a.start_date)-min)/span*100,width=Math.max(1,(dateMs(a.finish_date)-dateMs(a.start_date)+86400000)/span*100);const cls=a.percent===100?'done':a.type==='Milestone'?'critical':'';return '<div class="ganttrow"><div class="ganttname"><b>'+esc(a.code)+'</b>　'+esc(a.name)+'</div><div class="timeline"><div class="bar '+cls+'" style="left:'+left+'%;width:'+width+'%"><em>'+a.percent+'%</em></div></div></div>';}).join('');
}
function show(v){view=v;document.querySelectorAll('.view').forEach(e=>e.classList.toggle('hidden',e.id!==v));document.querySelectorAll('.nav').forEach(e=>e.classList.toggle('active',e.dataset.view===v));const names={dashboard:['Project Dashboard','Portfolio overview and schedule performance'],projects:['Projects / EPS','Enterprise project structure'],activities:['Activities','Activity register and scheduling details'],gantt:['Gantt Chart','Time-scaled activity view'],resources:['Resources','Resource management'],reports:['Reports & Export','Project data and reporting']};$('pageTitle').textContent=names[v][0];$('subtitle').textContent=names[v][1];$('crumb').textContent=v.toUpperCase();}
document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>show(b.dataset.view));
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>show(b.dataset.go));
$('projectSelect').onchange=async e=>{selected=Number(e.target.value);activities=await window.pm.activities(selected);render();};
document.addEventListener('click',async e=>{
 const p=e.target.closest('[data-project]');if(p){selected=Number(p.dataset.project);await refresh();show('dashboard');}
 const edit=e.target.closest('[data-edit]');if(edit){const a=activities.find(x=>x.id===Number(edit.dataset.edit));fillActivity(a);}
 const del=e.target.closest('[data-delete]');if(del&&confirm('Delete this activity?')){await window.pm.deleteActivity(Number(del.dataset.delete));await refresh();}
});
$('newProject').onclick=()=>$('projectDialog').showModal();
$('projectForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),id=await window.pm.addProject(Object.fromEntries(f));$('projectDialog').close();e.target.reset();selected=id;await refresh();show('activities');};
$('newActivity').onclick=()=>fillActivity(null);
function fillActivity(a){const f=$('activityForm');f.reset();f.elements.id.value=a?.id||'';$('activityDialogTitle').textContent=a?'Edit activity':'Add activity';for(const k of ['name','wbs','code','start_date','finish_date','duration','percent','predecessor','type'])if(a)f.elements[k].value=a[k]??'';$('activityDialog').showModal();}
$('activityForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),a=Object.fromEntries(f);a.project_id=selected;a.id=Number(a.id);if(a.id)await window.pm.updateActivity(a);else await window.pm.addActivity(a);$('activityDialog').close();await refresh();};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('exportCsv').onclick=()=>window.pm.exportCsv(activities);
refresh();
