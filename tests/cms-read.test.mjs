import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCmsResource } from '../scripts/cms-read.mjs';

const config = { baseUrl: 'https://example.invalid', key: 'fixture', resource: 'field_notes', query: 'select=*&order=published_at.asc' };
const response = (rows) => Response.json(rows);

test('CMS reads preserve the request and response', async (t) => {
  const expected = [{ id: 'first' }, { id: 'second' }];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url, 'https://example.invalid/rest/v1/field_notes?select=*&order=published_at.asc');
    assert.deepEqual(opts.headers, { apikey: 'fixture', Authorization: 'Bearer fixture', Accept: 'application/json' });
    assert.ok(opts.signal instanceof AbortSignal);
    return response(expected);
  });
  assert.deepEqual(await readCmsResource(config), expected);
});

test('recovers from a timeout, transport failure or transient service error', async (t) => {
  const handler = t.mock.method(globalThis, 'fetch', async () => {
    if (handler.mock.callCount() === 0) throw new DOMException('test timeout', 'TimeoutError');
    if (handler.mock.callCount() === 1) return new Response('', { status: 503 });
    return response([{ id: 'recovered' }]);
  });
  assert.deepEqual(await readCmsResource(config), [{ id: 'recovered' }]);
  assert.equal(handler.mock.callCount(), 3);
});

test('never retries authorization errors or logs their bodies', async (t) => {
  const handler = t.mock.method(globalThis, 'fetch', async () => new Response('private diagnostic', { status: 401 }));
  await assert.rejects(readCmsResource(config), { message: 'Supabase field_notes failed: HTTP 401 (attempt 1)' });
  assert.equal(handler.mock.callCount(), 1);
});

test('respects Retry-After when delay exceeds the build retry budget', async (t) => {
  const handler = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 429, headers: { 'retry-after': '120' } }));
  await assert.rejects(readCmsResource(config), { message: 'Supabase field_notes failed: HTTP 429 (attempt 1)' });
  assert.equal(handler.mock.callCount(), 1);
});

test('fails rather than treating malformed data as empty or retrying forever', async (t) => {
  const handler = t.mock.method(globalThis, 'fetch', async () => response({ error: 'unexpected' }));
  await assert.rejects(readCmsResource(config), /non-array JSON response/);
  assert.equal(handler.mock.callCount(), 1);
  handler.mock.mockImplementation(async () => { throw new TypeError('private transport diagnostic'); });
  await assert.rejects(readCmsResource(config), { message: 'Supabase field_notes failed: network error (attempt 3)' });
  assert.equal(handler.mock.callCount(), 4);
});
