import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const schools = sqliteTable(
  'schools',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    address: text('address').notNull(),
    eircode: text('eircode').notNull(),
    timezone: text('timezone').notNull().default('Europe/Dublin'),
    opensAt: text('opens_at').notNull(),
    closesAt: text('closes_at').notNull(),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [uniqueIndex('idx_schools_name').on(table.name)],
);

export const users = sqliteTable(
  'users',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    authUserId: text('auth_user_id'),
    email: text('email').notNull(),
    fullName: text('full_name').notNull(),
    role: text('role', { enum: ['admin', 'driver', 'parent'] }).notNull(),
    phone: text('phone'),
    address: text('address'),
    eircode: text('eircode'),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    approvalStatus: text('approval_status', {
      enum: ['pending', 'approved', 'rejected'],
    })
      .notNull()
      .default('approved'),
    emailVerifiedAt: integer('email_verified_at', { mode: 'timestamp_ms' }),
    passwordHash: text('password_hash'),
    passwordSalt: text('password_salt'),
    passwordIterations: integer('password_iterations'),
    createdBy: integer('created_by'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('idx_users_email').on(table.email),
    uniqueIndex('idx_users_auth_user_id').on(table.authUserId),
    index('idx_users_role_active').on(table.role, table.active),
  ],
);

export const emailVerificationChallenges = sqliteTable(
  'email_verification_challenges',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    email: text('email').notNull(),
    fullName: text('full_name').notNull(),
    role: text('role', { enum: ['driver', 'parent'] }).notNull(),
    phone: text('phone').notNull(),
    address: text('address'),
    eircode: text('eircode'),
    passwordHash: text('password_hash').notNull(),
    passwordSalt: text('password_salt').notNull(),
    passwordIterations: integer('password_iterations').notNull(),
    codeHash: text('code_hash').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    resendAvailableAt: integer('resend_available_at', {
      mode: 'timestamp_ms',
    }).notNull(),
    attemptCount: integer('attempt_count').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('idx_email_verification_email').on(table.email),
    index('idx_email_verification_expiry').on(table.expiresAt),
  ],
);

export const sessions = sqliteTable(
  'sessions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    tokenHash: text('token_hash').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('idx_sessions_token_hash').on(table.tokenHash),
    index('idx_sessions_user_expires').on(table.userId, table.expiresAt),
  ],
);

export const loginAttempts = sqliteTable('login_attempts', {
  email: text('email').primaryKey(),
  attemptCount: integer('attempt_count').notNull().default(0),
  windowStartedAt: integer('window_started_at', {
    mode: 'timestamp_ms',
  }).notNull(),
  lockedUntil: integer('locked_until', { mode: 'timestamp_ms' }),
});

export const passwordResetChallenges = sqliteTable(
  'password_reset_challenges',
  {
    email: text('email').primaryKey(),
    codeHash: text('code_hash').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    resendAvailableAt: integer('resend_available_at', {
      mode: 'timestamp_ms',
    }).notNull(),
    attemptCount: integer('attempt_count').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('idx_password_reset_expiry').on(table.expiresAt)],
);

export const schoolMemberships = sqliteTable(
  'school_memberships',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    schoolId: integer('school_id')
      .notNull()
      .references(() => schools.id),
  },
  (table) => [
    uniqueIndex('idx_school_membership_unique').on(
      table.userId,
      table.schoolId,
    ),
    index('idx_school_memberships_school').on(table.schoolId),
  ],
);

export const children = sqliteTable(
  'children',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    parentId: integer('parent_id')
      .notNull()
      .references(() => users.id),
    schoolId: integer('school_id')
      .notNull()
      .references(() => schools.id),
    fullName: text('full_name'),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    nickname: text('nickname'),
    gender: text('gender', { enum: ['male', 'female'] }),
    dateOfBirth: text('date_of_birth'),
    age: integer('age'),
    className: text('class_name'),
    schoolName: text('school_name'),
    schoolAddress: text('school_address'),
    schoolEircode: text('school_eircode'),
    schoolOpensAt: text('school_opens_at'),
    schoolClosesAt: text('school_closes_at'),
    homeAddress: text('home_address'),
    homeEircode: text('home_eircode'),
    photoKey: text('photo_key'),
    photoContentType: text('photo_content_type'),
    notes: text('notes'),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('idx_children_parent').on(table.parentId),
    index('idx_children_school').on(table.schoolId),
  ],
);

