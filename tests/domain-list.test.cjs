const assert = require('node:assert/strict');
const { test } = require('node:test');
const { filterRules } = require('../src/lib/domain-list.ts');

test('Pi-hole combina dominio, lista y estado sin asumir estados ausentes', () => {
  const rules = [
    { type: 'deny', domain: 'uno.test', enabled: false },
    { type: 'allow', domain: 'UNO.test', enabled: true, readonly: true },
    { type: 'allow', domain: 'dos.test' },
  ];
  assert.deepEqual(filterRules(rules, '', 'all', 'Cualquier estado'), rules);
  assert.deepEqual(filterRules(rules, ' UNO ', 'allow', 'Activas'), [rules[1]]);
  assert.deepEqual(filterRules(rules, '', 'all', 'Desactivadas'), [rules[0]]);
  assert.deepEqual(filterRules(rules, 'dos', 'allow', 'Activas'), []);
  assert.deepEqual(filterRules(rules, 'uno', 'deny', 'Activas'), []);
});
