import 'server-only';

import { assertNoSecretsInPublicEnv, parseEnv, type ServerEnv, serverEnvSchema } from '@appointly/shared/env';

let cached: ServerEnv | undefined;

/** Server env, validated once (fail fast, names only). */
export function serverEnv(): ServerEnv {
  if (!cached) {
    assertNoSecretsInPublicEnv(process.env);
    cached = parseEnv(serverEnvSchema, process.env);
  }
  return cached;
}

/** Test hook. */
export function resetServerEnvCache(): void {
  cached = undefined;
}
