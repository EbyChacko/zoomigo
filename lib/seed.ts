import { env } from 'cloudflare:workers';

export async function ensureDemoData(adminId: number) {
  const existing = await env.DB.prepare(
    'SELECT COUNT(*) AS count FROM schools',
  ).first<{ count: number }>();
  if (Number(existing?.count ?? 0) > 0) return;
  const now = Date.now();
  const school = await env.DB.prepare(
    "INSERT INTO schools (name, address, eircode, timezone, opens_at, closes_at, active, created_at) VALUES ('St. Brigid’s Primary', '12 Green Lane, Dublin', 'D06 X4K8', 'Europe/Dublin', '08:30', '14:35', 1, ?) RETURNING id",
  )
    .bind(now)
    .first<{ id: number }>();
  if (!school) throw new Error('Seed school failed');
  const driver1 = await env.DB.prepare(
    "INSERT INTO users (email, full_name, role, phone, address, eircode, active, approval_status, created_by, created_at) VALUES ('jamie@schoolrun.test', 'Jamie O’Connor', 'driver', '087 555 0124', '7 Cedar Grove', 'D14 A2V4', 1, 'approved', ?, ?) RETURNING id",
  )
    .bind(adminId, now)
    .first<{ id: number }>();
  const driver2 = await env.DB.prepare(
    "INSERT INTO users (email, full_name, role, phone, address, eircode, active, approval_status, created_by, created_at) VALUES ('luca@schoolrun.test', 'Luca Rossi', 'driver', '087 555 0188', '22 Park View', 'D06 W7P2', 1, 'approved', ?, ?) RETURNING id",
  )
    .bind(adminId, now)
    .first<{ id: number }>();
  const parent = await env.DB.prepare(
    "INSERT INTO users (email, full_name, role, phone, address, eircode, active, approval_status, created_by, created_at) VALUES ('aoife@schoolrun.test', 'Aoife Murphy', 'parent', '086 555 0142', '14 Willow Park', 'D06 W2H4', 1, 'approved', ?, ?) RETURNING id",
  )
    .bind(adminId, now)
    .first<{ id: number }>();
  if (!driver1 || !driver2 || !parent) throw new Error('Seed users failed');
  const child1 = await env.DB.prepare(
    "INSERT INTO children (parent_id, school_id, full_name, first_name, last_name, nickname, gender, age, class_name, school_name, school_address, school_eircode, school_opens_at, school_closes_at, home_address, home_eircode, active, created_at) VALUES (?, ?, 'Finn Murphy', 'Finn', 'Murphy', 'Finn', 'male', 8, '3rd Class', 'St. Brigid’s Primary', '12 Green Lane, Dublin', 'D06 X4K8', '08:30', '14:35', '14 Willow Park', 'D06 W2H4', 1, ?) RETURNING id",
  )
    .bind(parent.id, school.id, now)
    .first<{ id: number }>();
  const child2 = await env.DB.prepare(
    "INSERT INTO children (parent_id, school_id, full_name, first_name, last_name, nickname, gender, age, class_name, school_name, school_address, school_eircode, school_opens_at, school_closes_at, home_address, home_eircode, active, created_at) VALUES (?, ?, 'Niamh Murphy', 'Niamh', 'Murphy', NULL, 'female', 10, '5th Class', 'St. Brigid’s Primary', '12 Green Lane, Dublin', 'D06 X4K8', '08:30', '14:35', '14 Willow Park', 'D06 W2H4', 1, ?) RETURNING id",
  )
    .bind(parent.id, school.id, now)
    .first<{ id: number }>();
  const driverChild = await env.DB.prepare(
    "INSERT INTO children (parent_id, school_id, full_name, first_name, last_name, nickname, gender, age, class_name, school_name, school_address, school_eircode, school_opens_at, school_closes_at, home_address, home_eircode, active, created_at) VALUES (?, ?, 'Mia O’Connor', 'Mia', 'O’Connor', 'Mimi', 'female', 7, '2nd Class', 'St. Brigid’s Primary', '12 Green Lane, Dublin', 'D06 X4K8', '08:30', '14:35', '7 Cedar Grove', 'D14 A2V4', 1, ?) RETURNING id",
  )
    .bind(driver1.id, school.id, now)
    .first<{ id: number }>();
  if (!child1 || !child2 || !driverChild)
    throw new Error('Seed children failed');
  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO school_memberships (user_id, school_id) VALUES (?, ?)',
    ).bind(driver1.id, school.id),
    env.DB.prepare(
      'INSERT INTO school_memberships (user_id, school_id) VALUES (?, ?)',
    ).bind(driver2.id, school.id),
    env.DB.prepare(
      'INSERT INTO school_memberships (user_id, school_id) VALUES (?, ?)',
    ).bind(parent.id, school.id),
    env.DB.prepare(
      "INSERT INTO pricing_rules (school_id, price_per_child_per_leg, effective_from, active, created_by, created_at) VALUES (?, 5, '2026-01-01', 1, ?, ?)",
    ).bind(school.id, adminId, now),
    env.DB.prepare(
      "INSERT INTO users (email, full_name, role, phone, active, approval_status, created_at) VALUES ('pending.driver@schoolrun.test', 'Nora Doyle', 'driver', '087 555 0199', 0, 'pending', ?)",
    ).bind(now),
  ]);
  const trip = await env.DB.prepare(
    "INSERT INTO trips (parent_id, school_id, service_date, pickup_time, return_time, direction, pickup_address, pickup_eircode, child_count, price_per_child_per_leg, total_price, status, assigned_driver_id, closes_at, created_at, updated_at) VALUES (?, ?, '2026-09-18', '07:45', '14:35', 'both', '14 Willow Park', 'D06 W2H4', 1, 5, 10, 'accepted', ?, ?, ?, ?) RETURNING id",
  )
    .bind(
      parent.id,
      school.id,
      driver1.id,
      new Date('2026-09-18T16:05:00+01:00').getTime(),
      now,
      now,
    )
    .first<{ id: number }>();
  if (trip)
    await env.DB.batch([
      env.DB.prepare(
        'INSERT INTO trip_children (trip_id, child_id) VALUES (?, ?)',
      ).bind(trip.id, child1.id),
      env.DB.prepare(
        "INSERT INTO trip_legs (trip_id, direction, pickup_time, pickup_address, pickup_eircode, destination_address, destination_eircode, assigned_driver_id, status, updated_at) VALUES (?, 'school', '07:45', '14 Willow Park', 'D06 W2H4', '12 Green Lane, Dublin', 'D06 X4K8', ?, 'accepted', ?)",
      ).bind(trip.id, driver1.id, now),
      env.DB.prepare(
        "INSERT INTO fees (trip_id, trip_leg_id, parent_id, child_id, driver_id, service_date, direction, amount, status, approved_at, created_at, updated_at) SELECT ?, id, ?, ?, ?, '2026-09-18', 'school', 5, 'due', ?, ?, ? FROM trip_legs WHERE trip_id=? AND direction='school'",
      ).bind(trip.id, parent.id, child1.id, driver1.id, now, now, now, trip.id),
      env.DB.prepare(
        "INSERT INTO trip_legs (trip_id, direction, pickup_time, pickup_address, pickup_eircode, destination_address, destination_eircode, assigned_driver_id, status, updated_at) VALUES (?, 'home', '14:35', '12 Green Lane, Dublin', 'D06 X4K8', '14 Willow Park', 'D06 W2H4', ?, 'accepted', ?)",
      ).bind(trip.id, driver2.id, now),
      env.DB.prepare(
        "INSERT INTO fees (trip_id, trip_leg_id, parent_id, child_id, driver_id, service_date, direction, amount, status, approved_at, created_at, updated_at) SELECT ?, id, ?, ?, ?, '2026-09-18', 'home', 5, 'due', ?, ?, ? FROM trip_legs WHERE trip_id=? AND direction='home'",
      ).bind(trip.id, parent.id, child1.id, driver2.id, now, now, now, trip.id),
      env.DB.prepare(
        "INSERT INTO payments (trip_id, fee_id, child_id, parent_id, received_by_driver_id, amount, received_at, note) SELECT ?, id, ?, ?, ?, 5, ?, 'Deposit' FROM fees WHERE trip_id=? AND direction='school'",
      ).bind(trip.id, child1.id, parent.id, driver1.id, now, trip.id),
      env.DB.prepare(
        "UPDATE fees SET status='paid', updated_at=? WHERE trip_id=? AND direction='school'",
      ).bind(now, trip.id),
    ]);
}
