import { z } from 'zod';

import { type EndpointDef, ENDPOINTS } from './endpoints';

type JsonSchema = Record<string, unknown>;

export interface OpenApiInfo {
  title: string;
  version: string;
  /** Absolute API base, e.g. `https://app.example.com/api/v1`. */
  serverUrl: string;
}

/** JSON Schema for one side of a schema: what the server accepts (input) or sends (output). */
function jsonSchema(schema: z.ZodType, io: 'input' | 'output'): JsonSchema {
  const { $schema: _drop, ...rest } = z.toJSONSchema(schema, {
    io,
    unrepresentable: 'any',
    target: 'draft-2020-12',
  });
  return rest;
}

/** An object schema's properties as OpenAPI parameters (`in: path | query`). */
function parameters(schema: z.ZodType | undefined, where: 'path' | 'query'): JsonSchema[] {
  if (!schema) return [];
  const s = jsonSchema(schema, 'input');
  const props = (s.properties ?? {}) as Record<string, JsonSchema>;
  const required = new Set((s.required ?? []) as string[]);
  return Object.entries(props).map(([name, prop]) => {
    // Repeated keys (`?status=a&status=b`) carry arrays; OpenAPI's default `form`+`explode` style says so.
    const { description, ...schemaOnly } = prop;
    return {
      name,
      in: where,
      required: where === 'path' || required.has(name),
      ...(typeof description === 'string' ? { description } : {}),
      schema: schemaOnly,
    };
  });
}

const errorBody: JsonSchema = {
  type: 'object',
  required: ['error'],
  properties: {
    error: {
      type: 'object',
      required: ['code', 'message'],
      properties: {
        code: { type: 'string', description: 'Stable error code (packages/shared/src/errors.ts).' },
        message: { type: 'string' },
        details: {},
        requestId: { type: 'string' },
      },
    },
  },
};

function toOpenApiPath(path: string): string {
  return path.replace(/:([A-Za-z]+)/g, '{$1}');
}

function operation(name: string, e: EndpointDef): JsonSchema {
  const status = String(e.status ?? 200);
  const success: JsonSchema =
    e.status === 204
      ? { description: 'No content' }
      : e.csv
        ? { description: 'CSV download', content: { 'text/csv': { schema: { type: 'string' } } } }
        : {
            description: 'OK',
            content: { 'application/json': { schema: jsonSchema(e.response, 'output') } },
          };
  const headers: JsonSchema[] = [];
  if (e.auth === 'member')
    headers.push({
      name: 'X-Business-Id',
      in: 'header',
      required: false,
      description: 'Active business; required when the caller belongs to more than one.',
      schema: { type: 'string', format: 'uuid' },
    });
  if (e.idempotencyKey)
    headers.push({ name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string' } });
  const params = [...parameters(e.params, 'path'), ...parameters(e.query, 'query'), ...headers];
  return {
    operationId: name,
    tags: [name.split('.')[0]],
    ...(e.roles ? { description: `Roles: ${e.roles.join(', ')}.` } : {}),
    security: e.auth === 'public' ? [] : [{ bearer: [] }, { cookie: [] }],
    ...(params.length ? { parameters: params } : {}),
    ...(e.body
      ? {
          requestBody: {
            required: true,
            content: { 'application/json': { schema: jsonSchema(e.body, 'input') } },
          },
        }
      : {}),
    responses: {
      [status]: success,
      default: {
        description: 'Error',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
      },
    },
  };
}

/** OpenAPI 3.1 document for `/api/v1`, generated from `ENDPOINTS` (served at `GET /api/v1/openapi.json`). */
export function buildOpenApi(info: OpenApiInfo): JsonSchema {
  const paths: Record<string, Record<string, JsonSchema>> = {};
  for (const [name, e] of Object.entries(ENDPOINTS) as [string, EndpointDef][]) {
    const p = toOpenApiPath(e.path);
    (paths[p] ??= {})[e.method.toLowerCase()] = operation(name, e);
  }
  return {
    openapi: '3.1.0',
    info: { title: info.title, version: info.version },
    servers: [{ url: info.serverUrl }],
    paths,
    components: {
      schemas: { Error: errorBody },
      securitySchemes: {
        bearer: { type: 'http', scheme: 'bearer', description: 'Supabase access token (mobile).' },
        cookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'sb-auth-token',
          description: 'Supabase session cookie set by the web app (`sb-<project>-auth-token`).',
        },
      },
    },
  };
}
