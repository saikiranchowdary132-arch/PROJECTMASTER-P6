const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('ProjectMaster package metadata is valid', () => {
  const pkg = require('../package.json');
  assert.equal(pkg.name, 'projectmaster-p6');
  assert.ok(pkg.scripts.start);
  assert.ok(pkg.scripts.test);
  assert.ok(pkg.build.win);
});

test('WebSocket transport dependency is installed and declared', () => {
  const pkg = require('../package.json');
  assert.ok(pkg.dependencies.ws, 'ws must be a production dependency for the Electron runtime');
  assert.equal(pkg.dependencies['@supabase/supabase-js'], '2.109.0', 'pin Supabase to the last Node 20-supported version');
  const WebSocket = require('ws');
  assert.equal(typeof WebSocket, 'function');
});

test('Supabase Realtime uses the ws transport in Electron', () => {
  const main = fs.readFileSync(require.resolve('../src/main.js'), 'utf8');
  assert.match(main, /const WebSocket = require\(['"]ws['"]\)/);
  assert.match(main, /realtime\s*:\s*\{\s*transport\s*:\s*WebSocket\s*\}/);
  assert.match(main, /globalThis\.WebSocket = WebSocket/);
});

test('Supabase client initializes under the Electron Node.js 20 runtime', () => {
  const { createClient } = require('@supabase/supabase-js');
  const WebSocket = require('ws');
  const client = createClient(
    'https://example.supabase.co',
    'sb_publishable_test_key',
    { realtime: { transport: WebSocket } }
  );
  assert.ok(client, 'Supabase client should initialize without native WebSocket errors');
  assert.equal(typeof client.from, 'function');
});

const { calculateSchedule } = require('../src/scheduler');

test('CPM engine calculates a finish-to-start chain and critical path', () => {
  const result = calculateSchedule([
    { activity_code: 'A', duration: 3, start_date: '2027-01-04' },
    { activity_code: 'B', duration: 2, predecessor: 'A' },
    { activity_code: 'C', duration: 1, predecessor: 'B' }
  ]);
  assert.deepEqual(result.map(x => [x.id,x.start_date,x.finish_date]), [
    ['A','2027-01-04','2027-01-06'],
    ['B','2027-01-07','2027-01-08'],
    ['C','2027-01-11','2027-01-11']
  ]);
  assert.ok(result.every(x => x.critical));
});

test('CPM engine supports relationship type and lag', () => {
  const result = calculateSchedule([
    { activity_code: 'A', duration: 2, start_date: '2027-01-04' },
    { activity_code: 'B', duration: 1, predecessor: 'A:FS+2' }
  ]);
  assert.equal(result[1].start_date, '2027-01-08');
});

test('CPM engine rejects cycles and missing predecessors', () => {
  assert.throws(() => calculateSchedule([
    { activity_code: 'A', duration: 1, predecessor: 'B' },
    { activity_code: 'B', duration: 1, predecessor: 'A' }
  ]), /cycle/i);
  assert.throws(() => calculateSchedule([
    { activity_code: 'A', duration: 1, predecessor: 'MISSING' }
  ]), /not found/i);
});

test('project switching refreshes every project-scoped module and reports schema errors', () => {
  const app = fs.readFileSync(require.resolve('../src/app.js'), 'utf8');
  assert.match(app, /projectSelect'\)\.onchange=async e=>\{selected=e\.target\.value;try/);
  assert.match(app, /await loadFeatureData\(\)/);
  assert.match(app, /Some project modules could not load/);
});

test('full-build migration enables project-scoped RLS on every added table', () => {
  const sql = fs.readFileSync(require.resolve('../supabase/full-build-2.0.0.sql'), 'utf8');
  for (const table of ['project_calendars','activity_relationships','resources','resource_assignments','project_baselines','activity_costs','project_audit_log']) {
    assert.match(sql, new RegExp(table));
  }
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /can_access_project\(project_id\)/i);
  assert.match(sql, /can_edit_project\(project_id\)/i);
});

test('CPM float uses working days and preserves non-critical float', () => {
  const result = calculateSchedule([
    { activity_code: 'A', duration: 3, start_date: '2027-01-04' },
    { activity_code: 'B', duration: 1, predecessor: 'A' },
    { activity_code: 'C', duration: 1, start_date: '2027-01-05' }
  ]);
  const parallel = result.find(x => x.id === 'C');
  assert.equal(parallel.total_float, 2);
  assert.equal(parallel.critical, false);
});

test('CPM engine rejects schedules with no planned start date', () => {
  assert.throws(() => calculateSchedule([
    { activity_code: 'A', duration: 1 },
    { activity_code: 'B', duration: 1, predecessor: 'A' }
  ]), /planned start date/i);
});

test('CPM engine rejects invalid dates and negative durations', () => {
  assert.throws(() => calculateSchedule([
    { activity_code: 'A', duration: 1, start_date: 'not-a-date' }
  ]), /invalid start date/i);
  assert.throws(() => calculateSchedule([
    { activity_code: 'A', duration: -1, start_date: '2027-01-04' }
  ]), /non-negative number/i);
});

const { calculateEarnedValue, levelResources } = require('../src/analytics');
const { parseXer, exportXer, importXer } = require('../src/xer');

test('earned value engine calculates PV, EV, AC and performance indices', () => {
  const r=calculateEarnedValue({dataDate:'2027-01-06',budgetAtCompletion:1000,activities:[
    {budgeted_cost:600,actual_cost:350,percent_complete:50,baseline_start:'2027-01-04',baseline_finish:'2027-01-08'},
    {budgeted_cost:400,actual_cost:100,percent_complete:25,baseline_start:'2027-01-04',baseline_finish:'2027-01-08'}
  ]});
  assert.equal(r.EV,400);assert.equal(r.AC,450);assert.equal(r.CV,-50);
  assert.ok(r.PV>0&&r.PV<1000);assert.equal(r.CPI,400/450);
});
test('resource leveling delays conflicting work to respect resource capacity',()=>{
 const r=levelResources({activities:[
  {id:'A',activity_code:'A',start_date:'2027-01-04',duration:2},
  {id:'B',activity_code:'B',start_date:'2027-01-04',duration:2}
 ],resources:[{id:'R',max_units_per_day:1}],assignments:[
  {activity_id:'A',resource_id:'R',budgeted_units:1},
  {activity_id:'B',resource_id:'R',budgeted_units:1}
 ]});
 assert.equal(r.length,2);assert.equal(r[0].leveled_start,'2027-01-04');assert.equal(r[1].leveled_start,'2027-01-06');
});
test('XER core parser and exporter round-trip project and task records',()=>{
 const source=exportXer({project:{id:'P1',code:'TEST',name:'Test Project',start_date:'2027-01-04',finish_date:'2027-01-08'},activities:[
  {id:'A1',activity_code:'A100',name:'Foundation',start_date:'2027-01-04',finish_date:'2027-01-05',duration:2,percent_complete:50}
 ]});
 const tables=parseXer(source),mapped=importXer(source);
 assert.equal(tables.PROJECT.length,1);assert.equal(tables.TASK.length,1);
 assert.equal(mapped.projects[0].name,'Test Project');assert.equal(mapped.activities[0].activity_code,'A100');
});
