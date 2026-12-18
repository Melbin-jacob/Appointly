import { ApiError } from '@appointly/shared';

/** Unknown /api/v1 paths answer in the API error shape, not an HTML 404. */
function notFound(): Response {
  return Response.json(new ApiError('NOT_FOUND', 'Unknown endpoint').toBody(), { status: 404 });
}

export const GET = notFound;
export const POST = notFound;
export const PUT = notFound;
export const PATCH = notFound;
export const DELETE = notFound;
