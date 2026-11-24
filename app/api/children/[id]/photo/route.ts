import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireAppUser();
    const childId = Number((await params).id);
    if (!childId)
      return Response.json({ error: 'Invalid child.' }, { status: 400 });

    const child = await env.DB.prepare(
      `SELECT c.parent_id AS parentId, c.photo_key AS photoKey, c.photo_content_type AS contentType,
       EXISTS (
         SELECT 1 FROM trip_children tc
         JOIN trip_legs tl ON tl.trip_id = tc.trip_id
         JOIN trips t ON t.id = tc.trip_id
         WHERE tc.child_id = c.id AND tl.assigned_driver_id = ?
         AND tl.status = 'accepted'
         AND t.service_date = TO_CHAR(CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Dublin', 'YYYY-MM-DD')
       ) AS assignedDriver
       FROM children c WHERE c.id = ? AND c.active = 1`,
    )
      .bind(actor.id, childId)
      .first<{
        parentId: number;
        photoKey: string | null;
        contentType: string | null;
        assignedDriver: number;
      }>();
    if (
      !child ||
      (actor.role !== 'admin' &&
        child.parentId !== actor.id &&
        !(actor.role === 'driver' && child.assignedDriver))
    )
      return Response.json({ error: 'Photo not found.' }, { status: 404 });
    if (!child.photoKey)
      return Response.json({ error: 'Photo not found.' }, { status: 404 });

    const object = await env.KID_PHOTOS.get(child.photoKey);
    if (!object)
      return Response.json({ error: 'Photo not found.' }, { status: 404 });
    const body = Uint8Array.from(object.body).buffer;
    return new Response(body, {
      headers: {
        'content-type': child.contentType || 'application/octet-stream',
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
        'content-length': String(object.size),
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