export const driverAvailability = sqliteTable(
  'driver_availability',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    driverId: integer('driver_id')
      .notNull()
      .references(() => users.id),
    serviceDate: text('service_date').notNull(),
    availableFrom: text('available_from').notNull(),
    availableUntil: text('available_until').notNull(),
    available: integer('available', { mode: 'boolean' })
      .notNull()
      .default(true),
  },
  (table) => [
    uniqueIndex('idx_driver_availability_slot').on(
      table.driverId,
      table.serviceDate,
    ),
    index('idx_driver_availability_date').on(
      table.serviceDate,
      table.available,
    ),
  ],
);

export const pricingRules = sqliteTable(
  'pricing_rules',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    schoolId: integer('school_id').references(() => schools.id),
    parentId: integer('parent_id').references(() => users.id),
    pricePerChildPerLeg: real('price_per_child_per_leg').notNull(),
    effectiveFrom: text('effective_from').notNull(),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('idx_pricing_school_parent_active').on(
      table.schoolId,
      table.parentId,
      table.active,
    ),
  ],
);

export const trips = sqliteTable(
  'trips',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    parentId: integer('parent_id')
      .notNull()
      .references(() => users.id),
    schoolId: integer('school_id')
      .notNull()
      .references(() => schools.id),
    serviceDate: text('service_date').notNull(),
    pickupTime: text('pickup_time').notNull(),
    returnTime: text('return_time'),
    direction: text('direction', {
      enum: ['school', 'home', 'both'],
    }).notNull(),
    pickupAddress: text('pickup_address').notNull(),
    pickupEircode: text('pickup_eircode').notNull(),
    childCount: integer('child_count').notNull(),
    pricePerChildPerLeg: real('price_per_child_per_leg').notNull(),
    totalPrice: real('total_price').notNull(),
    status: text('status', {
      enum: [
        'awaiting',
        'accepted',
        'transferred',
        'declined',
        'completed',
        'unattended',
        'closed',
      ],
    })
      .notNull()
      .default('awaiting'),
    assignedDriverId: integer('assigned_driver_id').references(() => users.id),
    closesAt: integer('closes_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('idx_trips_parent_date').on(table.parentId, table.serviceDate),
    index('idx_trips_driver_date_status').on(
      table.assignedDriverId,
      table.serviceDate,
      table.status,
    ),
    index('idx_trips_school_date').on(table.schoolId, table.serviceDate),
    index('idx_trips_open_status').on(table.status),
  ],
);

export const tripChildren = sqliteTable(
  'trip_children',
  {
    tripId: integer('trip_id')
      .notNull()
      .references(() => trips.id),
    childId: integer('child_id')
      .notNull()
      .references(() => children.id),
  },
  (table) => [
    uniqueIndex('idx_trip_children_unique').on(table.tripId, table.childId),
    index('idx_trip_children_child').on(table.childId),
  ],
);

export const tripLegs = sqliteTable(
  'trip_legs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    tripId: integer('trip_id')
      .notNull()
      .references(() => trips.id),
    direction: text('direction', { enum: ['school', 'home'] }).notNull(),
    pickupTime: text('pickup_time').notNull(),
    pickupAddress: text('pickup_address'),
    pickupEircode: text('pickup_eircode'),
    destinationAddress: text('destination_address'),
    destinationEircode: text('destination_eircode'),
    assignedDriverId: integer('assigned_driver_id').references(() => users.id),
    status: text('status', {
      enum: ['awaiting', 'accepted', 'declined', 'completed', 'unattended'],
    })
      .notNull()
      .default('awaiting'),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('idx_trip_legs_direction').on(table.tripId, table.direction),
    index('idx_trip_legs_driver_status').on(
      table.assignedDriverId,
      table.status,
    ),
    index('idx_trip_legs_status_trip').on(table.status, table.tripId),
  ],
);

