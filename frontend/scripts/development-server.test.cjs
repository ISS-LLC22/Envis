'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const http = require('node:http');
const { createDevelopmentServer } = require('./start.cjs');

function request(port, url, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname: '127.0.0.1', port, path: url, headers }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
    });
    req.setTimeout(20_000, () => req.destroy(new Error('Development request timed out')));
    req.on('error', reject);
  });
}

test('patched server compiles the actual app, serves its bundle and denies foreign requests', { timeout: 90_000 }, async () => {
  const server = createDevelopmentServer({ port: 0 });
  const compiled = new Promise((resolve, reject) => {
    server.compiler.hooks.failed.tap('EnvisDevelopmentBoundary', reject);
    server.compiler.hooks.done.tap('EnvisDevelopmentBoundary', stats => {
      if (stats.hasErrors()) reject(new Error(stats.toString({ all: false, errors: true })));
      else resolve(stats);
    });
  });
  // Attach the rejection observer before startup can cause an error callback.
  compiled.catch(() => {});
  try {
    await server.start();
    await compiled;
    const address = server.server.address();
    assert.equal(address.address, '127.0.0.1');
    const page = await request(address.port, '/');
    assert.equal(page.status, 200);
    assert.match(page.text, /id="root"/);
    const bundle = await request(address.port, '/static/js/bundle.js');
    assert.equal(bundle.status, 200);
    assert.match(bundle.text, /AI processing unavailable/);
    assert.notEqual(bundle.headers['access-control-allow-origin'], '*');
    const deepRoute = await request(address.port, '/records/example', { Accept: 'text/html' });
    assert.equal(deepRoute.status, 200);
    assert.match(deepRoute.text, /id="root"/);
    for (const headers of [
      { Host: 'foreign.example.invalid' },
      { Origin: 'https://foreign.example.invalid' },
      { Origin: 'null' },
      { Origin: `http://127.0.0.1:${address.port + 1}` },
      { 'Sec-Fetch-Site': 'cross-site' },
    ]) {
      for (const url of ['/', '/static/js/bundle.js', '/__get-internal-source?fileName=bad']) {
        const denied = await request(address.port, url, headers);
        assert.equal(denied.status, 403, `${url} must reject a foreign request`);
        assert.doesNotMatch(denied.text, /AI processing unavailable|id="root"/);
      }
    }
    const permitted = await request(address.port, '/', { Origin: `http://localhost:${address.port}` });
    assert.equal(permitted.status, 200);
  } finally {
    await server.stop();
    await new Promise(resolve => server.compiler.close(resolve));
  }
});

test('invalid development ports fail before a compiler or listener is created', () => {
  for (const port of [-1, 65536, NaN, 3.5, '3000']) assert.throws(() => createDevelopmentServer({ port }), /PORT/);
});
