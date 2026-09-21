import { env } from '@/lib/cloudflare-workers-shim';
import { jsonError, requireAppUser } from '@/lib/server-auth';

const childSelect = `SELECT c.id, c.parent_id AS parentId, c.school_id AS schoolId,
COALESCE(NULLIF(c.full_name, ''), TRIM(c.first_name || ' ' || c.last_name)) AS fullName,
c.nickname, c.gender, c.date_of_birth AS dateOfBirth, c.age, c.class_name AS className,
s.name AS schoolName, s.address AS schoolAddress, s.eircode AS schoolEircode,
s.opens_at AS schoolOpensAt, s.closes_at AS schoolClosesAt,
COALESCE(c.home_address, p.address) AS homeAddress,
COALESCE(c.home_eircode, p.eircode) AS homeEircode,
c.photo_key AS photoKey, c.created_at AS createdAt
FROM children c
JOIN schools s ON s.id = c.school_id
JOIN users p ON p.id = c.parent_id`;

function ageFromDateOfBirth(dateOfBirth: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return null;
  const [birthYear, birthMonth, birthDay] = dateOfBirth.split('-').map(Number);
  const birth = new Date(Date.UTC(birthYear, birthMonth - 1, birthDay));
  if (
    birth.getUTCFullYear() !== birthYear ||
    birth.getUTCMonth() !== birthMonth - 1 ||
    birth.getUTCDate() !== birthDay
  )
    return null;
  const todayParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Dublin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(todayParts.find((item) => item.type === type)?.value ?? 0);
  const year = part('year');
  const month = part('month');
  const day = part('day');
  let age = year - birthYear;
  if (month < birthMonth || (month === birthMonth && day < birthDay)) age -= 1;
  return age;
}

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
    const dateOfBirth = value('dateOfBirth');
    const age = ageFromDateOfBirth(dateOfBirth);
    const className = value('className');
    const schoolId = Number(value('schoolId'));
    const homeAddress = value('homeAddress');
    const homeEircode = value('homeEircode').toUpperCase();
    const photo = form.get('photo');

    const validationError = !fullName
      ? 'Enter the child’s full name.'
      : !['male', 'female'].includes(gender)
        ? 'Choose the child’s gender.'
        : age === null || age < 2 || age > 19
          ? 'Enter a valid date of birth for a child aged 2 to 19.'
          : !className
            ? 'Enter the child’s class.'
            : !schoolId
              ? 'Choose the child’s school.'
              : !homeAddress
                ? 'Enter the child’s home address.'
                : !homeEircode
                  ? 'Enter the child’s home Eircode.'
                  : '';
    if (validationError) {
      return Response.json({ error: validationError }, { status: 400 });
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
    const school = await env.DB.prepare(
      'SELECT id,name,address,eircode,opens_at AS opensAt,closes_at AS closesAt FROM schools WHERE id=? AND active=1',
    )
      .bind(schoolId)
      .first<{
        id: number;
        name: string;
        address: string;
        eircode: string;
        opensAt: string;
        closesAt: string;
      }>();
    if (!school)
      return Response.json(
        { error: 'Choose an active school.' },
        { status: 400 },
      );

    const child = await env.DB.prepare(
      `INSERT INTO children (
        parent_id, school_id, full_name, first_name, last_name, nickname, gender, date_of_birth, age, class_name,
        school_name, school_address, school_eircode, school_opens_at, school_closes_at,
        home_address, home_eircode, active, created_at
      ) VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?) RETURNING id`,
    )
      .bind(
        parentId,
        school.id,
        fullName,
        fullName,
        nickname || null,
        gender,
        dateOfBirth,
        age,
        className,
        school.name,
        school.address,
        school.eircode,
        school.opensAt,
        school.closesAt,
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
      .bind(
        actor.id,
        child.id,
        JSON.stringify({ fullName, schoolName: school.name }),
        now,
      )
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
    const dateOfBirth = value('dateOfBirth');
    const age = ageFromDateOfBirth(dateOfBirth);
    const className = value('className');
    const schoolId = Number(value('schoolId'));
    const homeAddress = value('homeAddress');
    const homeEircode = value('homeEircode').toUpperCase();
    const photo = form.get('photo');

    const validationError = !childId
      ? 'Choose a child profile to update.'
      : !fullName
        ? 'Enter the child’s full name.'
        : !['male', 'female'].includes(gender)
          ? 'Choose the child’s gender.'
          : age === null || age < 2 || age > 19
            ? 'Enter a valid date of birth for a child aged 2 to 19.'
            : !className
              ? 'Enter the child’s class.'
              : !schoolId
                ? 'Choose the child’s school.'
                : !homeAddress
                  ? 'Enter the child’s home address.'
                  : !homeEircode
                    ? 'Enter the child’s home Eircode.'
                    : '';
    if (validationError)
      return Response.json({ error: validationError }, { status: 400 });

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
    const school = await env.DB.prepare(
      'SELECT id,name,address,eircode,opens_at AS opensAt,closes_at AS closesAt FROM schools WHERE id=? AND active=1',
    )
      .bind(schoolId)
      .first<{
        id: number;
        name: string;
        address: string;
        eircode: string;
        opensAt: string;
        closesAt: string;
      }>();
    if (!school)
      return Response.json(
        { error: 'Choose an active school.' },
        { status: 400 },
      );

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
          `UPDATE children SET school_id=?,full_name=?,first_name=?,nickname=?,gender=?,date_of_birth=?,age=?,class_name=?,
           school_name=?,school_address=?,school_eircode=?,school_opens_at=?,school_closes_at=?,
           home_address=?,home_eircode=?,photo_key=?,photo_content_type=?
           WHERE id=? AND parent_id=?`,
        ).bind(
          school.id,
          fullName,
          fullName,
          nickname || null,
          gender,
          dateOfBirth,
          age,
          className,
          school.name,
          school.address,
          school.eircode,
          school.opensAt,
          school.closesAt,
          homeAddress,
          homeEircode,
          photoKey,
          photoContentType,
          childId,
          actor.id,
        )
      : env.DB.prepare(
          `UPDATE children SET school_id=?,full_name=?,first_name=?,nickname=?,gender=?,date_of_birth=?,age=?,class_name=?,
           school_name=?,school_address=?,school_eircode=?,school_opens_at=?,school_closes_at=?,
           home_address=?,home_eircode=? WHERE id=? AND parent_id=?`,
        ).bind(
          school.id,
          fullName,
          fullName,
          nickname || null,
          gender,
          dateOfBirth,
          age,
          className,
          school.name,
          school.address,
          school.eircode,
          school.opensAt,
          school.closesAt,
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
          schoolName: school.name,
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

export async function DELETE(request: Request) {
  try {
    const actor = await requireAppUser(['parent', 'driver', 'admin']);
    const body = (await request.json()) as { childId?: number };
    const childId = Number(body.childId);
    if (!childId)
      return Response.json(
        { error: 'Choose a child to remove.' },
        { status: 400 },
      );

    const child = await env.DB.prepare(
      `SELECT id,COALESCE(NULLIF(full_name,''),TRIM(first_name || ' ' || last_name)) AS fullName
       FROM children WHERE id=? AND parent_id=? AND active=1`,
    )
      .bind(childId, actor.id)
      .first<{ id: number; fullName: string }>();
    if (!child)
      return Response.json({ error: 'Student not found.' }, { status: 404 });

    const currentDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Dublin',
    }).format(new Date());
    const activeTrips = await env.DB.prepare(
      `SELECT COUNT(DISTINCT t.id) AS count FROM trip_children tc
       JOIN trips t ON t.id=tc.trip_id JOIN trip_legs tl ON tl.trip_id=t.id
       WHERE tc.child_id=? AND t.service_date>=?
       AND tl.status IN ('awaiting','accepted')`,
    )
      .bind(childId, currentDate)
      .first<{ count: number }>();
    if (Number(activeTrips?.count ?? 0) > 0)
      return Response.json(
        {
          error:
            'This child has active bookings. Cancel them before removing the child profile.',
        },
        { status: 409 },
      );

    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        'UPDATE children SET active=0 WHERE id=? AND parent_id=?',
      ).bind(childId, actor.id),
      env.DB.prepare(
        "INSERT INTO audit_events (actor_user_id,entity_type,entity_id,action,details_json,created_at) VALUES (?,'child',?,'removed',?,?)",
      ).bind(
        actor.id,
        childId,
        JSON.stringify({ fullName: child.fullName }),
        now,
      ),
    ]);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
