const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { createClient } = require('@supabase/supabase-js');
const WebSocket = require('ws');
const { calculateSchedule } = require('./scheduler');
const { calculateEarnedValue, levelResources } = require('./analytics');
const { importXer, exportXer } = require('./xer');
// Electron 33 uses Node.js 20, which has no built-in WebSocket.
// Provide ws globally as a compatibility fallback for Supabase internals.
if (typeof globalThis.WebSocket === 'undefined') {
  globalThis.WebSocket = WebSocket;
}

let supabase = null;
let config = null;

// Public Supabase client configuration for this ProjectMaster P6 deployment.
// The publishable key is designed for client-side use; database access is protected by RLS.
const DEFAULT_CLOUD_CONFIG = {
  url: 'https://qfpxlspoatjglxsgnujv.supabase.co',
  anonKey: 'sb_publishable_PIe71o7kOZdPQF8_OZCFtg_E-F9Xi8_'
};
const configPath = () => path.join(app.getPath('userData'), 'cloud-config.json');
const sessionPath = () => path.join(app.getPath('userData'), 'cloud-session.json');
const fileStorage = {
  getItem: (key) => { try { const s=JSON.parse(fs.readFileSync(sessionPath(),'utf8')); return s[key] || null; } catch { return null; } },
  setItem: (key,value) => { let s={}; try{s=JSON.parse(fs.readFileSync(sessionPath(),'utf8'));}catch{} s[key]=value; fs.mkdirSync(path.dirname(sessionPath()),{recursive:true}); fs.writeFileSync(sessionPath(),JSON.stringify(s),'utf8'); },
  removeItem: (key) => { let s={}; try{s=JSON.parse(fs.readFileSync(sessionPath(),'utf8'));}catch{} delete s[key]; fs.writeFileSync(sessionPath(),JSON.stringify(s),'utf8'); }
};
function connectCloud(c) {
  if (!c?.url || !c?.anonKey) throw new Error('Enter your Supabase Project URL and anon/public key.');
  const url=new URL(c.url);
  if(url.protocol!=='https:' && url.hostname!=='localhost') throw new Error('Supabase URL must use HTTPS.');
  config={url:c.url.replace(/\/$/,''),anonKey:c.anonKey.trim()};
  fs.mkdirSync(path.dirname(configPath()),{recursive:true});
  fs.writeFileSync(configPath(),JSON.stringify(config),'utf8');
  supabase=createClient(config.url,config.anonKey,{auth:{storage:fileStorage,autoRefreshToken:true,persistSession:true,detectSessionInUrl:false},realtime:{transport:WebSocket}});
  return {configured:true};
}
async function ensureCloud(){ if(!supabase){let c;try{c=JSON.parse(fs.readFileSync(configPath(),'utf8'));}catch{c=DEFAULT_CLOUD_CONFIG;}connectCloud(c);} }
async function user(){await ensureCloud();const {data,error}=await supabase.auth.getUser();if(error)throw error;if(!data.user)throw new Error('Please sign in to continue.');return data.user;}
function result(data,error){if(error)throw error;return data;}
async function rows(query){await user();const {data,error}=await query();return result(data,error);}
function windowCreate() {
  const win = new BrowserWindow({width:1500,height:920,minWidth:1120,minHeight:700,backgroundColor:'#f3f5f8',
    webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false}});
  win.loadFile(path.join(__dirname,'index.html'));
}
ipcMain.handle('cloud:status',async()=>{try{await ensureCloud();const {data:{session}}=await supabase.auth.getSession();return {configured:true,signedIn:!!session,user:session?.user?{email:session.user.email}:null};}catch{return {configured:false,signedIn:false};}});
ipcMain.handle('cloud:configure',(_,c)=>connectCloud(c));
ipcMain.handle('auth:signin',async(_,v)=>{await ensureCloud();const {data,error}=await supabase.auth.signInWithPassword({email:v.email,password:v.password});if(error)throw error;return {email:data.user.email};});
ipcMain.handle('auth:signup',async(_,v)=>{await ensureCloud();const {data,error}=await supabase.auth.signUp({email:v.email,password:v.password});if(error)throw error;return {email:data.user?.email,needsConfirmation:!data.session};});
ipcMain.handle('auth:signout',async()=>{await ensureCloud();const {error}=await supabase.auth.signOut();if(error)throw error;return true;});
ipcMain.handle('data:projects',async()=>rows(()=>supabase.from('projects').select('*').order('created_at',{ascending:false})));
ipcMain.handle('data:activities',async(_,id)=>rows(()=>supabase.from('activities').select('*').eq('project_id',id).order('wbs').order('activity_code')));
ipcMain.handle('project:add',async(_,p)=>{const u=await user();const payload={...p,start_date:p.start_date||null,finish_date:p.finish_date||null,owner_id:u.id};const {data,error}=await supabase.from('projects').insert(payload).select().single();return result(data,error);});
ipcMain.handle('activity:add',async(_,a)=>{await user();const {id,...payload}=a;const {data,error}=await supabase.from('activities').insert(payload).select().single();return result(data,error);});
ipcMain.handle('activity:update',async(_,a)=>{await user();const {id,...payload}=a;const {data,error}=await supabase.from('activities').update(payload).eq('id',id).select().single();return result(data,error);});
ipcMain.handle('activity:delete',async(_,id)=>{await user();const {error}=await supabase.from('activities').delete().eq('id',id);if(error)throw error;return true;});
ipcMain.handle('schedule:calculate',async(_,activities)=>{await user();return calculateSchedule(activities);});
ipcMain.handle('analytics:earned-value',async(_,payload)=>{await user();return calculateEarnedValue(payload);});
ipcMain.handle('resources:level',async(_,payload)=>{await user();return levelResources(payload);});
ipcMain.handle('xer:import',async()=>{await user();const picked=await dialog.showOpenDialog({properties:['openFile'],filters:[{name:'Primavera XER',extensions:['xer']}]});if(picked.canceled||!picked.filePaths[0])return null;const source=fs.readFileSync(picked.filePaths[0],'utf8');return importXer(source);});
ipcMain.handle('xer:export',async(_,payload)=>{await user();const content=exportXer(payload);const picked=await dialog.showSaveDialog({defaultPath:'ProjectMaster-Project.xer',filters:[{name:'Primavera XER',extensions:['xer']}]});if(picked.canceled||!picked.filePath)return false;fs.writeFileSync(picked.filePath,content,'utf8');return true;});
ipcMain.handle('export:csv',async(_,rows)=>{await user();const header=['WBS','Activity ID','Activity Name','Start','Finish','Duration','% Complete','Predecessor','Type'];const esc=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const csv=[header,...rows.map(a=>[a.wbs,a.activity_code,a.name,a.start_date,a.finish_date,a.duration,a.percent_complete,a.predecessor,a.activity_type])].map(r=>r.map(esc).join(',')).join('\r\n');const {filePath}=await dialog.showSaveDialog({defaultPath:'ProjectMaster-Activities.csv',filters:[{name:'CSV',extensions:['csv']}]});if(filePath)fs.writeFileSync(filePath,'\ufeff'+csv,'utf8');return !!filePath;});

