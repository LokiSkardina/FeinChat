const assert = require('node:assert/strict');
const { test } = require('node:test');
const { fetchModels } = require('../electron/models.cjs');

const router = { baseUrl: 'https://openrouter.ai/api/v1', apiKey: 'fixture-router-key' };
const deepSeek = { baseUrl: 'https://api.deepseek.com', apiKey: 'fixture-deepseek-key' };

test('model catalogs use two distinct authorized GET requests and prefer text without hiding unknown models', async (t) => {
  const seen = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    seen.push([url.href, options.method, options.redirect, options.headers.Authorization]);
    assert.equal(options.body, undefined);
    if (url.hostname === 'api.deepseek.com') {
      return Response.json({ data: [{ id: 'fixture-chat', name: 'Chat' }] });
    }
    return Response.json({ data: [
      { id: 'fixture/image', architecture: { input_modalities: ['text'], output_modalities: ['image'] } },
      { id: 'fixture/unknown' }, { id: '' }, null,
      { id: 'fixture/text', name: 'Text chat', architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] } },
      { id: 'fixture/text', name: 'Duplicate' },
    ] });
  });
  assert.deepEqual(await fetchModels(router), [
    { id: 'fixture/text', name: 'Text chat' }, { id: 'fixture/unknown', name: 'fixture/unknown' },
    { id: 'fixture/image', name: 'fixture/image' },
  ]);
  assert.deepEqual(await fetchModels(deepSeek), [{ id: 'fixture-chat', name: 'Chat' }]);
  assert.deepEqual(seen, [
    ['https://openrouter.ai/api/v1/models', 'GET', 'manual', 'Bearer fixture-router-key'],
    ['https://api.deepseek.com/models', 'GET', 'manual', 'Bearer fixture-deepseek-key'],
  ]);
});

test('Together supports the documented direct list with display names and chat types', async (t) => {
  t.mock.method(global, 'fetch', async () => Response.json([
    { id: 'fixture/embed', type: 'embedding' },
    { id: 'fixture/chat', type: 'chat', display_name: 'Chat name' },
  ]));
  assert.deepEqual(await fetchModels({ baseUrl: 'https://api.together.ai/v1', apiKey: 'fixture-together-key' }), [
    { id: 'fixture/chat', name: 'Chat name' }, { id: 'fixture/embed', name: 'fixture/embed' },
  ]);
});

test('redirects and HTTP errors never forward bearer values or expose response detail', async (t) => {
  const mock = t.mock.method(global, 'fetch', async () => Response.redirect('https://unrelated.example/models'));
  await assert.rejects(fetchModels(router), /catalog returned a redirect/i);
  assert.equal(mock.mock.callCount(), 1);
  mock.mock.mockImplementation(async () => Response.json({ error: `Rejected ${router.apiKey}` }, { status: 401 }));
  await assert.rejects(fetchModels(router), (error) => {
    assert.match(error.message, /HTTP 401/);
    assert.equal(error.message.includes(router.apiKey), false);
    return true;
  });
});

test('missing keys and unsafe catalog URLs are rejected before the request', async (t) => {
  const mock = t.mock.method(global, 'fetch', async () => Response.json({ data: [] }));
  for (const baseUrl of ['http://example.test', 'https://user:pass@example.test', 'https://example.test/?secret=1']) {
    await assert.rejects(fetchModels({ ...router, baseUrl }), /valid HTTPS Base URL/);
  }
  await assert.rejects(fetchModels({ ...router, apiKey: '' }), /Add an API key/);
  assert.equal(mock.mock.callCount(), 0);
});

test('Morph uses manual model IDs when no model-list contract is documented', async (t) => {
  const mock = t.mock.method(global, 'fetch', async () => Response.json({ data: [] }));
  await assert.rejects(fetchModels({ baseUrl: 'https://api.morphllm.com/v1', apiKey: 'fixture-morph-key' }), /Enter a model ID manually/);
  assert.equal(mock.mock.callCount(), 0);
});

test('empty catalogs are valid, malformed responses are rejected, and successful responses cannot echo the saved key', async (t) => {
  const mock = t.mock.method(global, 'fetch', async () => Response.json({ data: [] }));
  assert.deepEqual(await fetchModels(router), []);
  mock.mock.mockImplementation(async () => new Response('not json'));
  await assert.rejects(fetchModels(router), /invalid model catalog/);
  mock.mock.mockImplementation(async () => Response.json({ data: [
    { id: 'fixture/text', name: `Bearer ${router.apiKey}` }, { id: router.apiKey },
    { id: 'fixture/other', name: router.apiKey.replace('-', '-\u0000') },
  ] }));
  assert.deepEqual(await fetchModels(router), [
    { id: 'fixture/text', name: 'fixture/text' }, { id: 'fixture/other', name: 'fixture/other' },
  ]);
});

test('catalog reads reject oversize responses and support cancellation', async (t) => {
  const mock = t.mock.method(global, 'fetch', async () => new Response(new Uint8Array(8 * 1024 * 1024 + 1)));
  await assert.rejects(fetchModels(router), /catalog is too large/);
  mock.mock.mockImplementation(async (_url, { signal }) => {
    signal.throwIfAborted();
    assert.fail('Expected an aborted fetch');
  });
  await assert.rejects(fetchModels(router, { signal: AbortSignal.abort() }), /request canceled/);
});
