const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { registerHooks } = require('node:module');
const { test } = require('node:test');

// En Node usamos su cliente HTTP para ejecutar el contrato sin el runtime nativo.
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'expo/fetch') {
      return nextResolve('data:text/javascript,export const fetch = (...args) => globalThis.fetch(...args);', context);
    }
    return nextResolve(specifier, context);
  },
});
const { readPiHole, readWireGuard, validateProfile } = require('../src/lib/network-api.ts');
hook.deregister();

test('Pi-hole autentica, consulta el filtro y cierra la sesión', async t => {
  const calls = [];
  const replies = {
    '/api/stats/summary': { queries: { total: 4, blocked: 1 } },
    '/api/dns/blocking': { blocking: 'enabled' },
    '/api/domains': { domains: [] },
  };
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    calls.push({
      method: request.method,
      path: request.url,
      sid: request.headers['x-ftl-sid'],
      body: Buffer.concat(chunks).toString(),
    });
    response.setHeader('Content-Type', 'application/json');
    if (request.method === 'GET' && request.url === '/api/auth') {
      response.writeHead(401).end();
    } else if (request.method === 'POST' && request.url === '/api/auth') {
      response.end(JSON.stringify({ session: { valid: true, sid: 'test-session' } }));
    } else if (request.method === 'DELETE' && request.url === '/api/auth') {
      response.writeHead(204).end();
    } else if (request.method === 'GET' && Object.hasOwn(replies, request.url)) {
      response.end(JSON.stringify(replies[request.url]));
    } else {
      response.writeHead(404).end();
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => new Promise(resolve => server.close(resolve)));

  const snapshot = await readPiHole({
    host: 'http://127.0.0.1:' + server.address().port,
    secret: 'test-password',
  });

  assert.deepEqual(snapshot.blocking, { blocking: 'enabled' });
  assert.deepEqual(calls[0], { method: 'GET', path: '/api/auth', sid: undefined, body: '' });
  assert.deepEqual(calls[1], {
    method: 'POST', path: '/api/auth', sid: undefined, body: '{"password":"test-password"}',
  });
  const queries = calls.slice(2, -1);
  assert.deepEqual(queries.map(call => call.path).sort(), Object.keys(replies).sort());
  assert.ok(queries.every(call => call.method === 'GET' && call.sid === 'test-session'));
  assert.deepEqual(calls.at(-1), {
    method: 'DELETE', path: '/api/auth', sid: 'test-session', body: '',
  });
});

test('Pi-hole acepta una dirección HTTP pegada desde el panel web', () => {
  assert.deepEqual(validateProfile('pihole', { host: ' http://pi.hole:8080/admin/ ', secret: '' }), {
    host: 'http://pi.hole:8080', secret: '',
  });
});

test('Pi-hole conserva el POST de autenticación en una redirección HTTP a HTTPS', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url, method: init.method, body: init.body, sid: init.headers['X-FTL-SID'] });
    const parsed = new URL(url);
    if (parsed.protocol === 'http:') {
      return new Response(null, { status: 301, headers: { Location: 'https://pi.hole:8443/api/auth' } });
    }
    const replies = {
      '/api/auth': { session: { valid: true, sid: 'secure-session' } },
      '/api/stats/summary': { queries: { total: 4, blocked: 1 } },
      '/api/dns/blocking': { blocking: 'enabled' },
      '/api/domains': { domains: [] },
    };
    return init.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json(replies[parsed.pathname]);
  });
  const result = await readPiHole({ host: 'http://pi.hole:8080', secret: 'test-password' });
  assert.equal(result.blocking.blocking, 'enabled');
  assert.deepEqual(calls[0], { url: 'http://pi.hole:8080/api/auth', method: 'GET', body: undefined, sid: undefined });
  assert.deepEqual(calls[1], {
    url: 'https://pi.hole:8443/api/auth', method: 'POST', body: '{"password":"test-password"}', sid: undefined,
  });
  assert.ok(calls.slice(2).every(call => call.url.startsWith('https://pi.hole:8443/') && call.sid === 'secure-session'));
});

test('Pi-hole rechaza la redirección HTTP a otro servidor antes de autenticar', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    new Response(null, { status: 302, headers: { Location: 'https://otro.example/api/auth' } }));
  await assert.rejects(readPiHole({ host: 'http://pi.hole', secret: 'test-password' }), /redirige a otra dirección/);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(fetch.mock.calls[0].arguments[1].body, undefined);
});

test('WireGuard acepta auxiliares anteriores y rechaza clientes ambiguos o mal formados', async t => {
  const peer = { publicKey: 'a', allowedIps: [], paused: false, lastHandshake: 0, receivedBytes: 2, sentBytes: 1 };
  let peers = [peer];
  t.mock.method(globalThis, 'fetch', async () => Response.json({ interface: 'wg0', peers }));
  const read = () => readWireGuard({ host: 'https://vpn.test', secret: 'test' });
  assert.deepEqual((await read()).peers, peers);
  for (const change of [{ allowedIps: [null] }, { endpoint: 4 }, { paused: 'false' }, { receivedBytes: -1 },
    { lastHandshake: 1e15 }, { publicKey: '' }, { sentBytes: null }, { keepaliveSeconds: -2 }]) {
    peers = [{ ...peer, ...change }];
    await assert.rejects(read(), /WireGuard/);
  }
  peers = [peer, peer];
  await assert.rejects(read(), /WireGuard/);
});
