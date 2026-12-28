const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const Database = require('better-sqlite3');

let db;
function initDb() {
  const dir = app.getPath('userData');
  fs.mkdirSync(dir, { recursive: true });
  db = new Database(path.join(dir, 'projectmaster.db'));
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, code TEXT,
      start_date TEXT, finish_date TEXT, status TEXT DEFAULT 'Active',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL,
      wbs TEXT DEFAULT '1.0', code TEXT, name TEXT NOT NULL,
      start_date TEXT, finish_date TEXT, duration REAL DEFAULT 1,
      percent REAL DEFAULT 0, predecessor TEXT DEFAULT '',
      type TEXT DEFAULT 'Task', FOREIGN KEY(project_id) REFERENCES projects(id)
    );
  `);
  if (!db.prepare('SELECT COUNT(*) n FROM projects').get().n) {
    const p = db.prepare('INSERT INTO projects(name,code,start_date,finish_date) VALUES(?,?,?,?)')
      .run('Sample Office Construction', 'DEMO-001', '2027-01-05', '2027-05-28');
    const add = db.prepare('INSERT INTO activities(project_id,wbs,code,name,start_date,finish_date,duration,percent,predecessor,type) VALUES(?,?,?,?,?,?,?,?,?,?)');
    [
      ['1.0','A100','Site preparation','2027-01-05','2027-01-16',10,100,'','Task'],
      ['1.1','A110','Foundation works','2027-01-19','2027-02-13',20,65,'A100','Task'],
      ['1.2','A120','Structural frame','2027-02-16','2027-03-20',25,25,'A110','Task'],
      ['1.3','A130','MEP installation','2027-03-23','2027-04-24',25,0,'A120','Task'],
      ['1.4','A140','Final handover','2027-05-28','2027-05-28',0,0,'A130','Milestone']
    ].forEach(a=>add.run(p.lastInsertRowid,...a));
  }
}
function windowCreate() {
  const win = new BrowserWindow({ width: 1500, height: 920, minWidth: 1120, minHeight: 700,
    backgroundColor: '#f3f5f8', webPreferences: { preload: path.join(__dirname,'preload.js'), contextIsolation: true, nodeIntegration: false } });
  win.loadFile(path.join(__dirname,'index.html'));
}
ipcMain.handle('data:projects',()=>db.prepare('SELECT * FROM projects ORDER BY id DESC').all());
ipcMain.handle('data:activities',(_,id)=>db.prepare('SELECT * FROM activities WHERE project_id=? ORDER BY wbs, id').all(id));
ipcMain.handle('project:add',(_,p)=>{ const r=db.prepare('INSERT INTO projects(name,code,start_date,finish_date) VALUES(?,?,?,?)').run(p.name,p.code||'',p.start_date||'',p.finish_date||''); return r.lastInsertRowid; });
ipcMain.handle('activity:add',(_,a)=>{ const r=db.prepare('INSERT INTO activities(project_id,wbs,code,name,start_date,finish_date,duration,percent,predecessor,type) VALUES(?,?,?,?,?,?,?,?,?,?)').run(a.project_id,a.wbs||'1.0',a.code||'',a.name,a.start_date||'',a.finish_date||'',Number(a.duration)||1,Number(a.percent)||0,a.predecessor||'',a.type||'Task'); return r.lastInsertRowid; });
ipcMain.handle('activity:update',(_,a)=>db.prepare('UPDATE activities SET wbs=?,code=?,name=?,start_date=?,finish_date=?,duration=?,percent=?,predecessor=?,type=? WHERE id=?').run(a.wbs,a.code,a.name,a.start_date,a.finish_date,Number(a.duration)||0,Number(a.percent)||0,a.predecessor,a.type,a.id).changes);
ipcMain.handle('activity:delete',(_,id)=>db.prepare('DELETE FROM activities WHERE id=?').run(id).changes);
ipcMain.handle('export:csv',async(_,rows)=>{
  const header=['WBS','Activity ID','Activity Name','Start','Finish','Duration','% Complete','Predecessor','Type'];
  const esc=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const csv=[header,...rows.map(a=>[a.wbs,a.code,a.name,a.start_date,a.finish_date,a.duration,a.percent,a.predecessor,a.type])].map(r=>r.map(esc).join(',')).join('\r\n');
  const {filePath}=await dialog.showSaveDialog({defaultPath:'ProjectMaster-Activities.csv',filters:[{name:'CSV',extensions:['csv']}]});
  if(filePath) fs.writeFileSync(filePath,'\ufeff'+csv,'utf8');
  return !!filePath;
});
app.whenReady().then(()=>{initDb();windowCreate();app.on('activate',()=>{if(!BrowserWindow.getAllWindows().length)windowCreate();});});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
app.on('before-quit',()=>{if(db)db.close();});
