import { getSessionUser } from '@/lib/auth/session';
import { getReadyDb } from '@/lib/db/bootstrap';
import type { ArtifactRow } from '@/lib/db/types';
import { forbidden, json, notFound, unauthorized } from '@/lib/http';

type Ctx = { params: Promise<{ id: string; artifactId: string }> };

/**
 * Streams a stored production file (print PDF, CSV merge or job manifest).
 *
 * Access is limited to the order's owner and to admins — the artifact body is
 * never sent in the JSON list payload, only through this endpoint.
 */
export async function GET(_request: Request, { params }: Ctx) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id, artifactId } = await params;

  const db = await getReadyDb();
  const { rows } = await db.query<ArtifactRow & { owner_id: string }>(
    `select a.*, o.user_id as owner_id
       from artifacts a
       join orders o on o.id = a.order_id
      where a.id = $1 and a.order_id = $2`,
    [artifactId, id],
  );
  const artifact = rows[0];
  if (!artifact) return notFound('That file is no longer available.');
  if (artifact.owner_id !== user.id && user.role !== 'admin') {
    return forbidden('That file belongs to another account.');
  }

  const body =
    artifact.encoding === 'base64'
      ? Buffer.from(artifact.content, 'base64')
      : Buffer.from(artifact.content, 'utf8');

  return new Response(new Uint8Array(body), {
    status: 200,
    headers: {
      'Content-Type': artifact.mime_type,
      'Content-Length': String(body.byteLength),
      'Content-Disposition': `attachment; filename="${artifact.filename.replace(/"/g, '')}"`,
      'Cache-Control': 'private, max-age=0, must-revalidate',
      'X-Checksum-SHA256': artifact.checksum ?? '',
    },
  });
}

/** Lightweight metadata for the download list (no file bodies). */
export async function HEAD(_request: Request, { params }: Ctx) {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  const { id, artifactId } = await params;

  const db = await getReadyDb();
  const { rows } = await db.query<Pick<ArtifactRow, 'filename' | 'byte_size' | 'mime_type'>>(
    `select a.filename, a.byte_size, a.mime_type
       from artifacts a join orders o on o.id = a.order_id
      where a.id = $1 and a.order_id = $2`,
    [artifactId, id],
  );
  if (!rows[0]) return notFound();
  return json({ ...rows[0] }, { headers: { 'Accept-Ranges': 'bytes' } });
}
