import { env } from 'cloudflare:workers';
import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function GET() {
  try {
    const user = await requireAppUser();
    const [schools, drivers, children] = await Promise.all([
      env.DB.prepare(
        'SELECT id, name, address, eircode, opens_at AS opensAt, closes_at AS closesAt FROM schools WHERE active = 1 ORDER BY name',
      ).all(),
      env.DB.prepare(
        "SELECT id, full_name AS fullName, phone, address FROM users WHERE role = 'driver' AND active = 1 AND approval_status = 'approved' ORDER BY full_name",
      ).all(),
      user.role === 'parent' || user.role === 'driver'
        ? env.DB.prepare(
            'SELECT id, first_name AS firstName, last_name AS lastName, school_id AS schoolId, parent_id AS parentId FROM children WHERE parent_id = ? AND active = 1',
          )
            .bind(user.id)
            .all()
        : env.DB.prepare(
            'SELECT id, first_name AS firstName, last_name AS lastName, school_id AS schoolId, parent_id AS parentId FROM children WHERE active = 1',
          ).all(),
    ]);
    return Response.json({
      schools: schools.results,
      drivers: drivers.results,
      children: children.results,
    });
  } catch (error) {
    return jsonError(error);
  }
}
