const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pm', {
  cloudStatus:()=>ipcRenderer.invoke('cloud:status'),
  configureCloud:c=>ipcRenderer.invoke('cloud:configure',c),
  signIn:v=>ipcRenderer.invoke('auth:signin',v),
  signUp:v=>ipcRenderer.invoke('auth:signup',v),
  signOut:()=>ipcRenderer.invoke('auth:signout'),
  projects:()=>ipcRenderer.invoke('data:projects'),
  activities:id=>ipcRenderer.invoke('data:activities',id),
  addProject:p=>ipcRenderer.invoke('project:add',p),
  addActivity:a=>ipcRenderer.invoke('activity:add',a),
  updateActivity:a=>ipcRenderer.invoke('activity:update',a),
  deleteActivity:id=>ipcRenderer.invoke('activity:delete',id),
  calculateSchedule:activities=>ipcRenderer.invoke('schedule:calculate',activities),
  exportCsv:rows=>ipcRenderer.invoke('export:csv',rows)
});
