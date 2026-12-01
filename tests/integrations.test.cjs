const assert = require('node:assert/strict');
const { test } = require('node:test');
const { refreshAfterChange } = require('../src/lib/refresh-after-change.ts');
const { loadSsh, sshIndex } = require('../src/lib/ssh-storage.ts');

test('un cambio rechazado conserva el estado y evita la consulta posterior', async () => {
  const rejection = new Error('Cambio rechazado');
  const unexpected = () => assert.fail('El estado anterior debe conservarse');
  await assert.rejects(refreshAfterChange(async () => { throw rejection; }, unexpected, unexpected, unexpected), rejection);
});

test('un cambio confirmado invalida los datos antiguos aunque falle la consulta', async () => {
  let snapshot = 'anterior';
  await assert.rejects(refreshAfterChange(
    async () => {},
    async () => { throw new Error('Sin conexión'); },
    () => assert.fail('La consulta falló'),
    () => { snapshot = null; },
  ), /El servidor confirmó el cambio/);
  assert.equal(snapshot, null);
});

test('un cambio confirmado muestra los datos de la nueva consulta', async () => {
  const events = [];
  await refreshAfterChange(
    async () => events.push('cambio'),
    async () => { events.push('consulta'); return 'actual'; },
    snapshot => events.push(snapshot),
    () => events.push('invalidación'),
  );
  assert.deepEqual(events, ['cambio', 'invalidación', 'consulta', 'actual']);
});

const legacyProfile = JSON.stringify({ host: 'raspberry.local' });

test('se puede leer el perfil SSH de una instalación anterior sin índice', async () => {
  const getItem = async key => key === 'nexo.integration.v1.ssh' ? legacyProfile : null;
  assert.deepEqual(await loadSsh(getItem, JSON.parse), {
    entries: [{ id: 'legacy', profile: { host: 'raspberry.local' } }],
    failed: false,
  });
});

test('el índice SSH conserva el perfil anterior e ignora duplicados y registros ilegibles', async () => {
  const store = {
    [sshIndex]: JSON.stringify(['legacy', '10', '10', '11']),
    'nexo.integration.v1.ssh': legacyProfile,
    'nexo.ssh.v2.10': JSON.stringify({ host: 'server.local' }),
    'nexo.ssh.v2.11': 'corrupt',
  };
  const result = await loadSsh(async key => store[key] ?? null, JSON.parse);
  assert.deepEqual(result.entries.map(({ id }) => id), ['legacy', '10']);
  assert.equal(result.failed, true);
});

test('Samba conserva la confirmación de escritura cuando falla el listado', async () => {
  const events = [];
  await refreshAfterChange(
    async () => { events.push('subida confirmada'); },
    async () => { throw new Error('listado no disponible'); },
    () => { events.push('listado actualizado'); },
    () => { events.push('mostrar que el archivo se subió'); },
    () => { events.push('mostrar que el listado necesita actualizarse'); },
  );
  assert.deepEqual(events, [
    'subida confirmada', 'mostrar que el archivo se subió', 'mostrar que el listado necesita actualizarse',
  ]);
});
