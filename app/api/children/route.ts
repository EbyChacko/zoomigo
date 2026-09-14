import { env } from 'cloudflare:workers';
import { jsonError, requireAppUser } from '@/lib/server-auth';

const childSelect = `SELECT c.id, c.parent_id AS parentId, c.school_id AS schoolId,
COALESCE(NULLIF(c.full_name, ''), TRIM(c.first_name || ' ' || c.last_name)) AS fullName,
c.nickname, c.gender, c.age, c.class_name AS className,
COALESCE(c.school_name, s.name) AS schoolName,
COALESCE(c.school_address, s.address) AS schoolAddress,
COALESCE(c.school_eircode, s.eircode) AS schoolEircode,
COALESCE(c.school_opens_at, s.opens_at) AS schoolOpensAt,
COALESCE(c.school_closes_at, s.closes_at) AS schoolClosesAt,
COALESCE(c.home_address, p.address) AS homeAddress,
COALESCE(c.home_eircode, p.eircode) AS homeEircode,
c.photo_key AS photoKey, c.created_at AS createdAt
FROM children c
JOIN schools s ON s.id = c.school_id
JOIN users p ON p.id = c.parent_id`;

export async function GET() {
  try {
    const actor = await requireAppUser();
    const result = await env.DB.prepare(
      `${childSelect} WHERE c.parent_id = ? AND c.active = 1 ORDER BY c.created_at DESC`,
    )
      .bind(actor.id)
      .all();
    return Response.json(
      result.results.map((child: Record<string, unknown>) => ({
        ...child,
        photoUrl: child.photoKey
          ? `/api/children/${Number(child.id)}/photo?v=${Number(child.createdAt)}`
          : null,
      })),
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAppUser(['parent', 'driver', 'admin']);
    const form = await request.formData();
    const value = (name: string) => {
      const entry = form.get(name);
      return typeof entry === 'string' ? entry.trim() : '';
    };
    const parentId = actor.id;
    const fullName = value('fullName');
    const nickname = value('nickname');
    const gender = value('gender');
    const age = Number(value('age'));
    const className = value('className');
    const schoolName = value('schoolName');
    const schoolAddress = value('schoolAddress');
    const schoolEircode = value('schoolEircode').toUpperCase();
    const schoolOpensAt = value('schoolOpensAt');
    const schoolClosesAt = value('schoolClosesAt');
    const homeAddress = value('homeAddress');
    const homeEircode = value('homeEircode').toUpperCase();
    const photo = form.get('photo');

    if (
      !parentId ||
      !fullName ||
      !['male', 'female'].includes(gender) ||
      !Number.isInteger(age) ||
      age < 2 ||
      age > 19 ||
      !className ||
      !schoolName ||
      !schoolAddress ||
      !schoolEircode ||
      !/^\d{2}:\d{2}$/.test(schoolOpensAt) ||
      !/^\d{2}:\d{2}$/.test(schoolClosesAt) ||
      !homeAddress ||
      !homeEircode
    ) {
      return Response.json(
        { error: 'Complete all required child and school details.' },
        { status: 400 },
      );
    }

    if (photo instanceof File && photo.size) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.type))
        return Response.json(
          { error: 'Use a JPG, PNG, or WebP photo.' },
          { status: 400 },
        );
      if (photo.size > 4 * 1024 * 1024)
        return Response.json(
          { error: 'The child photo must be smaller than 4 MB.' },
          { status: 400 },
        );
    }

    const now = Date.now();
    await env.DB.prepare(
      `INSERT OR IGNORE INTO schools (name, address, eircode, timezone, opens_at, closes_at, active, created_at)
       VALUES (?, ?, ?, 'Europe/Dublin', ?, ?, 1, ?)`,
    )
      .bind(
        schoolName,
        schoolAddress,
        schoolEircode,
        schoolOpensAt,
        schoolClosesAt,
        now,
      )
      .run();
    const school = await env.DB.prepare(
      'SELECT id FROM schools WHERE lower(name) = lower(?) LIMIT 1',
    )
      .bind(schoolName)
      .first<{ id: number }>();
    if (!school) throw new Error('School could not be saved.');

    const child = await env.DB.prepare(
      `INSERT INTO children (
        parent_id, school_id, full_name, first_name, last_name, nickname, gender, age, class_name,
        school_name, school_address, school_eircode, school_opens_at, school_closes_at,
        home_address, home_eircode, active, created_at
      ) VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?) RETURNING id`,
    )
      .bind(
        parentId,
        school.id,
        fullName,
        fullName,
        nickname || null,
        gender,
        age,
        className,
        schoolName,
        schoolAddress,
        schoolEircode,
        schoolOpensAt,
        schoolClosesAt,
        homeAddress,
        homeEircode,
        now,
      )
      .first<{ id: number }>();
    if (!child) throw new Error('Child could not be saved.');

    if (photo instanceof File && photo.size) {
      const extension =
        photo.type === 'image/png'
          ? 'png'
          : photo.type === 'image/webp'
            ? 'webp'
            : 'jpg';
      const photoKey = `children/${parentId}/${child.id}-${crypto.randomUUID()}.${extension}`;
      await env.KID_PHOTOS.put(photoKey, await photo.arrayBuffer(), {
        httpMetadata: { contentType: photo.type },
        customMetadata: {
          childId: String(child.id),
          parentId: String(parentId),
        },
      });
      await env.DB.prepare(
        'UPDATE children SET photo_key = ?, photo_content_type = ? WHERE id = ?',
      )
        .bind(photoKey, photo.type, child.id)
        .run();
    }

    await env.DB.prepare(
      "INSERT INTO audit_events (actor_user_id, entity_type, entity_id, action, details_json, created_at) VALUES (?, 'child', ?, 'created', ?, ?)",
    )
      .bind(actor.id, child.id, JSON.stringify({ fullName, schoolName }), now)
      .run();

    return Response.json({ id: child.id }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireAppUser(['parent', 'driver', 'admin']);
    const form = await request.formData();
    const value = (name: string) => {
      const entry = form.get(name);
      return typeof entry === 'string' ? entry.trim() : '';
    };
    const childId = Number(value('childId'));
    const fullName = value('fullName');
    const nickname = value('nickname');
    const gender = value('gender');
    const age = Number(value('age'));
    const className = value('className');
    const schoolName = value('schoolName');
    const schoolAddress = value('schoolAddress');
    const schoolEircode = value('schoolEircode').toUpperCase();
    const schoolOpensAt = value('schoolOpensAt');
    const schoolClosesAt = value('schoolClosesAt');
    const homeAddress = value('homeAddress');
    const homeEircode = value('homeEircode').toUpperCase();
    const photo = form.get('photo');

    if (
      !childId ||
      !fullName ||
      !['male', 'female'].includes(gender) ||
      !Number.isInteger(age) ||
      age < 2 ||
      age > 19 ||
      !className ||
      !schoolName ||
      !schoolAddress ||
      !schoolEircode ||
      !/^\d{2}:\d{2}$/.test(schoolOpensAt) ||
      !/^\d{2}:\d{2}$/.test(schoolClosesAt) ||
      !homeAddress ||
      !homeEircode
    )
      return Response.json(
        { error: 'Complete all required child and school details.' },
        { status: 400 },
      );

    const ownedChild = await env.DB.prepare(
      'SELECT id FROM children WHERE id=? AND parent_id=? AND active=1',
    )
      .bind(childId, actor.id)
      .first();
    if (!ownedChild)
      return Response.json({ error: 'Student not found.' }, { status: 404 });

    if (photo instanceof File && photo.size) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.type))
        return Response.json(
          { error: 'Use a JPG, PNG, or WebP photo.' },
          { status: 400 },
        );
      if (photo.size > 4 * 1024 * 1024)
        return Response.json(
          { error: 'The child photo must be smaller than 4 MB.' },
          { status: 400 },
        );
    }

    const now = Date.now();
    await env.DB.prepare(
      `INSERT OR IGNORE INTO schools (name, address, eircode, timezone, opens_at, closes_at, active, created_at)
       VALUES (?, ?, ?, 'Europe/Dublin', ?, ?, 1, ?)`,
    )
      .bind(
        schoolName,
        schoolAddress,
        schoolEircode,
        schoolOpensAt,
        schoolClosesAt,
        now,
      )
      .run();
    const school = await env.DB.prepare(
      'SELECT id FROM schools WHERE lower(name)=lower(?) LIMIT 1',
    )
      .bind(schoolName)
      .first<{ id: number }>();
    if (!school) throw new Error('School could not be saved.');

    let photoKey: string | null = null;
    let photoContentType: string | null = null;
    if (photo instanceof File && photo.size) {
      const extension =
        photo.type === 'image/png'
          ? 'png'
          : photo.type === 'image/webp'
            ? 'webp'
            : 'jpg';
      photoKey = `children/${actor.id}/${childId}-${crypto.randomUUID()}.${extension}`;
      photoContentType = photo.type;
      await env.KID_PHOTOS.put(photoKey, await photo.arrayBuffer(), {
        httpMetadata: { contentType: photo.type },
        customMetadata: {
          childId: String(childId),
          parentId: String(actor.id),
        },
      });
    }

    const update = photoKey
      ? env.DB.prepare(
          `UPDATE children SET school_id=?,full_name=?,first_name=?,nickname=?,gender=?,age=?,class_name=?,
           school_name=?,school_address=?,school_eircode=?,school_opens_at=?,school_closes_at=?,
           home_address=?,home_eircode=?,photo_key=?,photo_content_type=?
           WHERE id=? AND parent_id=?`,
        ).bind(
          school.id,
          fullName,
          fullName,
          nickname || null,
          gender,
          age,
          className,
          schoolName,
          schoolAddress,
          schoolEircode,
          schoolOpensAt,
          schoolClosesAt,
          homeAddress,
          homeEircode,
          photoKey,
          photoContentType,
          childId,
          actor.id,
        )
      : env.DB.prepare(
          `UPDATE children SET school_id=?,full_name=?,first_name=?,nickname=?,gender=?,age=?,class_name=?,
           school_name=?,school_address=?,school_eircode=?,school_opens_at=?,school_closes_at=?,
           home_address=?,home_eircode=? WHERE id=? AND parent_id=?`,
        ).bind(
          school.id,
          fullName,
          fullName,
          nickname || null,
          gender,
          age,
          className,
          schoolName,
          schoolAddress,
          schoolEircode,
          schoolOpensAt,
          schoolClosesAt,
          homeAddress,
          homeEircode,
          childId,
          actor.id,
        );
    const result = await update.run();
    if (!result.meta.changes)
      return Response.json({ error: 'Student not found.' }, { status: 404 });

    await env.DB.prepare(
      "INSERT INTO audit_events (actor_user_id,entity_type,entity_id,action,details_json,created_at) VALUES (?,'child',?,'updated',?,?)",
    )
      .bind(
        actor.id,
        childId,
        JSON.stringify({
          fullName,
          schoolName,
          photoUpdated: Boolean(photoKey),
        }),
        now,
      )
      .run();
    return Response.json({ id: childId });
  } catch (error) {
    return jsonError(error);
  }
}
