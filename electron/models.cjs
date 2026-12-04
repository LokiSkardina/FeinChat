const { UserError, requireInput } = require('./input.cjs');

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_MODELS = 5000;
const CATALOG_TIMEOUT = 15_000;
const TOGETHER_ORIGIN = 'https://api.together.ai';
const OPEN_UNCENSORED_ORIGIN = 'https://api.openuncensored.com';

async function readCatalogResponse(response) {
  requireInput(response.body, 'The API returned no model catalog.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let source = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      requireInput(bytes <= MAX_BYTES, 'The API model catalog is too large.');
      source += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  try {
    return JSON.parse(source + decoder.decode());
  } catch {
    throw new UserError('The API returned an invalid model catalog.');
  }
}

function modelRank(model, origin) {
  const input = model.input_modalities ?? model.architecture?.input_modalities;
  const output = model.output_modalities ?? model.architecture?.output_modalities;
  const known = [input, output].filter((list) => Array.isArray(list) && list.length > 0);
  if (known.some((list) => !list.includes('text'))) return 2;
  if (Array.isArray(output) && output.includes('text')) return 0;
  if (origin === OPEN_UNCENSORED_ORIGIN && model.modality === 'text') return 0;
  if (origin === OPEN_UNCENSORED_ORIGIN && ['image', 'audio', 'video'].includes(model.modality)) return 2;
  if (origin === TOGETHER_ORIGIN && model.type === 'chat') return 0;
  if (origin === TOGETHER_ORIGIN && ['image', 'embedding', 'moderation', 'rerank', 'audio', 'transcribe', 'video'].includes(model.type)) return 2;
  return 1;
}

function modelList(payload, origin, apiKey) {
  // Together's models endpoint returns the list directly. OpenAI-compatible APIs ordinarily wrap it in data.
  const items = origin === TOGETHER_ORIGIN && Array.isArray(payload) ? payload : payload?.data;
  requireInput(Array.isArray(items) && !payload.error, 'The API returned an unsupported model catalog format.');
  const models = new Map();
  for (const item of items) {
    const id = item?.id;
    if (typeof id !== 'string' || !id || id !== id.trim() || id.length > 256 ||
      /[\u0000-\u001f\u007f]/u.test(id) || id.includes(apiKey)) continue;
    const rank = modelRank(item, origin);
    if (models.has(id) && models.get(id).rank <= rank) continue;
    const rawName = item.name ?? item.display_name;
    const name = typeof rawName === 'string'
      ? rawName.replace(/\s+/gu, ' ').replace(/[\u0000-\u001f\u007f]/gu, '').trim() : '';
    models.set(id, { id, name: name && !name.includes(apiKey) ? name.slice(0, 256) : id, rank });
  }
  return Array.from(models.values()).sort((a, b) => a.rank - b.rank)
    .slice(0, MAX_MODELS).map(({ id, name }) => ({ id, name }));
}

async function fetchModels(provider, { signal } = {}) {
  const apiKey = provider?.apiKey;
  requireInput(typeof apiKey === 'string' && /^[\x21-\x7e]+$/.test(apiKey), 'Add an API key to this connection before refreshing models.');
  const url = URL.parse(provider.baseUrl);
  requireInput(url?.protocol === 'https:' && url.hostname && !url.username && !url.password && !url.search && !url.hash,
    'Enter a valid HTTPS Base URL to load models.');
  // Morph documents Chat Completions but does not publish a model-list contract for this endpoint.
  requireInput(url.origin !== 'https://api.morphllm.com', 'Model discovery is unavailable for Morph. Enter a model ID manually.');
  url.pathname = url.pathname.replace(/\/+$/, '') + '/models';
  const timeout = AbortSignal.timeout(CATALOG_TIMEOUT);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    const response = await fetch(url, {
      method: 'GET', redirect: 'manual', signal: requestSignal,
      headers: { Accept: 'application/json', Authorization: 'Bearer ' + apiKey },
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      if (response.status >= 300 && response.status < 400) {
        throw new UserError('The model catalog returned a redirect. Check the HTTPS Base URL.');
      }
      throw new UserError(`Could not load models (HTTP ${response.status}). You can enter a model ID manually.`);
    }
    return modelList(await readCatalogResponse(response), url.origin, apiKey);
  } catch (error) {
    if (error instanceof UserError) throw error;
    if (signal?.aborted) throw new UserError('Model catalog request canceled.');
    if (timeout.aborted) throw new UserError('The model catalog request timed out.');
    throw new UserError('Could not reach the model catalog. Check the connection or enter a model ID manually.');
  }
}

module.exports = { fetchModels };