const FEATURE_TABLES = new Set(['project_calendars','activity_relationships','resources','resource_assignments','project_baselines','activity_costs','project_audit_log']);
ipcMain.handle('feature:rows',async(_,v)=>{
  if(!FEATURE_TABLES.has(v?.table))throw new Error('Unsupported project data table.');
  if(!v.id)throw new Error('Select a project first.');
  return rows(()=>supabase.from(v.table).select('*').eq('project_id',v.id).order('created_at',{ascending:false}));
});
ipcMain.handle('feature:add',async(_,v)=>{
  if(!FEATURE_TABLES.has(v?.table)||v.table==='project_audit_log'||v.table==='project_baselines')throw new Error('Use the dedicated action for this record type.');
  const u=await user();
  const payload={...v.value,project_id:v.value?.project_id||null};
  if(!payload.project_id)throw new Error('Project ID is required.');
  const {data,error}=await supabase.from(v.table).insert(payload).select().single();
  return result(data,error);
});
ipcMain.handle('feature:update',async(_,v)=>{
  if(!FEATURE_TABLES.has(v?.table)||v.table==='project_audit_log'||v.table==='project_baselines')throw new Error('This record cannot be edited here.');
  await user();
  const payload={...v.value};delete payload.id;delete payload.project_id;
  const {data,error}=await supabase.from(v.table).update(payload).eq('id',v.id).select().single();
  return result(data,error);
});
ipcMain.handle('feature:delete',async(_,v)=>{
  if(!FEATURE_TABLES.has(v?.table)||v.table==='project_audit_log'||v.table==='project_baselines')throw new Error('This record cannot be deleted here.');
  await user();
  const {error}=await supabase.from(v.table).delete().eq('id',v.id);
  if(error)throw error;return true;
});
ipcMain.handle('baseline:save',async(_,v)=>{
  const u=await user();
  if(!v.projectId||!String(v.name||'').trim())throw new Error('Baseline name is required.');
  const {data:acts,error:actError}=await supabase.from('activities').select('*').eq('project_id',v.projectId);
  if(actError)throw actError;
  const {data,error}=await supabase.from('project_baselines').insert({project_id:v.projectId,name:String(v.name).trim(),snapshot:{activities:acts,created_at:new Date().toISOString()},created_by:u.id}).select().single();
  return result(data,error);
});
app.whenReady().then(()=>{windowCreate();app.on('activate',()=>{if(!BrowserWindow.getAllWindows().length)windowCreate();});});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
