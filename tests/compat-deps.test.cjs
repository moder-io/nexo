const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { promisify } = require('node:util');

test('el analizador de enlaces de Expo decodifica caracteres Unicode', () => {
  const query = require('query-string');
  assert.equal(query.parse('perfil=Pe%C3%B1a').perfil, 'Peña');
});

test('Metro lee las dimensiones de un recurso local', async () => {
  const { getAssetData } = require('metro/private/Assets');
  const icon = 'assets/icon.png';
  const data = await getAssetData(path.resolve(icon), icon, [], 'android', '/assets');
  assert.ok(data.width > 0 && data.height > 0);
});

test('test-exclude y rimraf mantienen la selección de archivos por patrón', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexo-glob-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'ejemplo.js'), '');
  fs.writeFileSync(path.join(dir, 'conservar.txt'), '');
  const TestExclude = require('test-exclude');
  const filter = new TestExclude({ cwd: dir });
  assert.deepEqual(filter.globSync(), ['ejemplo.js']);
  assert.deepEqual(await filter.glob(), ['ejemplo.js']);
  const remove = promisify(require('rimraf'));
  await remove(path.join(dir, '*.js').split(path.sep).join('/'));
  assert.deepEqual(fs.readdirSync(dir), ['conservar.txt']);
});