export const fees = sqliteTable(
  'fees',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    tripId: integer('trip_id')
      .notNull()
      .references(() => trips.id),
    tripLegId: integer('trip_leg_id')
      .notNull()
      .references(() => tripLegs.id),
    parentId: integer('parent_id')
      .notNull()
      .references(() => users.id),
    childId: integer('child_id')
      .notNull()
      .references(() => children.id),
    driverId: integer('driver_id').references(() => users.id),
    serviceDate: text('service_date').notNull(),
    direction: text('direction', { enum: ['school', 'home'] }).notNull(),
    amount: real('amount').notNull(),
    status: text('status', {
      enum: ['awaiting_approval', 'due', 'part_paid', 'paid', 'void'],
    })
      .notNull()
      .default('awaiting_approval'),
    approvedAt: integer('approved_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    uniqueIndex('idx_fees_trip_leg').on(table.tripLegId),
    index('idx_fees_parent_date').on(table.parentId, table.serviceDate),
    index('idx_fees_driver_status').on(table.driverId, table.status),
    uniqueIndex('idx_fees_child_date_direction_active')
      .on(table.childId, table.serviceDate, table.direction)
      .where(sql`${table.status} <> 'void'`),
  ],
);

export const tripTransfers = sqliteTable(
  'trip_transfers',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    tripId: integer('trip_id')
      .notNull()
      .references(() => trips.id),
    fromDriverId: integer('from_driver_id')
      .notNull()
      .references(() => users.id),
    toDriverId: integer('to_driver_id').references(() => users.id),
    status: text('status', {
      enum: ['offered', 'accepted', 'declined', 'unavailable'],
    }).notNull(),
    reason: text('reason'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    resolvedAt: integer('resolved_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    index('idx_transfers_trip_status').on(table.tripId, table.status),
    index('idx_transfers_to_driver').on(table.toDriverId, table.status),
  ],
);

export const payments = sqliteTable(
  'payments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    tripId: integer('trip_id')
      .notNull()
      .references(() => trips.id),
    feeId: integer('fee_id').references(() => fees.id),
    childId: integer('child_id').references(() => children.id),
    parentId: integer('parent_id')
      .notNull()
      .references(() => users.id),
    receivedByDriverId: integer('received_by_driver_id')
      .notNull()
      .references(() => users.id),
    amount: real('amount').notNull(),
    receivedAt: integer('received_at', { mode: 'timestamp_ms' }).notNull(),
    note: text('note'),
  },
  (table) => [
    index('idx_payments_trip').on(table.tripId),
    index('idx_payments_fee').on(table.feeId),
    index('idx_payments_parent').on(table.parentId, table.receivedAt),
  ],
);

export const notifications = sqliteTable(
  'notifications',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    tripId: integer('trip_id').references(() => trips.id),
    channel: text('channel', {
      enum: ['in_app'],
    }).notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    status: text('status', { enum: ['queued', 'delivered', 'read', 'failed'] })
      .notNull()
      .default('queued'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    readAt: integer('read_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    index('idx_notifications_user_status').on(
      table.userId,
      table.status,
      table.createdAt,
    ),
  ],
);

export const auditEvents = sqliteTable(
  'audit_events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    actorUserId: integer('actor_user_id')
      .notNull()
      .references(() => users.id),
    entityType: text('entity_type').notNull(),
    entityId: integer('entity_id').notNull(),
    action: text('action').notNull(),
    detailsJson: text('details_json').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('idx_audit_entity').on(
      table.entityType,
      table.entityId,
      table.createdAt,
    ),
    index('idx_audit_actor').on(table.actorUserId, table.createdAt),
  ],
);
