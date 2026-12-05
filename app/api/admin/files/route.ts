import { getSessionUser } from '@/lib/auth/session';
import { getReadyDb } from '@/lib/db/bootstrap';
import { forbidden, json, unauthorized } from '@/lib/http';

/**
 * Registry of stored production files (print PDF / merge CSV / job manifest),
 * newest first, metadata only — bodies stream through the artifact endpoint.
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.role !== 'admin') return forbidden('Admin access required.');

  const db = await getReadyDb();
  const { rows } = await db.query<
    {
      id: string;
      order_id: string;
      order_number: string;
      kind: string;
      filename: string;
      mime_type: string;
      byte_size: number;
      checksum: string | null;
      created_at: string;
      customer_name: string | null;
    }
  >(
    `select a.id, a.order_id, o.order_number, a.kind, a.filename, a.mime_type, a.byte_size, a.checksum, a.created_at,
            (select u.full_name from users u join orders o2 on o2.user_id = u.id where o2.id = a.order_id) as customer_name
       from artifacts a
       join orders o on o.id = a.order_id
      order by a.created_at desc
      limit 500`,
  );

  return json({ files: rows });
}
