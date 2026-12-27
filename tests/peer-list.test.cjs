const assert = require('node:assert/strict');
const { test } = require('node:test');
const { listPeers, isRecent } = require('../src/lib/peer-list.ts');

const recent = { publicKey: 'a', allowedIps: ['10.0.0.1/32'], lastHandshake: 999, receivedBytes: 9, sentBytes: 1 };
const paused = { ...recent, publicKey: 'b', paused: true, endpoint: 'vpn.test', lastHandshake: 1000, sentBytes: 5 };
const never = { ...recent, publicKey: 'c', lastHandshake: 0, receivedBytes: 0 };
const peers = Object.freeze([never, recent, paused]);
const list = (filter, query = '', order = 'Original') => listPeers(peers, 1000000, query, filter, order);

test('el contacto reciente excluye pausas, relojes adelantados y el límite de tres minutos', () => {
  assert.deepEqual(list('Recientes'), [recent]);
  assert.equal(isRecent(recent, 1179000), false);
  assert.equal(isRecent(recent, 1178999), true);
  assert.equal(isRecent(recent, 998000), false);
  assert.equal(isRecent(never, 5000), false);
});

test('combina búsquedas con estado y orden sin alterar la instantánea', () => {
  assert.deepEqual(list('Sin contacto', '10.0.'), [never]);
  assert.deepEqual(list('Pausados', ' VPN '), [paused]);
  assert.deepEqual(list('Todos', '', 'Último contacto'), [paused, recent, never]);
  assert.deepEqual(list('Todos', '', 'Más tráfico'), [paused, recent, never]);
  assert.deepEqual(list('Todos'), peers);
});
