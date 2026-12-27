const assert = require('node:assert/strict');
const { test } = require('node:test');
const { listServers } = require('../src/lib/ssh-list.ts');

const ten = { id: 'legacy', profile: { host: 'nas10', user: 'ana', port: '22', secret: 'oculto' } };
const two = { id: '2', profile: { name: 'NAS2', host: 'cabaña', user: 'José', port: '2222' } };
const servers = Object.freeze([ten, two]);

test('SSH combina términos visibles y excluye credenciales de la búsqueda', () => {
  assert.deepEqual(listServers(servers, '  JOSE  2222 nas ', false), [two]);
  for (const query of ['oculto', 'cabana', 'legacy']) assert.deepEqual(listServers(servers, query, false), []);
});

test('SSH ordena por alias o host sin perder el orden guardado', () => {
  assert.deepEqual(listServers(servers, '', true), [two, ten]);
  assert.deepEqual(listServers(servers, '', false), servers);
});
