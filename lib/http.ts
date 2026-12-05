/** Small helpers shared by every route handler. */

export type ApiError = { error: string; details?: string[] };

export function json<T>(data: T, init?: ResponseInit): Response {
  return Response.json(data, init);
}

export function fail(status: number, error: string, details?: string[]): Response {
  return Response.json({ error, ...(details?.length ? { details } : {}) } satisfies ApiError, {
    status,
  });
}

export const badRequest = (error: string, details?: string[]) => fail(400, error, details);
export const unauthorized = (error = 'Sign in to continue.') => fail(401, error);
export const forbidden = (error = 'You do not have access to that.') => fail(403, error);
export const notFound = (error = 'Not found.') => fail(404, error);
export const conflict = (error: string) => fail(409, error);
export const serverError = (error = 'Something went wrong.') => fail(500, error);

/** Parses a JSON body, returning null (and a 400 response) when malformed. */
export async function readJson<T>(request: Request): Promise<{ body: T } | { response: Response }> {
  try {
    const body = (await request.json()) as T;
    return { body };
  } catch {
    return { response: badRequest('Request body must be valid JSON.') };
  }
}

/**
 * Flattens a ZodError (v3 or v4 — their issue `path` types differ) into
 * `"field: message"` strings the client can render next to inputs.
 */
export function zodDetails(error: {
  issues?: readonly { path: readonly PropertyKey[]; message: string }[];
}): string[] {
  return (error.issues ?? []).map(
    (issue) => `${issue.path.map(String).join('.') || 'value'}: ${issue.message}`,
  );
}
