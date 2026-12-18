import { createApiClient } from '@appointly/shared';

/** Web API client: same origin, cookie session (no bearer token in the browser). */
export const api = createApiClient({ baseUrl: '/api/v1', credentials: 'same-origin' });
