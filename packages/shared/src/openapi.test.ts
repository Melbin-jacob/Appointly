import { describe, expect, it } from 'vitest';

import { ENDPOINTS } from './endpoints';
import { buildOpenApi } from './openapi';

type Doc = {
  openapi: string;
  paths: Record<string, Record<string, Record<string, unknown>>>;
};

const doc = buildOpenApi({
  title: 'API',
  version: '1',
  serverUrl: 'https://x.test/api/v1',
}) as unknown as Doc;

describe('buildOpenApi', () => {
  it('has one operation per registry entry, with unique operation ids', () => {
    const ops = Object.values(doc.paths).flatMap((byMethod) => Object.values(byMethod));
    expect(doc.openapi).toBe('3.1.0');
    expect(ops).toHaveLength(Object.keys(ENDPOINTS).length);
    expect(new Set(ops.map((o) => o.operationId)).size).toBe(ops.length);
  });

  it('turns `:id` into `{id}` path parameters', () => {
    const op = doc.paths['/staff/{id}/time-off/{timeOffId}']?.delete;
    expect(op?.parameters).toEqual([
      expect.objectContaining({ name: 'id', in: 'path', required: true }),
      expect.objectContaining({ name: 'timeOffId', in: 'path', required: true }),
      expect.objectContaining({ name: 'X-Business-Id', in: 'header' }),
    ]);
    expect(op?.responses).toHaveProperty('204');
  });

  it('describes query params, request bodies and public endpoints', () => {
    const list = doc.paths['/appointments']?.get;
    const names = (list?.parameters as { name: string; required: boolean }[]).map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['status', 'limit', 'cursor', 'staffId', 'from', 'to']));
    const booking = doc.paths['/public/bookings']?.post;
    expect(booking?.security).toEqual([]);
    expect(booking?.requestBody).toMatchObject({
      content: { 'application/json': { schema: { type: 'object' } } },
    });
    expect(booking?.parameters).toEqual([
      expect.objectContaining({ name: 'Idempotency-Key', required: true }),
    ]);
    expect(doc.paths['/export/clients.csv']?.get?.responses).toMatchObject({
      200: { content: { 'text/csv': {} } },
    });
  });

  it('is plain JSON (serializable, no functions)', () => {
    expect(JSON.parse(JSON.stringify(doc))).toEqual(doc);
  });
});
