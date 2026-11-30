const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { registerHooks } = require('node:module');
const { test } = require('node:test');

// En Node usamos su cliente HTTP para ejecutar el contrato sin el runtime nativo.
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'expo/fetch') {
      return nextResolve('data:text/javascript,export const fetch = globalThis.fetch;', context);
    }
    return nextResolve(specifier, context);
  },
});
const { readPiHole } = require('../src/lib/network-api.ts');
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
    if (request.method === 'POST' && request.url === '/api/auth') {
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
  assert.deepEqual(calls[0], {
    method: 'POST', path: '/api/auth', sid: undefined, body: '{"password":"test-password"}',
  });
  const queries = calls.slice(1, -1);
  assert.deepEqual(queries.map(call => call.path).sort(), Object.keys(replies).sort());
  assert.ok(queries.every(call => call.method === 'GET' && call.sid === 'test-session'));
  assert.deepEqual(calls.at(-1), {
    method: 'DELETE', path: '/api/auth', sid: 'test-session', body: '',
  });
});
