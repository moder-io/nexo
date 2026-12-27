const assert = require('node:assert/strict');
const { test } = require('node:test');
const { filterEntries, sortEntries } = require('../src/lib/smb-list.ts');

const folder = { name: 'Vídeos', size: 4096, directory: true };
const ten = { name: 'vídeo10.mp4', size: 120, directory: false };
const two = { name: 'vi\u0301deo2.mp4', size: 120, directory: false };
const large = { name: 'Zeta-año.zip', size: 800, directory: false };
const entries = Object.freeze([ten, folder, large, two]);

test('ordena nombres con números y respeta la preferencia de carpetas', () => {
  assert.deepEqual(sortEntries(entries, 'Nombre', true), [folder, two, ten, large]);
  assert.deepEqual(sortEntries(entries, 'Nombre', false), [two, ten, folder, large]);
});

test('ordena por tamaño descendente y desempata por nombre sin mezclar directorios', () => {
  assert.deepEqual(sortEntries(entries, 'Tamaño', false), [large, two, ten, folder]);
  assert.deepEqual(sortEntries(entries, 'Tamaño', true), [folder, large, two, ten]);
});

test('combina tipo y búsqueda sin tildes y suma solo los archivos visibles', () => {
  assert.deepEqual(filterEntries(entries, ' VIDEO ', 'Archivos'), { visible: [ten, two], files: 2, bytes: 240 });
  assert.deepEqual(filterEntries(entries, 'vídeo', 'Carpetas'), { visible: [folder], files: 0, bytes: 0 });
  assert.deepEqual(filterEntries(entries, '', 'Todo'), { visible: entries, files: 3, bytes: 1040 });
});

test('distingue la ñ y admite carpetas vacías y archivos de cero bytes', () => {
  assert.deepEqual(filterEntries(entries, 'ano', 'Todo').visible, []);
  assert.deepEqual(filterEntries([], '', 'Todo'), { visible: [], files: 0, bytes: 0 });
  const empty = { ...large, size: 0 };
  assert.deepEqual(filterEntries([empty], 'añ', 'Todo'), { visible: [empty], files: 1, bytes: 0 });
});

test('invierte nombres y tamaños conservando carpetas y desempates', () => {
  assert.deepEqual(sortEntries(entries, 'Nombre', true, true), [folder, large, ten, two]);
  assert.deepEqual(sortEntries(entries, 'Tamaño', false, true), [two, ten, large, folder]);
  assert.deepEqual(sortEntries(entries, 'Tamaño', true, true), [folder, two, ten, large]);
});
