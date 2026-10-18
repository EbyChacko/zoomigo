import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function GET() {
  try {
    await requireAppUser(['admin']);
    const result = await env.DB.prepare(
      `SELECT c.id, c.parent_id AS parentId, c.school_id AS schoolId,
       COALESCE(NULLIF(c.full_name, ''), TRIM(c.first_name || ' ' || c.last_name)) AS fullName,
       c.nickname, c.gender, c.date_of_birth AS dateOfBirth, c.age,
       c.class_name AS className, s.name AS schoolName,
       s.address AS schoolAddress, s.eircode AS schoolEircode,
       s.opens_at AS schoolOpensAt, s.closes_at AS schoolClosesAt,
       COALESCE(c.home_address, p.address) AS homeAddress,
       COALESCE(c.home_eircode, p.eircode) AS homeEircode,
       p.full_name AS parentName, p.email AS parentEmail,
       p.phone AS parentPhone, c.photo_key AS photoKey,
       c.created_at AS createdAt
       FROM children c
       JOIN schools s ON s.id = c.school_id
       JOIN users p ON p.id = c.parent_id
       WHERE c.active = 1 AND p.active = 1
       ORDER BY c.created_at DESC, c.id DESC`,
    ).all();

    return Response.json(
      result.results.map((child: Record<string, unknown>) => {
        const { photoKey, createdAt, ...profile } = child;
        return {
          ...profile,
          photoUrl: photoKey
            ? `/api/children/${Number(child.id)}/photo?v=${Number(createdAt)}`
            : null,
        };
      }),
    );
  } catch (error) {
    return jsonError(error);
  }
}
