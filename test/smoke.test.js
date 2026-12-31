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
  assert.match(main, /globalThis\\.WebSocket = WebSocket/);
});
