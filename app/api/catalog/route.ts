import { env } from 'cloudflare:workers';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function GET() {
  try {
    const user = await requireAppUser();
    const [schools, drivers, parents, children] = await Promise.all([
      env.DB.prepare(
        'SELECT id, name, address, eircode, opens_at AS opensAt, closes_at AS closesAt FROM schools WHERE active = 1 ORDER BY name',
      ).all(),
      env.DB.prepare(
        "SELECT id, full_name AS fullName, phone, address FROM users WHERE role = 'driver' AND active = 1 AND approval_status = 'approved' ORDER BY full_name",
      ).all(),
      user.role === 'admin'
        ? env.DB.prepare(
            "SELECT id, full_name AS fullName, role FROM users WHERE role IN ('parent', 'driver') AND active = 1 AND approval_status = 'approved' ORDER BY full_name",
          ).all()
        : Promise.resolve({ results: [] }),
      user.role === 'parent' || user.role === 'driver'
        ? env.DB.prepare(
            `SELECT c.id, c.parent_id AS parentId, c.school_id AS schoolId,
             COALESCE(NULLIF(c.full_name, ''), TRIM(c.first_name || ' ' || c.last_name)) AS fullName,
             c.nickname, c.gender, c.age, c.class_name AS className,
             COALESCE(c.school_name, s.name) AS schoolName,
             COALESCE(c.school_address, s.address) AS schoolAddress,
             COALESCE(c.school_eircode, s.eircode) AS schoolEircode,
             COALESCE(c.school_opens_at, s.opens_at) AS schoolOpensAt,
             COALESCE(c.school_closes_at, s.closes_at) AS schoolClosesAt,
             COALESCE(c.home_address, p.address) AS homeAddress,
             COALESCE(c.home_eircode, p.eircode) AS homeEircode,
             CASE WHEN c.photo_key IS NOT NULL THEN '/api/children/' || c.id || '/photo?v=' || c.created_at ELSE NULL END AS photoUrl
             FROM children c JOIN schools s ON s.id = c.school_id JOIN users p ON p.id = c.parent_id
             WHERE c.parent_id = ? AND c.active = 1 ORDER BY c.created_at DESC`,
          )
            .bind(user.id)
            .all()
        : env.DB.prepare(
            `SELECT c.id, c.parent_id AS parentId, c.school_id AS schoolId,
             COALESCE(NULLIF(c.full_name, ''), TRIM(c.first_name || ' ' || c.last_name)) AS fullName,
             c.nickname, c.gender, c.age, c.class_name AS className,
             COALESCE(c.school_name, s.name) AS schoolName,
             COALESCE(c.school_address, s.address) AS schoolAddress,
             COALESCE(c.school_eircode, s.eircode) AS schoolEircode,
             COALESCE(c.school_opens_at, s.opens_at) AS schoolOpensAt,
             COALESCE(c.school_closes_at, s.closes_at) AS schoolClosesAt,
             COALESCE(c.home_address, p.address) AS homeAddress,
             COALESCE(c.home_eircode, p.eircode) AS homeEircode,
             CASE WHEN c.photo_key IS NOT NULL THEN '/api/children/' || c.id || '/photo?v=' || c.created_at ELSE NULL END AS photoUrl
             FROM children c JOIN schools s ON s.id = c.school_id JOIN users p ON p.id = c.parent_id
             WHERE c.active = 1 ORDER BY c.created_at DESC`,
          ).all(),
    ]);
    return Response.json({
      schools: schools.results,
      drivers: drivers.results,
      parents: parents.results,
      children: children.results,
    });
  } catch (error) {
    return jsonError(error);
  }
}
