const test = require('node:test');
const assert = require('node:assert/strict');
test('ProjectMaster package metadata is valid', () => {
  const pkg = require('../package.json');
  assert.equal(pkg.name, 'projectmaster-p6');
  assert.ok(pkg.scripts.start);
  assert.ok(pkg.build.win);
});
