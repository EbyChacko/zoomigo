'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  AlertTriangle,
  ArrowRightLeft,
  Bell,
  CalendarDays,
  CarFront,
  Check,
  CheckCircle2,
  ChevronRight,
  ChevronsDown,
  CircleEuro,
  Clock3,
  CreditCard,
  Home,
  LogOut,
  MapPin,
  Menu,
  MoreHorizontal,
  Pencil,
  Plus,
  Route,
  School,
  Search,
  Settings,
  ShieldCheck,
  UserRoundPlus,
  Users,
  WalletCards,
  X,
} from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';

type Role = 'parent' | 'driver' | 'admin';
type TripStatus =
  | 'awaiting'
  | 'accepted'
  | 'transferred'
  | 'declined'
  | 'completed';
type Direction = 'school' | 'home' | 'both';
type Session = {
  status:
    | 'loading'
    | 'signed_out'
    | 'not_registered'
    | 'pending'
    | 'rejected'
    | 'approved';
  id?: number;
  email?: string;
  fullName?: string;
  role?: Role;
  phone?: string | null;
  address?: string | null;
  eircode?: string | null;
  emailVerifiedAt?: number | null;
};
type Catalog = {
  schools: {
    id: number;
    name: string;
    address?: string;
    eircode?: string;
    opensAt?: string;
    closesAt?: string;
    price?: number;
  }[];
  drivers: { id: number; fullName: string; role?: Role }[];
  children: ChildProfile[];
};

type ChildProfile = {
  id: number;
  parentId?: number;
  schoolId: number;
  fullName: string;
  nickname?: string | null;
  gender?: 'male' | 'female' | null;
  age?: number | null;
  className?: string | null;
  schoolName: string;
  schoolAddress: string;
  schoolEircode: string;
  schoolOpensAt: string;
  schoolClosesAt: string;
  homeAddress: string;
  homeEircode: string;
  photoUrl?: string | null;
};

type FeeRecord = {
  id: number;
  tripId: number;
  parentId: number;
  childId: number;
  driverId?: number | null;
  serviceDate: string;
  direction: 'school' | 'home';
  amount: number;
  paid: number;
  balance: number;
  status: 'awaiting_approval' | 'due' | 'part_paid' | 'paid' | 'void';
  parentName: string;
  childName: string;
  driverName?: string | null;
  schoolName: string;
  pickupTime: string;
};

type PaymentRecord = {
  id: number;
  feeId: number;
  amount: number;
  receivedAt: number;
  note?: string | null;
  parentName: string;
  driverName: string;
  childName: string;
  serviceDate: string;
  direction: 'school' | 'home';
};

type FeeData = { fees: FeeRecord[]; payments: PaymentRecord[] };

type RelatedFeeTotal = {
  id: string;
  name: string;
  trips: number;
  charged: number;
  paid: number;
  due: number;
};

type ReceivableAccount = {
  key: string;
  parentId: number;
  driverId: number;
  parentName: string;
  driverName: string;
  due: number;
};

type Trip = {
  id: number;
  parentId?: number;
  date: string;
  shortDate: string;
  time: string;
  returnTime?: string;
  school: string;
  parent: string;
  children: string[];
  address: string;
  eircode: string;
  direction: Direction;
  status: TripStatus;
  driver: string;
  total: number;
  paid: number;
  serviceDate?: string;
  schoolDriverId?: number;
  homeDriverId?: number;
  schoolDriver?: string;
  homeDriver?: string;
  childIds: number[];
  schoolAddress?: string;
  schoolEircode?: string;
  schoolStatus?: string;
  homeStatus?: string;
  schoolTransfer?: string | null;
  homeTransfer?: string | null;
  schoolMine?: boolean;
  homeMine?: boolean;
};

type TripUpdater = (
  id: number,
  patch: Partial<Trip>,
  message: string,
  legDirection?: 'school' | 'home',
  selectedDriverId?: number,
  operation?: 'transfer' | 'reassign',
) => Promise<boolean>;

const directionStyle = {
  school: {
    label: 'Home → School',
    short: 'To school',
    className: 'bg-[#fff0b7] text-[#765800] border-[#f4cf42]',
  },
  home: {
    label: 'School → Home',
    short: 'To home',
    className: 'bg-[#dff0f8] text-[#246176] border-[#9ccfe1]',
  },
  both: {
    label: 'Both ways',
    short: 'Both ways',
    className: 'bg-[#e3f3d7] text-[#2f6d3a] border-[#9bc986]',
  },
};

const statusStyle: Record<TripStatus, { label: string; className: string }> = {
  awaiting: {
    label: 'Awaiting driver',
    className: 'bg-[#fff1bd] text-[#7c6004]',
  },
  accepted: { label: 'Confirmed', className: 'bg-[#e3f3d7] text-[#2f6d3a]' },
  transferred: {
    label: 'Transferred',
    className: 'bg-[#e8e7fb] text-[#554ca2]',
  },
  declined: { label: 'Unavailable', className: 'bg-[#fde4df] text-[#a43f30]' },
  completed: { label: 'Completed', className: 'bg-[#e8eee4] text-[#596653]' },
};

const euro = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
});

const driverLabel = (driver: Catalog['drivers'][number]) =>
  driver.role === 'admin' ? `${driver.fullName} (Admin)` : driver.fullName;

const formatTripDate = (date?: string) =>
  date
    ? new Intl.DateTimeFormat('en-IE', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(new Date(`${date}T12:00:00`))
    : 'Date unavailable';

export default function HomePage() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [trips, setTrips] = useState<Trip[]>([]);
  const [catalog, setCatalog] = useState<Catalog>({
    schools: [],
    drivers: [],
    children: [],
  });
  const [driverFees, setDriverFees] = useState<FeeData>({
    fees: [],
    payments: [],
  });
  const [parentFees, setParentFees] = useState<FeeData>({
    fees: [],
    payments: [],
  });
  const [price, setPrice] = useState(5);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [mobileNav, setMobileNav] = useState(false);
  const [toast, setToast] = useState('');
  const [activeSection, setActiveSection] = useState('dashboard');

  const loadApp = async () => {
    const profile = await fetch('/api/profile');
    const nextSession = (await profile.json()) as Session;
    setSession(nextSession);
    if (profile.ok && nextSession.status === 'approved') {
      const [tripResponse, catalogResponse, feeResponse, parentFeeResponse] =
        await Promise.all([
          fetch('/api/trips'),
          fetch('/api/catalog'),
          fetch('/api/fees'),
          nextSession.role === 'driver'
            ? fetch('/api/fees?view=parent')
            : Promise.resolve(null),
        ]);
      if (tripResponse.ok) setTrips((await tripResponse.json()) as Trip[]);
      if (catalogResponse.ok) {
        const nextCatalog = (await catalogResponse.json()) as Catalog;
        setCatalog(nextCatalog);
        setPrice(Number(nextCatalog.schools[0]?.price ?? 5));
      }
      if (feeResponse.ok) {
        const data = (await feeResponse.json()) as FeeData;
        setDriverFees(data);
        if (nextSession.role !== 'driver') setParentFees(data);
      }
      if (parentFeeResponse?.ok)
        setParentFees((await parentFeeResponse.json()) as FeeData);
      const notificationResponse = await fetch('/api/notifications');
      if (notificationResponse.ok) {
        const items = (await notificationResponse.json()) as {
          status: string;
        }[];
        setUnread(items.filter((item) => item.status !== 'read').length);
      }
    }
  };

  useEffect(() => {
    void loadApp();
  }, []);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2800);
  };

  const updateTrip = async (
    id: number,
    patch: Partial<Trip>,
    message: string,
    legDirection?: 'school' | 'home',
    selectedDriverId?: number,
    operation?: 'transfer' | 'reassign',
  ) => {
    const trip = trips.find((item) => item.id === id);
    if (!trip) return false;
    {
      const action =
        operation ??
        (patch.status === 'accepted'
          ? 'accept'
          : patch.status === 'declined'
            ? 'decline'
            : 'reassign');
      const targetDriverId =
        selectedDriverId ??
        catalog.drivers.find((driver) => driver.fullName === patch.driver)?.id;
      const legs = legDirection
        ? [legDirection]
        : trip.direction === 'both'
          ? ['school', 'home']
          : [trip.direction];
      const responses = await Promise.all(
        legs.map((legDirection) =>
          fetch(`/api/trips/${id}`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action, legDirection, targetDriverId }),
          }),
        ),
      );
      const failed = responses.find((response) => !response.ok);
      if (failed) {
        const result = (await failed.json()) as { error?: string };
        notify(result.error ?? 'This trip could not be updated.');
        return false;
      }
    }
    await loadApp();
    notify(message);
    return true;
  };

  const saveBooking = async (trip: Trip, existingId?: number) => {
    const schoolId =
      catalog.schools.find((item) => item.name === trip.school)?.id ??
      catalog.schools[0]?.id;
    const selectedChild = catalog.children.find(
      (child) => child.id === trip.childIds[0],
    );
    const parentId = role === 'admin' ? selectedChild?.parentId : undefined;
    const payload = {
      ...trip,
      parentId,
      serviceDate: trip.serviceDate,
      schoolId,
      childIds: trip.childIds,
      pickupAddress: trip.address,
      pickupEircode: trip.eircode,
      pickupTime: trip.time,
    };
    const response = await fetch(
      existingId ? `/api/trips/${existingId}` : '/api/trips',
      {
        method: existingId ? 'PATCH' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      },
    );
    if (!response.ok)
      return notify(
        ((await response.json()) as { error?: string }).error ??
          'Could not save this booking.',
      );
    await loadApp();
    notify(
      existingId
        ? 'Booking updated. The selected drivers must approve it again.'
        : 'Trip requested. Your selected drivers were notified.',
    );
  };

  if (session.status === 'loading') return <LoadingScreen />;
  if (session.status === 'signed_out')
    return <AuthScreen onAuthenticated={loadApp} />;
  if (session.status === 'pending' || session.status === 'rejected')
    return <ApprovalScreen status={session.status} />;
  const role = session.role ?? 'parent';
  return (
    <main className="app-shell min-h-dvh overflow-x-clip bg-transparent text-foreground">
      <a href="#dashboard-content" className="skip-link">
        Skip to main content
      </a>
      <Header
        unread={unread}
        onNotifications={() => setNotificationsOpen(true)}
        onMenu={() => setMobileNav(!mobileNav)}
      />
      <div className="w-full lg:pl-[264px] xl:pr-[224px]">
        <Sidebar
          role={role}
          name={session.fullName ?? 'Zoomigo user'}
          open={mobileNav}
          onClose={() => setMobileNav(false)}
          activeSection={activeSection}
          onNavigate={setActiveSection}
        />
        <RightUtilityRail />
        <section
          id="dashboard-content"
          className="content-viewport mx-auto min-w-0 max-w-[1050px] px-4 pb-5 pt-28 sm:px-5 lg:px-6 lg:pb-6 lg:pt-28"
        >
          {activeSection === 'account' ? (
            <AccountSettings
              session={session}
              onSaved={loadApp}
              notify={notify}
            />
          ) : activeSection === 'parent-children' ? (
            <ChildrenDashboard
              children={catalog.children}
              session={session}
              onSaved={loadApp}
              notify={notify}
            />
          ) : activeSection === 'fees-payments' ||
            activeSection === 'parent-payments' ||
            activeSection === 'driver-payments' ||
            activeSection === 'admin-payments' ? (
            <UnifiedFeesDashboard
              role={role}
              parentData={parentFees}
              driverData={driverFees}
              onSaved={loadApp}
              notify={notify}
            />
          ) : activeSection === 'parent-booking' ||
            (activeSection === 'dashboard' && role === 'parent') ? (
            <ParentDashboard
              trips={trips}
              price={price}
              parentName={session.fullName ?? ''}
              catalog={catalog}
              onBook={saveBooking}
            />
          ) : activeSection === 'driver-trips' ||
            (activeSection === 'dashboard' && role === 'driver') ? (
            <DriverDashboard
              trips={trips}
              driverId={session.id}
              driverName={session.fullName ?? 'driver'}
              drivers={catalog.drivers}
              fees={driverFees}
              updateTrip={updateTrip}
            />
          ) : activeSection === 'admin-schools' ? (
            <AdminSchoolsPage catalog={catalog} />
          ) : activeSection === 'admin-pricing' ? (
            <AdminPricingPage
              catalog={catalog}
              price={price}
              setPrice={setPrice}
              notify={notify}
            />
          ) : activeSection === 'admin-accounts' ? (
            <AdminAccountsPage notify={notify} />
          ) : (
            <AdminDashboard
              trips={trips}
              catalog={catalog}
              updateTrip={updateTrip}
              notify={notify}
              onOpenParent={() => setActiveSection('parent-booking')}
            />
          )}
        </section>
        <ScrollCue />
      </div>
      {notificationsOpen && (
        <NotificationPanel
          role={role}
          onClose={() => setNotificationsOpen(false)}
          onNavigate={(section) => {
            setActiveSection(section);
            setNotificationsOpen(false);
          }}
          onUnreadChange={setUnread}
        />
      )}
      {toast && (
        <output
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-[70] flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 items-center justify-center gap-2 rounded-xl bg-[#173d25] px-4 py-3 text-center text-base font-bold text-white shadow-2xl"
        >
          <CheckCircle2 className="size-4 text-[#c9e9b6]" />
          {toast}
        </output>
      )}
    </main>
  );
}

function AuthScreen({
  onAuthenticated,
}: {
  onAuthenticated: () => Promise<void>;
}) {
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'admin-setup'>(
    'login',
  );
  const [signupRole, setSignupRole] = useState<'parent' | 'driver'>('parent');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [approvalNeeded, setApprovalNeeded] = useState(false);
  const [adminSetupAvailable, setAdminSetupAvailable] = useState(false);

  useEffect(() => {
    void fetch('/api/auth/setup-admin')
      .then(async (response) => {
        if (response.ok) {
          const result = (await response.json()) as { available?: boolean };
          setAdminSetupAvailable(Boolean(result.available));
        }
      })
      .catch(() => undefined);
  }, []);

  const submit = async (
    event: React.SyntheticEvent<HTMLFormElement, SubmitEvent>,
  ) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const passwordEntry = form.get('password');
    const password = typeof passwordEntry === 'string' ? passwordEntry : '';
    if (authMode !== 'login' && password !== form.get('confirmPassword')) {
      setError('Passwords do not match.');
      setSaving(false);
      return;
    }
    const endpoint =
      authMode === 'login'
        ? '/api/auth/login'
        : authMode === 'signup'
          ? '/api/signup'
          : '/api/auth/setup-admin';
    const body = Object.fromEntries(form.entries());
    if (authMode === 'signup') body.role = signupRole;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = (await response.json()) as { error?: string };
    setSaving(false);
    if (!response.ok) {
      setError(result.error ?? 'Unable to continue. Please try again.');
      return;
    }
    if (authMode === 'signup') {
      setApprovalNeeded(true);
      return;
    }
    await onAuthenticated();
  };

  if (approvalNeeded)
    return (
      <ApprovalScreen
        status="pending"
        onReturn={() => {
          setApprovalNeeded(false);
          setAuthMode('login');
        }}
      />
    );

  return (
    <main className="auth-shell">
      <div className="auth-backdrop" />
      <section className="auth-card auth-entry-card">
        <ZoomigoLogo className="mx-auto w-48 sm:w-56" />
        <p className="mt-2 text-center text-sm font-bold text-[#202A44]/70">
          Your friendly travel Companion.
        </p>

        <div
          className="auth-tabs mt-6 grid grid-cols-2 gap-1 rounded-2xl bg-white/55 p-1"
          role="group"
          aria-label="Account access"
        >
          <button
            type="button"
            aria-pressed={authMode === 'login'}
            onClick={() => setAuthMode('login')}
            className={`auth-tab ${authMode === 'login' ? 'active' : ''}`}
          >
            Log in
          </button>
          <button
            type="button"
            aria-pressed={authMode === 'signup'}
            onClick={() => setAuthMode('signup')}
            className={`auth-tab ${authMode === 'signup' ? 'active' : ''}`}
          >
            Sign up
          </button>
        </div>

        <form onSubmit={submit} className="mt-6">
          <div className="text-center">
            <h1 className="font-heading text-xl font-bold text-[#202A44]">
              {authMode === 'login'
                ? 'Welcome back'
                : authMode === 'signup'
                  ? 'Create your account'
                  : 'Set up administrator login'}
            </h1>
            <p className="mt-1 text-sm leading-5 text-muted-foreground">
              {authMode === 'login'
                ? 'Enter your Zoomigo email and password.'
                : authMode === 'signup'
                  ? 'Parents and drivers can request access here.'
                  : 'Create the password for the existing Zoomigo administrator.'}
            </p>
          </div>

          {authMode === 'signup' && (
            <>
              <fieldset className="mt-5">
                <legend className="field-label">Sign up as</legend>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  {(['parent', 'driver'] as const).map((item) => (
                    <button
                      type="button"
                      key={item}
                      aria-pressed={signupRole === item}
                      onClick={() => setSignupRole(item)}
                      className={`role-choice compact ${signupRole === item ? 'selected' : ''}`}
                    >
                      {item === 'parent' ? (
                        <Users aria-hidden="true" className="size-5" />
                      ) : (
                        <CarFront aria-hidden="true" className="size-5" />
                      )}
                      <span>{item}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Field label="Full name">
                  <input
                    name="fullName"
                    required
                    autoComplete="name"
                    className="form-control"
                  />
                </Field>
                <Field label="Mobile number">
                  <input
                    name="phone"
                    required
                    type="tel"
                    autoComplete="tel"
                    className="form-control"
                  />
                </Field>
              </div>
            </>
          )}

          <div className="mt-4 space-y-3">
            <Field label="Email address">
              <input
                name="email"
                required
                type="email"
                autoComplete="email"
                className="form-control"
              />
            </Field>
            <Field
              label={authMode === 'admin-setup' ? 'New password' : 'Password'}
            >
              <input
                name="password"
                required
                type="password"
                minLength={10}
                autoComplete={
                  authMode === 'login' ? 'current-password' : 'new-password'
                }
                className="form-control"
              />
            </Field>
            {authMode !== 'login' && (
              <Field label="Confirm password">
                <input
                  name="confirmPassword"
                  required
                  type="password"
                  minLength={10}
                  autoComplete="new-password"
                  className="form-control"
                />
              </Field>
            )}
            {authMode === 'signup' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Home address">
                  <input
                    name="address"
                    autoComplete="street-address"
                    className="form-control"
                  />
                </Field>
                <Field label="Eircode">
                  <input
                    name="eircode"
                    autoComplete="postal-code"
                    className="form-control uppercase"
                  />
                </Field>
              </div>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl bg-[#fde4df] p-3 text-sm font-bold text-[#96372d]"
            >
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={saving}
            className="auth-primary mt-5 w-full"
          >
            <ShieldCheck aria-hidden="true" className="size-5" />
            {saving
              ? 'Please wait…'
              : authMode === 'login'
                ? 'Log in securely'
                : authMode === 'signup'
                  ? 'Create account for approval'
                  : 'Set administrator password'}
          </button>
          {authMode === 'signup' && (
            <p className="mt-4 text-center text-xs leading-5 text-muted-foreground">
              The administrator will be notified. Your account remains locked
              until it is approved.
            </p>
          )}
          {(adminSetupAvailable || authMode === 'admin-setup') && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setAuthMode(
                  authMode === 'admin-setup' ? 'login' : 'admin-setup',
                );
              }}
              className="mx-auto mt-4 block text-xs font-bold text-[#6C4BD3]"
            >
              {authMode === 'admin-setup'
                ? 'Back to login'
                : 'Administrator first-time setup'}
            </button>
          )}
        </form>
      </section>
    </main>
  );
}
function ApprovalScreen({
  status,
  onReturn,
}: {
  status: 'pending' | 'rejected';
  onReturn?: () => void;
}) {
  return (
    <main className="auth-shell">
      <div className="auth-backdrop" />
      <section className="auth-card text-center">
        <ZoomigoLogo className="mx-auto mb-6 w-48" />
        <span
          className={`mx-auto grid size-16 place-items-center rounded-2xl ${status === 'pending' ? 'bg-[#fff1bd] text-[#765700]' : 'bg-[#fde4df] text-[#96372d]'}`}
        >
          {status === 'pending' ? (
            <Clock3 className="size-8" />
          ) : (
            <AlertTriangle className="size-8" />
          )}
        </span>
        <h1 className="mt-6 text-3xl font-bold">
          {status === 'pending' ? 'Approval pending' : 'Access not approved'}
        </h1>
        <p className="mt-3 text-muted-foreground">
          Admin Approval needed, contact admin.
        </p>
        <button
          type="button"
          onClick={
            onReturn ??
            (async () => {
              await fetch('/api/auth/logout', { method: 'POST' });
              window.location.reload();
            })
          }
          className="auth-secondary mt-6"
        >
          Return to login
        </button>
      </section>
    </main>
  );
}

function LoadingScreen() {
  return (
    <main className="auth-shell" aria-busy="true">
      <section className="auth-card text-center">
        <ZoomigoLogo className="mx-auto mb-6 w-48" />
        <span className="mx-auto block size-10 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
        <p className="mt-4 font-bold">Loading your Zoomigo account…</p>
      </section>
    </main>
  );
}

function AccountSettings({
  session,
  onSaved,
  notify,
}: {
  session: Session;
  onSaved: () => Promise<void>;
  notify: (message: string) => void;
}) {
  const [fullName, setFullName] = useState(session.fullName ?? '');
  const [phone, setPhone] = useState(session.phone ?? '');
  const [address, setAddress] = useState(session.address ?? '');
  const [eircode, setEircode] = useState(session.eircode ?? '');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    const response = await fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ fullName, phone, address, eircode }),
    });
    setSaving(false);
    if (!response.ok)
      return notify(
        ((await response.json()) as { error?: string }).error ??
          'Could not update your account.',
      );
    await onSaved();
    notify('Your account details were updated.');
  };
  return (
    <>
      <PageTitle
        eyebrow="Personal account"
        title="Keep your details up to date."
        subtitle="Your approved email is protected. Update the contact details used for school trips and collections."
      />
      <Card className="max-w-3xl">
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#f2f8e9] p-4 text-[#2f6d3a]">
          <ShieldCheck className="size-5" />
          <div>
            <p className="font-black">Account email</p>
            <p className="text-sm">{session.email}</p>
          </div>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <input
              className="form-control"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </Field>
          <Field label="Mobile number">
            <input
              className="form-control"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </Field>
          <Field label="Address">
            <input
              className="form-control"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </Field>
          <Field label="Eircode">
            <input
              className="form-control uppercase"
              value={eircode}
              onChange={(e) => setEircode(e.target.value.toUpperCase())}
            />
          </Field>
        </div>
        <PrimaryButton onClick={save}>
          {saving ? 'Saving…' : 'Save account details'}
        </PrimaryButton>
      </Card>
    </>
  );
}

function Header({
  unread,
  onNotifications,
  onMenu,
}: {
  unread: number;
  onNotifications: () => void;
  onMenu: () => void;
}) {
  const [hidden, setHidden] = useState(false);
  const lastScrollTop = useRef(0);

  useEffect(() => {
    const content = document.getElementById('dashboard-content');
    if (!content) return;

    const handleScroll = () => {
      const currentScrollTop = content.scrollTop;
      const movement = currentScrollTop - lastScrollTop.current;

      if (currentScrollTop <= 16) setHidden(false);
      else if (movement > 2) setHidden(true);
      else if (movement < -2) setHidden(false);

      lastScrollTop.current = currentScrollTop;
    };

    content.addEventListener('scroll', handleScroll, { passive: true });
    return () => content.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <header
      className={`floating-navbar fixed left-3 right-3 top-4 z-40 rounded-full border border-white/80 bg-white/65 shadow-[0_14px_40px_rgba(32,42,68,.14)] backdrop-blur-2xl transition-[transform,opacity] duration-300 sm:left-5 sm:right-5 lg:left-[284px] lg:right-5 ${hidden ? 'navbar-hidden' : ''}`}
    >
      <div className="mx-auto grid h-16 max-w-[1276px] grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 px-3 sm:px-4 lg:grid-cols-[minmax(0,1fr)_44px] lg:px-6">
        <button
          aria-label="Open menu"
          onClick={onMenu}
          className="icon-button lg:hidden"
        >
          <Menu className="size-5" />
        </button>
        <div className="flex min-w-0 justify-center lg:justify-start">
          <ZoomigoLogo className="w-28 sm:w-36 lg:w-40" />
        </div>
        <button
          aria-label={
            unread
              ? `Open notifications, ${unread} unread`
              : 'Open notifications'
          }
          onClick={onNotifications}
          className="icon-button relative justify-self-end"
        >
          <Bell className="size-[18px]" />
          {unread > 0 && (
            <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-destructive text-xs font-bold text-white ring-2 ring-white">
              <span aria-hidden="true">{unread}</span>
            </span>
          )}
        </button>
      </div>
    </header>
  );
}

function ScrollCue() {
  const scrollContent = () => {
    const content = document.getElementById('dashboard-content');
    if (!content) return;
    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    content.scrollBy({
      top: Math.max(240, content.clientHeight * 0.7),
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  };

  return (
    <button
      type="button"
      onClick={scrollContent}
      aria-label="Scroll down to see more content"
      className="scroll-cue fixed left-1/2 z-30 flex min-h-11 -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-white/70 bg-white/45 px-3.5 py-2 text-xs font-extrabold uppercase tracking-[0.08em] text-[#202A44] shadow-[0_6px_18px_rgba(32,42,68,.12)] backdrop-blur-lg transition-colors hover:bg-white/60"
    >
      <span>Scroll</span>
      <ChevronsDown
        aria-hidden="true"
        className="scroll-cue-icon size-4 text-primary"
      />
    </button>
  );
}

function RightUtilityRail() {
  const [now, setNow] = useState<Date | null>(null);
  const [utilityDate, setUtilityDate] = useState<Date | undefined>();

  useEffect(() => {
    const currentDate = new Date();
    setNow(currentDate);
    setUtilityDate(currentDate);
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const hourAngle = now
    ? (now.getHours() % 12) * 30 + now.getMinutes() * 0.5
    : 0;
  const minuteAngle = now ? now.getMinutes() * 6 + now.getSeconds() * 0.1 : 0;
  const secondAngle = now ? now.getSeconds() * 6 : 0;
  const timeLabel = now
    ? new Intl.DateTimeFormat('en-IE', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(now)
    : '--:--:--';

  return (
    <aside
      aria-label="Date and time"
      className="fixed bottom-[220px] right-4 top-28 z-20 hidden w-[clamp(190px,16vw,210px)] flex-col gap-3 overflow-y-auto pb-2 xl:flex"
    >
      <section className="utility-glass rounded-2xl border border-white/75 p-2.5 text-center">
        <div
          className="analog-clock mx-auto"
          role="img"
          aria-label={`Current time ${timeLabel}`}
        >
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((mark) => (
            <span
              key={mark}
              className="clock-mark"
              style={{ transform: `rotate(${mark * 30}deg)` }}
            />
          ))}
          <span
            className="clock-hand clock-hand-hour"
            style={{ transform: `translateX(-50%) rotate(${hourAngle}deg)` }}
          />
          <span
            className="clock-hand clock-hand-minute"
            style={{ transform: `translateX(-50%) rotate(${minuteAngle}deg)` }}
          />
          <span
            className="clock-hand clock-hand-second"
            style={{ transform: `translateX(-50%) rotate(${secondAngle}deg)` }}
          />
          <span className="clock-centre" />
        </div>
        <p className="mt-2 font-heading text-base font-bold text-[#202A44]">
          {timeLabel}
        </p>
      </section>

      <section
        aria-label="Calendar"
        className="utility-glass rounded-2xl border border-white/75 p-2.5"
      >
        <Calendar
          mode="single"
          selected={utilityDate}
          onSelect={setUtilityDate}
          showOutsideDays={false}
          className="zoomigo-calendar mx-auto bg-transparent p-0 [--cell-size:25px]"
          classNames={{
            root: 'mx-auto w-fit max-w-full',
            month: 'flex w-fit flex-col gap-2',
            month_grid: 'w-fit',
            weekdays: 'grid grid-cols-7 text-[10px]',
            week: 'mt-1 grid grid-cols-7',
            today: 'calendar-today',
            selected: 'calendar-selected',
          }}
        />
      </section>
    </aside>
  );
}

function Sidebar({
  role,
  name,
  open,
  onClose,
  activeSection,
  onNavigate,
}: {
  role: Role;
  name: string;
  open: boolean;
  onClose: () => void;
  activeSection: string;
  onNavigate: (section: string) => void;
}) {
  const menus = {
    parent: [
      {
        title: 'Parent role',
        items: [
          ['Booking', 'parent-booking', Home],
          ['Kids details', 'parent-children', UserRoundPlus],
          ['Fees & payments', 'parent-payments', CreditCard],
          ['Personal account', 'account', Settings],
        ],
      },
    ],
    driver: [
      {
        title: 'Driver role',
        items: [['Trip details', 'driver-trips', Route]],
      },
      {
        title: 'Parent role',
        items: [
          ['Booking', 'parent-booking', Home],
          ['Kids details', 'parent-children', UserRoundPlus],
        ],
      },
      {
        title: 'Shared',
        items: [['Fees & payments', 'fees-payments', WalletCards]],
      },
      { title: 'Account', items: [['Personal account', 'account', Settings]] },
    ],
    admin: [
      {
        title: 'Admin role',
        items: [
          ['Dashboard', 'admin-dashboard', Home],
          ['School details', 'admin-schools', School],
          ['Trip fees', 'admin-pricing', CircleEuro],
          ['Driver & parent accounts', 'admin-accounts', Users],
          ['Fees & payments', 'fees-payments', WalletCards],
        ],
      },
      {
        title: 'Driver role',
        items: [['Trip details', 'driver-trips', Route]],
      },
      {
        title: 'Parent role',
        items: [
          ['Booking', 'parent-booking', Home],
          ['Kids details', 'parent-children', UserRoundPlus],
        ],
      },
      { title: 'Account', items: [['Personal account', 'account', Settings]] },
    ],
  } as const;
  return (
    <>
      <button
        aria-label="Close menu overlay"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/20 lg:hidden ${open ? 'block' : 'hidden'}`}
      />
      <aside
        className={`${open ? 'translate-x-0' : '-translate-x-full'} glass-sidebar fixed inset-y-0 left-0 z-50 flex w-[min(292px,90vw)] flex-col overflow-y-auto border-r border-white/25 bg-[#202A44]/88 px-4 pb-6 pt-20 text-white shadow-2xl backdrop-blur-2xl transition-transform lg:bottom-0 lg:top-0 lg:z-30 lg:h-dvh lg:w-[264px] lg:translate-x-0 lg:pt-7`}
      >
        <button
          onClick={onClose}
          aria-label="Close menu"
          className="absolute right-4 top-4 grid size-9 place-items-center rounded-xl bg-white lg:hidden"
        >
          <X className="size-4" />
        </button>
        <div className="mb-6 rounded-2xl border border-white/20 bg-white/10 p-3 text-white shadow-sm backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#FFE66D] text-sm font-black text-[#202A44]">
              {name
                .split(' ')
                .map((part) => part[0])
                .join('')
                .slice(0, 2)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-black">{name}</p>
              <p className="text-xs font-bold capitalize text-[#19C3C8]">
                {role} role
              </p>
            </div>
          </div>
        </div>
        <nav className="space-y-1.5" aria-label={`${role} navigation`}>
          {menus[role].map((group) => (
            <div key={group.title} className="mb-5 last:mb-0">
              <p className="mb-2 px-3 text-[11px] font-black uppercase tracking-[.16em] text-[#FFE66D]">
                {group.title}
              </p>
              <div className="space-y-1.5">
                {group.items.map(([label, section, Icon]) => (
                  <button
                    key={section}
                    onClick={() => {
                      onNavigate(section);
                      onClose();
                    }}
                    className={`flex min-h-11 w-full items-center gap-3 whitespace-nowrap rounded-xl px-3 text-sm font-bold transition ${activeSection === section || (section === 'admin-dashboard' && activeSection === 'dashboard') ? 'bg-white/90 text-[#202A44] shadow-md' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}
                  >
                    <Icon className="size-[18px] shrink-0" />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <button
          type="button"
          onClick={async () => {
            await fetch('/api/auth/logout', { method: 'POST' });
            window.location.reload();
          }}
          className="mt-auto flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 text-sm font-bold text-white transition hover:bg-white/20"
        >
          <LogOut className="size-4" /> Sign out
        </button>
      </aside>
    </>
  );
}

function TomorrowCard({
  accountRole,
  trip,
}: {
  accountRole: Role;
  trip: Trip;
}) {
  return (
    <section className="tomorrow-card relative mb-5 overflow-hidden rounded-2xl border border-white/25 bg-[#202A44]/85 p-4 text-white shadow-[0_12px_32px_rgba(32,42,68,.2)] backdrop-blur-xl sm:p-5">
      <Image
        src="/zoomigo-background.png"
        alt=""
        fill
        sizes="(min-width: 768px) 52vw, 100vw"
        className="absolute inset-y-0 right-0 h-full w-[52%] object-cover object-right opacity-[.18] mix-blend-luminosity"
      />
      <div className="relative z-10 flex flex-col justify-between gap-5 md:flex-row md:items-center">
        <div className="max-w-xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-sm font-bold text-white">
            <CalendarDays className="size-3.5" /> Tomorrow’s school run
          </div>
          <h2 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">
            {accountRole === 'driver'
              ? `${trip.children.length} passengers ready for your morning route.`
              : 'Two happy passengers, one easy morning.'}
          </h2>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#e5f2dc]">
            <span className="flex items-center gap-1.5">
              <Clock3 className="size-4" />
              {trip.time} pickup
            </span>
            <span className="flex items-center gap-1.5">
              <MapPin className="size-4" />
              {trip.address}, {trip.eircode}
            </span>
            <span className="flex items-center gap-1.5">
              <Users className="size-4" />
              {trip.children.join(' & ')}
            </span>
          </div>
        </div>
        <div className="flex w-full min-w-0 items-center gap-3 rounded-2xl bg-white p-3 text-[#25331f] shadow-xl md:w-auto md:min-w-[240px]">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#ffe38a] text-base font-bold text-[#173d25]">
            {(accountRole === 'driver' ? trip.parent : trip.driver)
              .split(' ')
              .map((part) => part[0])
              .join('')
              .slice(0, 2)
              .toUpperCase() || 'ZM'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#52714f]">
              {accountRole === 'driver'
                ? 'Family confirmed'
                : 'Driver confirmed'}
            </p>
            <p className="truncate text-base font-bold">
              {accountRole === 'driver' ? trip.parent : trip.driver}
            </p>
            <p className="text-xs text-[#6b7465]">
              {accountRole === 'driver'
                ? trip.school
                : directionStyle[trip.direction].label}
            </p>
          </div>
          <ChevronRight className="size-4 text-[#83917a]" />
        </div>
      </div>
    </section>
  );
}

function ChildrenDashboard({
  children,
  session,
  onSaved,
  notify,
}: {
  children: ChildProfile[];
  session: Session;
  onSaved: () => Promise<void>;
  notify: (message: string) => void;
}) {
  const [showForm, setShowForm] = useState(children.length === 0);
  const [editingChild, setEditingChild] = useState<ChildProfile | null>(null);
  const [saving, setSaving] = useState(false);

  const closeForm = () => {
    setShowForm(false);
    setEditingChild(null);
  };

  const openNewStudent = () => {
    if (showForm && !editingChild) return closeForm();
    setEditingChild(null);
    setShowForm(true);
  };

  const openEditStudent = (child: ChildProfile) => {
    setEditingChild(child);
    setShowForm(true);
    window.requestAnimationFrame(() =>
      document
        .getElementById('student-profile-form')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  };

  const submit = async (
    event: React.SyntheticEvent<HTMLFormElement, SubmitEvent>,
  ) => {
    event.preventDefault();
    setSaving(true);
    const form = event.currentTarget;
    const formData = new FormData(form);
    if (editingChild) formData.set('childId', String(editingChild.id));
    const response = await fetch('/api/children', {
      method: editingChild ? 'PATCH' : 'POST',
      body: formData,
    });
    setSaving(false);
    if (!response.ok) {
      notify(
        ((await response.json()) as { error?: string }).error ??
          'Could not save this child.',
      );
      return;
    }
    form.reset();
    closeForm();
    await onSaved();
    notify(
      editingChild
        ? 'Student details updated.'
        : 'Child profile added. It is ready to use for bookings.',
    );
  };

  return (
    <>
      <PageTitle
        eyebrow="Parent role"
        title="Kids details"
        subtitle="Save each child’s school and travel details once, then select them when booking."
        side={
          <button
            type="button"
            className="action-btn bg-[#FF6B2C] text-white"
            onClick={openNewStudent}
          >
            <Plus className="size-4" />{' '}
            {showForm && !editingChild ? 'Close form' : 'Add student'}
          </button>
        }
      />
      {showForm && (
        <Card id="student-profile-form" className="mb-5 scroll-mt-28">
          <CardHeading
            title={
              editingChild ? 'Edit student profile' : 'New student profile'
            }
            subtitle={
              editingChild
                ? 'Update the saved details below. Leave the photo field empty to keep the current photo.'
                : 'Fields marked with * are required. Photos can be JPG, PNG or WebP up to 4 MB.'
            }
          />
          <form
            key={editingChild?.id ?? 'new-student'}
            onSubmit={submit}
            className="mt-4 grid gap-3 md:grid-cols-2"
            encType="multipart/form-data"
          >
            <Field label="Full name *">
              <input
                name="fullName"
                required
                className="form-control"
                autoComplete="off"
                defaultValue={editingChild?.fullName ?? ''}
              />
            </Field>
            <Field label="Nickname (optional)">
              <input
                name="nickname"
                className="form-control"
                autoComplete="off"
                defaultValue={editingChild?.nickname ?? ''}
              />
            </Field>
            <Field label="Gender *">
              <select
                name="gender"
                required
                defaultValue={editingChild?.gender ?? ''}
                className="form-control"
              >
                <option value="" disabled>
                  Select
                </option>
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </Field>
            <Field label="Age *">
              <input
                name="age"
                required
                type="number"
                min="2"
                max="19"
                className="form-control"
                defaultValue={editingChild?.age ?? ''}
              />
            </Field>
            <Field label="Class *">
              <input
                name="className"
                required
                placeholder="e.g. 3rd Class"
                className="form-control"
                defaultValue={editingChild?.className ?? ''}
              />
            </Field>
            <Field label="Child photo">
              <input
                name="photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="form-control p-1.5 file:mr-3 file:h-9 file:rounded-lg file:border-0 file:bg-[#FFE66D] file:px-4 file:py-0 file:font-bold"
              />
            </Field>
            <div className="md:col-span-2 mt-1 border-t border-border pt-3">
              <p className="font-heading text-lg font-bold">School details</p>
            </div>
            <Field label="School name *">
              <input
                name="schoolName"
                required
                className="form-control"
                defaultValue={editingChild?.schoolName ?? ''}
              />
            </Field>
            <Field label="School Eircode *">
              <input
                name="schoolEircode"
                required
                className="form-control uppercase"
                defaultValue={editingChild?.schoolEircode ?? ''}
              />
            </Field>
            <div className="md:col-span-2">
              <Field label="School address *">
                <input
                  name="schoolAddress"
                  required
                  className="form-control"
                  defaultValue={editingChild?.schoolAddress ?? ''}
                />
              </Field>
            </div>
            <Field label="School opening time *">
              <input
                name="schoolOpensAt"
                required
                type="time"
                className="form-control"
                defaultValue={editingChild?.schoolOpensAt ?? ''}
              />
            </Field>
            <Field label="School closing time *">
              <input
                name="schoolClosesAt"
                required
                type="time"
                className="form-control"
                defaultValue={editingChild?.schoolClosesAt ?? ''}
              />
            </Field>
            <div className="md:col-span-2 mt-1 border-t border-border pt-3">
              <p className="font-heading text-lg font-bold">Home details</p>
            </div>
            <Field label="Home address *">
              <input
                name="homeAddress"
                required
                defaultValue={
                  editingChild?.homeAddress ?? session.address ?? ''
                }
                className="form-control"
              />
            </Field>
            <Field label="Home Eircode *">
              <input
                name="homeEircode"
                required
                defaultValue={
                  editingChild?.homeEircode ?? session.eircode ?? ''
                }
                className="form-control uppercase"
              />
            </Field>
            <div className="flex flex-wrap gap-2 md:col-span-2">
              <PrimaryButton onClick={() => undefined} disabled={saving}>
                {saving
                  ? 'Saving student…'
                  : editingChild
                    ? 'Save changes'
                    : 'Save student profile'}
              </PrimaryButton>
              {editingChild && (
                <button
                  type="button"
                  onClick={closeForm}
                  className="action-btn border border-[#c9d2df] bg-white text-[#202A44]"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </Card>
      )}
      {children.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {children.map((child) => (
            <article
              key={child.id}
              className="overflow-hidden rounded-2xl border border-white/80 bg-white/82 shadow-[0_10px_28px_rgba(32,42,68,.09)] backdrop-blur-xl"
            >
              <div className="flex items-center gap-4 bg-[#202A44] p-4 text-white">
                <div className="relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#FFE66D] text-2xl font-black text-[#202A44]">
                  {child.photoUrl ? (
                    <Image
                      src={child.photoUrl}
                      alt={`${child.fullName} profile`}
                      fill
                      sizes="80px"
                      className="object-cover"
                      unoptimized
                    />
                  ) : (
                    child.fullName.slice(0, 1)
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-black uppercase tracking-[.18em] text-[#19C3C8]">
                    Zoomigo student
                  </p>
                  <h2 className="truncate font-heading text-xl font-bold">
                    {child.fullName}
                  </h2>
                  <p className="text-sm text-white/70">
                    {child.nickname ? `“${child.nickname}” · ` : ''}
                    {child.className}
                  </p>
                  <p className="mt-1 text-xs font-bold capitalize text-[#FFE66D]">
                    {child.gender} · {child.age} years
                  </p>
                </div>
              </div>
              <div className="grid gap-3 p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs font-black uppercase text-[#FF6B2C]">
                    School
                  </p>
                  <p className="mt-1 font-bold">{child.schoolName}</p>
                  <p className="text-muted-foreground">
                    {child.schoolAddress}, {child.schoolEircode}
                  </p>
                  <p className="mt-1 text-xs">
                    {child.schoolOpensAt}–{child.schoolClosesAt}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-black uppercase text-[#19C3C8]">
                    Home
                  </p>
                  <p className="mt-1 font-bold">{child.homeAddress}</p>
                  <p className="text-muted-foreground">{child.homeEircode}</p>
                  <p className="mt-3 text-xs font-bold text-[#6C4BD3]">
                    Student ID ZM-{String(child.id).padStart(5, '0')}
                  </p>
                </div>
              </div>
              <div className="border-t border-[#dfe4eb] px-4 py-3">
                <button
                  type="button"
                  onClick={() => openEditStudent(child)}
                  className="action-btn w-full justify-center border border-[#c9d2df] bg-white text-[#202A44] sm:w-auto"
                >
                  <Pencil className="size-4" /> Edit student details
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : !showForm ? (
        <Card>
          <p className="py-8 text-center text-sm text-muted-foreground">
            No kids have been added yet.
          </p>
        </Card>
      ) : null}
    </>
  );
}

function UnifiedFeesDashboard({
  role,
  parentData,
  driverData,
  onSaved,
  notify,
}: {
  role: Role;
  parentData: FeeData;
  driverData: FeeData;
  onSaved: () => Promise<void>;
  notify: (message: string) => void;
}) {
  const [view, setView] = useState<'parent' | 'driver'>(
    role === 'driver' ? 'driver' : 'parent',
  );

  if (role === 'admin')
    return (
      <FeesDashboard
        data={driverData}
        mode="admin"
        onSaved={onSaved}
        notify={notify}
      />
    );

  if (role === 'parent')
    return (
      <FeesDashboard
        data={parentData}
        mode="parent"
        onSaved={onSaved}
        notify={notify}
      />
    );

  return (
    <>
      <div
        className="mb-4 inline-flex rounded-2xl border border-white/70 bg-white/65 p-1.5 backdrop-blur-xl"
        role="tablist"
        aria-label="Fees and payments view"
      >
        <button
          type="button"
          role="tab"
          aria-selected={view === 'driver'}
          onClick={() => setView('driver')}
          className={`min-h-11 rounded-xl px-4 text-sm font-extrabold transition ${view === 'driver' ? 'bg-[#202A44] text-white' : 'text-[#202A44] hover:bg-white/70'}`}
        >
          Driver collections
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'parent'}
          onClick={() => setView('parent')}
          className={`min-h-11 rounded-xl px-4 text-sm font-extrabold transition ${view === 'parent' ? 'bg-[#202A44] text-white' : 'text-[#202A44] hover:bg-white/70'}`}
        >
          Family fees
        </button>
      </div>
      <FeesDashboard
        data={view === 'driver' ? driverData : parentData}
        mode={view}
        onSaved={onSaved}
        notify={notify}
      />
    </>
  );
}

function FeesDashboard({
  data,
  mode,
  onSaved,
  notify,
}: {
  data: FeeData;
  mode: 'parent' | 'driver' | 'admin';
  onSaved: () => Promise<void>;
  notify: (message: string) => void;
}) {
  const [receiptAccountKey, setReceiptAccountKey] = useState('');
  const [receiptAmount, setReceiptAmount] = useState('');
  const total = data.fees
    .filter(
      (fee) => fee.status !== 'void' && fee.status !== 'awaiting_approval',
    )
    .reduce((sum, fee) => sum + Number(fee.amount), 0);
  const paid = data.fees.reduce((sum, fee) => sum + Number(fee.paid), 0);
  const pending = data.fees
    .filter((fee) => ['due', 'part_paid'].includes(fee.status))
    .reduce((sum, fee) => sum + Number(fee.balance), 0);
  const groupFees = (
    getKey: (fee: FeeRecord) => string,
    getName: (fee: FeeRecord) => string,
  ) =>
    Array.from(
      data.fees
        .filter(
          (fee) => fee.status !== 'void' && fee.status !== 'awaiting_approval',
        )
        .reduce((groups, fee) => {
          const id = getKey(fee);
          const current = groups.get(id) ?? {
            id,
            name: getName(fee),
            trips: 0,
            charged: 0,
            paid: 0,
            due: 0,
          };
          current.trips += 1;
          current.charged += Number(fee.amount);
          current.paid += Number(fee.paid);
          current.due += Number(fee.balance);
          groups.set(id, current);
          return groups;
        }, new Map<string, RelatedFeeTotal>())
        .values(),
    ).sort((first, second) => second.due - first.due);
  const byDriver = groupFees(
    (fee) => `driver-${fee.driverId ?? 'pending'}`,
    (fee) => fee.driverName || 'Awaiting driver approval',
  );
  const byParent = groupFees(
    (fee) => `parent-${fee.parentId}`,
    (fee) => fee.parentName,
  );
  const receivableAccounts = Array.from(
    data.fees
      .filter(
        (fee) =>
          Boolean(fee.driverId) &&
          fee.balance > 0 &&
          ['due', 'part_paid'].includes(fee.status),
      )
      .reduce((accounts, fee) => {
        const key = `${fee.parentId}:${fee.driverId}`;
        const current = accounts.get(key) ?? {
          key,
          parentId: fee.parentId,
          driverId: Number(fee.driverId),
          parentName: fee.parentName,
          driverName: fee.driverName || 'Assigned driver',
          due: 0,
        };
        current.due += Number(fee.balance);
        accounts.set(key, current);
        return accounts;
      }, new Map<string, ReceivableAccount>())
      .values(),
  ).sort((first, second) => first.parentName.localeCompare(second.parentName));
  const selectedReceiptAccount =
    receivableAccounts.find((account) => account.key === receiptAccountKey) ??
    receivableAccounts[0];
  const paymentReceipts = Array.from(
    data.payments
      .reduce((receipts, payment) => {
        const key = `${payment.receivedAt}:${payment.parentName}:${payment.driverName}`;
        const current = receipts.get(key) ?? {
          key,
          receivedAt: payment.receivedAt,
          parentName: payment.parentName,
          driverName: payment.driverName,
          amount: 0,
          allocations: 0,
        };
        current.amount += Number(payment.amount);
        current.allocations += 1;
        receipts.set(key, current);
        return receipts;
      }, new Map<string, { key: string; receivedAt: number; parentName: string; driverName: string; amount: number; allocations: number }>())
      .values(),
  ).sort((first, second) => second.receivedAt - first.receivedAt);

  const RelatedBalances = ({
    title,
    records,
    dueOnly = false,
  }: {
    title: string;
    records: RelatedFeeTotal[];
    dueOnly?: boolean;
  }) => (
    <Card>
      <CardHeading
        title={title}
        subtitle="Combined totals from every approved one-way trip."
        badge={`${records.length} ${records.length === 1 ? 'account' : 'accounts'}`}
      />
      <div className="mt-3 space-y-2">
        {records.length ? (
          records.map((record) => (
            <div
              key={record.id}
              className={`grid gap-2 rounded-2xl border border-[#e8dfc9] bg-white/65 p-3 sm:items-center sm:gap-5 ${dueOnly ? 'sm:grid-cols-[minmax(0,1fr)_auto]' : 'sm:grid-cols-[minmax(0,1fr)_repeat(3,auto)]'}`}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-black">{record.name}</p>
                <p className="text-xs text-muted-foreground">
                  {record.trips} {record.trips === 1 ? 'trip' : 'trips'}
                </p>
              </div>
              {!dueOnly && (
                <>
                  <p className="text-xs">
                    <span className="text-muted-foreground">Charged </span>
                    <strong>{euro.format(record.charged)}</strong>
                  </p>
                  <p className="text-xs">
                    <span className="text-muted-foreground">Paid </span>
                    <strong className="text-[#2f6d3a]">
                      {euro.format(record.paid)}
                    </strong>
                  </p>
                </>
              )}
              <p className="text-xs">
                <span className="text-muted-foreground">Due </span>
                <strong className="text-[#FF6B2C]">
                  {euro.format(record.due)}
                </strong>
              </p>
            </div>
          ))
        ) : (
          <p className="py-5 text-center text-sm text-muted-foreground">
            Approved trip totals will appear here.
          </p>
        )}
      </div>
    </Card>
  );

  const recordReceipt = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedReceiptAccount) return;
    const amount = Number(receiptAmount);
    const response = await fetch('/api/fees', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        parentId: selectedReceiptAccount.parentId,
        driverId: selectedReceiptAccount.driverId,
        amount,
      }),
    });
    if (!response.ok)
      return notify(
        ((await response.json()) as { error?: string }).error ??
          'Could not record payment.',
      );
    setReceiptAmount('');
    await onSaved();
    notify(`${euro.format(amount)} recorded as received.`);
  };

  return (
    <>
      <PageTitle
        eyebrow={`${mode === 'parent' ? 'Parent' : mode === 'driver' ? 'Driver' : 'Admin'} role`}
        title="Fees & payments"
        subtitle={
          mode === 'parent'
            ? 'See every approved trip fee, payment and remaining balance.'
            : 'Track exactly what each parent owes and record money when it is received.'
        }
      />
      {mode !== 'parent' && (
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          <Stat
            label="Approved fees"
            value={euro.format(total)}
            icon={CircleEuro}
            tone="yellow"
          />
          <Stat
            label="Received"
            value={euro.format(paid)}
            icon={CheckCircle2}
            tone="green"
          />
          <Stat
            label="Pending"
            value={euro.format(pending)}
            icon={WalletCards}
            tone="orange"
          />
        </div>
      )}
      <div
        className={`mb-5 grid gap-4 ${mode === 'admin' ? 'xl:grid-cols-2' : ''}`}
      >
        {(mode === 'parent' || mode === 'admin') && (
          <RelatedBalances
            title="Totals by driver"
            records={byDriver}
            dueOnly
          />
        )}
        {(mode === 'driver' || mode === 'admin') && (
          <RelatedBalances title="Totals by parent" records={byParent} />
        )}
      </div>
      {mode !== 'parent' && (
        <Card className="mb-5">
          <CardHeading
            title="Receive fees"
            subtitle="Record one payment and Zoomigo will apply it to the oldest outstanding trips first."
          />
          <form
            onSubmit={recordReceipt}
            className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(150px,.45fr)_auto] sm:items-end"
          >
            <Field label={mode === 'admin' ? 'Parent and driver' : 'Parent'}>
              <select
                value={selectedReceiptAccount?.key ?? ''}
                disabled={!receivableAccounts.length}
                onChange={(event) => setReceiptAccountKey(event.target.value)}
                className="form-control"
              >
                {!receivableAccounts.length && (
                  <option value="">No outstanding balances</option>
                )}
                {receivableAccounts.map((account) => (
                  <option key={account.key} value={account.key}>
                    {account.parentName}
                    {mode === 'admin' ? ` → ${account.driverName}` : ''} ·{' '}
                    {euro.format(account.due)} due
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Money received">
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-black">
                  €
                </span>
                <input
                  required
                  type="number"
                  min="0.01"
                  max={selectedReceiptAccount?.due}
                  step="0.01"
                  value={receiptAmount}
                  onChange={(event) => setReceiptAmount(event.target.value)}
                  className="form-control pl-7"
                />
              </div>
            </Field>
            <button
              type="submit"
              disabled={!selectedReceiptAccount || !Number(receiptAmount)}
              className="action-btn bg-[#2f6d3a] text-white disabled:cursor-not-allowed disabled:opacity-45"
            >
              <CheckCircle2 className="size-4" /> Receive fees
            </button>
          </form>
        </Card>
      )}
      <Card>
        <CardHeading
          title={mode === 'parent' ? 'My trip fees' : 'Parent balances'}
          subtitle="One fee is created for each driver-approved trip direction."
          badge={`${data.fees.length} records`}
        />
        <div className="mt-4 space-y-3">
          {data.fees.length ? (
            data.fees.map((fee) => (
              <div
                key={fee.id}
                className="rounded-2xl border border-[#e8dfc9] bg-white/70 p-3"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong>{fee.childName}</strong>
                      <DirectionBadge direction={fee.direction} />
                      <span className="rounded-full bg-muted px-2 py-1 text-xs font-bold capitalize">
                        {fee.status.replaceAll('_', ' ')}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {fee.serviceDate} · {fee.pickupTime} · {fee.schoolName}
                    </p>
                    <p className="mt-1 text-xs font-bold">
                      {mode !== 'parent' ? `Parent: ${fee.parentName} · ` : ''}
                      Driver: {fee.driverName || 'Awaiting approval'}
                    </p>
                  </div>
                  <div
                    className={`grid gap-3 text-right text-xs ${mode === 'parent' ? 'grid-cols-1' : 'grid-cols-3'}`}
                  >
                    <div>
                      <span className="text-muted-foreground">Fee</span>
                      <p className="font-black">{euro.format(fee.amount)}</p>
                    </div>
                    {mode !== 'parent' && (
                      <>
                        <div>
                          <span className="text-muted-foreground">Paid</span>
                          <p className="font-black text-[#2f6d3a]">
                            {euro.format(fee.paid)}
                          </p>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Due</span>
                          <p className="font-black text-[#FF6B2C]">
                            {euro.format(fee.balance)}
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Approved trip fees will appear here.
            </p>
          )}
        </div>
      </Card>
      <Card className="mt-5">
        <CardHeading
          title="Payment history"
          subtitle="A timestamped record shared with the parent and receiving driver."
        />
        <div className="mt-4 divide-y divide-border">
          {paymentReceipts.length ? (
            paymentReceipts.map((payment) => (
              <div
                key={payment.key}
                className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-black">
                    {mode === 'parent'
                      ? `Received by ${payment.driverName}`
                      : payment.parentName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Intl.DateTimeFormat('en-IE', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }).format(new Date(payment.receivedAt))}{' '}
                    · received by {payment.driverName} · applied to{' '}
                    {payment.allocations}{' '}
                    {payment.allocations === 1 ? 'trip' : 'trips'}
                  </p>
                </div>
                <strong className="text-[#2f6d3a]">
                  {euro.format(payment.amount)}
                </strong>
              </div>
            ))
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No payments recorded yet.
            </p>
          )}
        </div>
      </Card>
    </>
  );
}

function ParentDashboard({
  trips,
  price,
  parentName,
  catalog,
  onBook,
}: {
  trips: Trip[];
  price: number;
  parentName: string;
  catalog: Catalog;
  onBook: (trip: Trip, existingId?: number) => void;
}) {
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(
    () => new Date(),
  );
  const [selectedChildId, setSelectedChildId] = useState<number | undefined>(
    catalog.children[0]?.id,
  );
  const [direction, setDirection] = useState<Direction>('both');
  const [pickupTime, setPickupTime] = useState('07:45');
  const [returnTime, setReturnTime] = useState('14:35');
  const [schoolDriverId, setSchoolDriverId] = useState<number | undefined>();
  const [homeDriverId, setHomeDriverId] = useState<number | undefined>();
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const effectiveChildId = selectedChildId ?? catalog.children[0]?.id;
  const selectedChild = catalog.children.find(
    (child) => child.id === effectiveChildId,
  );
  const bookingPrice = Number(
    catalog.schools.find((school) => school.id === selectedChild?.schoolId)
      ?.price ?? price,
  );
  const total = bookingPrice * (direction === 'both' ? 2 : 1);
  const myTrips = trips.filter((trip) =>
    catalog.children.some((child) => trip.childIds.includes(child.id)),
  );
  const bookingDates = myTrips.reduce(
    (dates, trip) => {
      if (!trip.serviceDate) return dates;
      const [year, month, day] = trip.serviceDate.split('-').map(Number);
      if (!year || !month || !day) return dates;
      const date = new Date(year, month - 1, day);
      if (trip.status === 'accepted' || trip.status === 'completed') {
        dates.confirmed.push(date);
      } else if (trip.status === 'declined') {
        dates.unavailable.push(date);
      } else {
        dates.awaiting.push(date);
      }
      return dates;
    },
    {
      confirmed: [] as Date[],
      awaiting: [] as Date[],
      unavailable: [] as Date[],
    },
  );
  const serviceDate = selectedDate
    ? `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`
    : '';
  const existingTrip = myTrips.find(
    (trip) =>
      trip.serviceDate === serviceDate &&
      Boolean(effectiveChildId && trip.childIds.includes(effectiveChildId)),
  );
  const schoolLocked = Boolean(
    existingTrip &&
    ['accepted', 'completed'].includes(existingTrip.schoolStatus ?? ''),
  );
  const homeLocked = Boolean(
    existingTrip &&
    ['accepted', 'completed'].includes(existingTrip.homeStatus ?? ''),
  );
  const hasLockedLeg = schoolLocked || homeLocked;
  const hasEditableLeg = Boolean(
    existingTrip &&
    ((existingTrip.direction !== 'home' && !schoolLocked) ||
      (existingTrip.direction !== 'school' && !homeLocked)),
  );
  const selectedDateLabel = selectedDate
    ? new Intl.DateTimeFormat('en-IE', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }).format(selectedDate)
    : 'Selected day';
  const tomorrowTrip = myTrips.find((trip) => {
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    const tomorrowKey = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    return (
      trip.serviceDate === tomorrowKey &&
      now.getHours() >= 16 &&
      trip.status !== 'completed'
    );
  });

  useEffect(() => {
    if (!selectedChild) return;
    const [hours, minutes] = selectedChild.schoolOpensAt.split(':').map(Number);
    const beforeSchool = (hours * 60 + minutes - 30 + 1440) % 1440;
    setPickupTime(
      `${String(Math.floor(beforeSchool / 60)).padStart(2, '0')}:${String(beforeSchool % 60).padStart(2, '0')}`,
    );
    setReturnTime(selectedChild.schoolClosesAt);
    setDirty(false);
  }, [
    selectedChild?.id,
    selectedChild?.schoolOpensAt,
    selectedChild?.schoolClosesAt,
  ]);

  useEffect(() => {
    if (!existingTrip) {
      setEditing(true);
      setDirty(false);
      return;
    }
    setDirection(existingTrip.direction);
    setPickupTime(existingTrip.time);
    setReturnTime(existingTrip.returnTime ?? '14:35');
    setSchoolDriverId(existingTrip.schoolDriverId);
    setHomeDriverId(existingTrip.homeDriverId);
    setEditing(false);
    setDirty(false);
  }, [
    existingTrip?.id,
    existingTrip?.direction,
    existingTrip?.time,
    existingTrip?.returnTime,
    existingTrip?.schoolDriverId,
    existingTrip?.homeDriverId,
    serviceDate,
  ]);

  const book = () =>
    onBook(
      {
        id: 0,
        date: selectedDate
          ? new Intl.DateTimeFormat('en-IE', { weekday: 'long' }).format(
              selectedDate,
            )
          : '',
        shortDate: selectedDate
          ? new Intl.DateTimeFormat('en-IE', {
              day: 'numeric',
              month: 'short',
            }).format(selectedDate)
          : '',
        time: pickupTime,
        returnTime:
          direction === 'both' || direction === 'home' ? returnTime : undefined,
        school: selectedChild?.schoolName ?? '',
        parent: parentName,
        children: selectedChild ? [selectedChild.fullName] : [],
        childIds: selectedChild ? [selectedChild.id] : [],
        address: selectedChild?.homeAddress ?? '',
        eircode: selectedChild?.homeEircode ?? '',
        direction,
        status: 'awaiting',
        driver: 'Awaiting confirmation',
        total,
        paid: 0,
        serviceDate,
        schoolDriverId,
        homeDriverId,
      },
      existingTrip?.id,
    );

  return (
    <>
      <PageTitle
        eyebrow="Parent dashboard"
        title={`Good afternoon, ${parentName.split(' ')[0] || 'there'}`}
        subtitle="Plan the school week in a few easy taps."
      />
      {tomorrowTrip && (
        <TomorrowCard accountRole="parent" trip={tomorrowTrip} />
      )}
      <div className="grid items-start gap-3 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)]">
        <Card className="booking-card">
          <CardHeading
            title="Choose a day"
            subtitle="Tap a date to book a school run."
            badge={
              selectedDate
                ? new Intl.DateTimeFormat('en-IE', {
                    month: 'long',
                  }).format(selectedDate)
                : undefined
            }
          />
          <Calendar
            mode="single"
            selected={selectedDate}
            modifiers={{
              bookingConfirmed: bookingDates.confirmed,
              bookingAwaiting: bookingDates.awaiting,
              bookingUnavailable: bookingDates.unavailable,
            }}
            modifiersClassNames={{
              bookingConfirmed: 'booking-dot booking-dot-confirmed',
              bookingAwaiting: 'booking-dot booking-dot-awaiting',
              bookingUnavailable: 'booking-dot booking-dot-unavailable',
            }}
            onSelect={(date) => {
              setSelectedDate(date);
              setEditing(false);
            }}
            className="zoomigo-calendar mx-auto w-fit max-w-full p-0 [--cell-size:36px] sm:[--cell-size:38px]"
            classNames={{
              root: 'mx-auto w-fit max-w-full',
              month: 'flex w-fit flex-col gap-2',
              month_grid: 'w-fit',
              weekdays: 'grid grid-cols-7',
              week: 'mt-1 grid grid-cols-7',
              today: 'calendar-today',
              selected: 'calendar-selected',
            }}
          />
          <div className="mt-3 flex flex-wrap gap-3 border-t border-border pt-2.5 text-xs font-bold text-muted-foreground">
            <Legend color="#19C3C8" label="Confirmed" />
            <Legend color="#FF6B2C" label="Awaiting driver" />
            <Legend color="#6C4BD3" label="Unavailable" />
          </div>
        </Card>
        <Card className="booking-card booking-form">
          {existingTrip && !editing ? (
            <div>
              <p className="text-sm font-bold uppercase tracking-[.12em] text-primary">
                Booking for this date
              </p>
              <div className="mt-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-bold">
                    {existingTrip.shortDate} · {existingTrip.time}
                  </h2>
                  <p className="mt-1 text-muted-foreground">
                    {existingTrip.children.join(' & ')} · {existingTrip.school}
                  </p>
                </div>
                <Status status={existingTrip.status} />
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {existingTrip.direction !== 'home' && (
                  <TripLegSummary trip={existingTrip} leg="school" />
                )}
                {existingTrip.direction !== 'school' && (
                  <TripLegSummary trip={existingTrip} leg="home" />
                )}
              </div>
              <div className="mt-5 rounded-xl bg-white/70 p-4">
                <p>
                  <strong>Pickup:</strong> {existingTrip.address},{' '}
                  {existingTrip.eircode}
                </p>
                <p className="mt-2">
                  <strong>Total:</strong> {euro.format(existingTrip.total)}
                </p>
              </div>
              {hasEditableLeg ? (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="action-btn mt-5 border bg-white"
                >
                  <Settings className="size-4" /> Edit unapproved trip
                </button>
              ) : (
                <p className="mt-5 rounded-xl bg-[#e3f3d7] p-3 text-sm font-bold text-[#2f6d3a]">
                  Accepted trips are confirmed and can no longer be edited.
                </p>
              )}
            </div>
          ) : (
            <>
              <p className="text-sm font-bold uppercase tracking-[.12em] text-primary">
                {existingTrip ? 'Edit booking' : 'New booking'}
              </p>
              <h2 className="mt-1 font-heading text-2xl font-bold">
                {selectedDateLabel}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Select the child first. Their saved route details load
                automatically.
              </p>
              <div className="mt-3">
                <Field label="Child">
                  <select
                    value={effectiveChildId ?? ''}
                    disabled={hasLockedLeg}
                    onChange={(event) => {
                      setSelectedChildId(
                        Number(event.target.value) || undefined,
                      );
                      setEditing(true);
                      setDirty(true);
                    }}
                    className="form-control"
                  >
                    <option value="">Select a child</option>
                    {catalog.children.map((child) => (
                      <option key={child.id} value={child.id}>
                        {child.fullName} · {child.schoolName}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <fieldset className="mt-3" disabled={!selectedChild}>
                <legend className="mb-2 text-sm font-bold">
                  Trip direction
                </legend>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(directionStyle) as Direction[]).map((value) => (
                    <button
                      key={value}
                      type="button"
                      disabled={hasLockedLeg}
                      onClick={() => {
                        setDirection(value);
                        setDirty(true);
                      }}
                      aria-pressed={direction === value}
                      className={`min-h-12 rounded-xl border-2 px-2 py-1.5 text-xs font-bold transition ${direction === value ? directionStyle[value].className + ' shadow-sm' : 'border-border bg-white text-muted-foreground hover:bg-muted'}`}
                    >
                      {directionStyle[value].short}
                    </button>
                  ))}
                </div>
              </fieldset>
              {selectedChild && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/70 bg-white/60 p-3">
                    <p className="text-xs font-black uppercase tracking-wide text-[#FF6B2C]">
                      Home
                    </p>
                    <p className="mt-1 text-sm font-bold">
                      {selectedChild.homeAddress}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {selectedChild.homeEircode}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/70 bg-white/60 p-3">
                    <p className="text-xs font-black uppercase tracking-wide text-[#19C3C8]">
                      School
                    </p>
                    <p className="mt-1 text-sm font-bold">
                      {selectedChild.schoolName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {selectedChild.schoolAddress} ·{' '}
                      {selectedChild.schoolEircode}
                    </p>
                  </div>
                </div>
              )}
              <div className="mt-3 flex items-center justify-between rounded-xl bg-[#fff7d8] p-2.5">
                <div>
                  <p className="text-sm font-bold text-[#6d5815]">
                    Estimated total
                  </p>
                  <p className="text-xs text-[#7a735f]">
                    1 child × {direction === 'both' ? 2 : 1}{' '}
                    {direction === 'both' ? 'trips' : 'trip'} ×{' '}
                    {euro.format(bookingPrice)}
                  </p>
                </div>
                <strong className="text-2xl font-bold tabular-nums">
                  {euro.format(total)}
                </strong>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {direction !== 'home' && (
                  <section
                    className={`rounded-2xl border-2 border-[#f4cf42] bg-[#fff0b7]/70 p-3 ${direction !== 'both' ? 'sm:col-span-2' : ''}`}
                  >
                    <p className="mb-2 text-sm font-black text-[#765800]">
                      Home → School
                    </p>
                    {schoolLocked ? (
                      <TripLegSummary trip={existingTrip!} leg="school" />
                    ) : (
                      <div
                        className={`grid gap-2 ${direction !== 'both' ? 'sm:grid-cols-2' : ''}`}
                      >
                        <Field label="Pickup time">
                          <input
                            type="time"
                            value={pickupTime}
                            onChange={(e) => {
                              setPickupTime(e.target.value);
                              setDirty(true);
                            }}
                            className="form-control"
                          />
                        </Field>
                        <Field label="Driver">
                          <select
                            className="form-control"
                            value={schoolDriverId ?? ''}
                            onChange={(e) => {
                              setSchoolDriverId(
                                Number(e.target.value) || undefined,
                              );
                              setDirty(true);
                            }}
                          >
                            <option value="">Choose a driver</option>
                            {catalog.drivers.map((driver) => (
                              <option key={driver.id} value={driver.id}>
                                {driverLabel(driver)}
                              </option>
                            ))}
                          </select>
                        </Field>
                      </div>
                    )}
                  </section>
                )}
                {direction !== 'school' && (
                  <section
                    className={`rounded-2xl border-2 border-[#9ccfe1] bg-[#dff0f8]/70 p-3 ${direction !== 'both' ? 'sm:col-span-2' : ''}`}
                  >
                    <p className="mb-2 text-sm font-black text-[#246176]">
                      School → Home
                    </p>
                    {homeLocked ? (
                      <TripLegSummary trip={existingTrip!} leg="home" />
                    ) : (
                      <div
                        className={`grid gap-2 ${direction !== 'both' ? 'sm:grid-cols-2' : ''}`}
                      >
                        <Field label="Pickup time">
                          <input
                            type="time"
                            value={returnTime}
                            onChange={(e) => {
                              setReturnTime(e.target.value);
                              setDirty(true);
                            }}
                            className="form-control"
                          />
                        </Field>
                        <Field label="Driver">
                          <select
                            className="form-control"
                            value={homeDriverId ?? ''}
                            onChange={(e) => {
                              setHomeDriverId(
                                Number(e.target.value) || undefined,
                              );
                              setDirty(true);
                            }}
                          >
                            <option value="">Choose a driver</option>
                            {catalog.drivers.map((driver) => (
                              <option key={driver.id} value={driver.id}>
                                {driverLabel(driver)}
                              </option>
                            ))}
                          </select>
                        </Field>
                      </div>
                    )}
                  </section>
                )}
              </div>
              {(!existingTrip || dirty) && (
                <PrimaryButton
                  onClick={book}
                  disabled={
                    !selectedChild ||
                    (direction !== 'home' && !schoolDriverId) ||
                    (direction !== 'school' && !homeDriverId)
                  }
                >
                  {existingTrip ? 'Update booking' : 'Request this school run'}{' '}
                  <ChevronRight className="size-4" />
                </PrimaryButton>
              )}
              {existingTrip && !dirty && (
                <p className="mt-5 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
                  Change a field to enable the update button.
                </p>
              )}
              {!catalog.children.length && (
                <p className="mt-4 rounded-xl bg-[#fde4df] p-3 text-sm font-bold text-[#96372d]">
                  Add a child in Kids details before creating a booking.
                </p>
              )}
            </>
          )}
        </Card>
      </div>
      <Card className="mt-5">
        <CardHeading
          title="My upcoming trips"
          subtitle="Driver and payment details update here automatically."
        />
        <div className="grid gap-3 md:grid-cols-2">
          {myTrips.map((trip) => (
            <TripMini key={trip.id} trip={trip} />
          ))}
        </div>
      </Card>
    </>
  );
}

function DriverDashboard({
  trips,
  driverId,
  driverName,
  drivers,
  fees,
  updateTrip,
}: {
  trips: Trip[];
  driverId?: number;
  driverName: string;
  drivers: Catalog['drivers'];
  fees: FeeData;
  updateTrip: TripUpdater;
}) {
  const [transferTargets, setTransferTargets] = useState<
    Record<string, number | undefined>
  >({});
  const driverTrips = trips.filter((trip) => trip.schoolMine || trip.homeMine);
  const active = driverTrips.filter((trip) => trip.status !== 'completed');
  const due = fees.fees
    .filter((fee) => ['due', 'part_paid'].includes(fee.status))
    .reduce((sum, fee) => sum + Number(fee.balance), 0);
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Dublin',
  }).format(new Date());
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Dublin',
  }).format(tomorrow);
  const tomorrowTrip = active.find((trip) => trip.serviceDate === tomorrowKey);
  const todayRoute = driverTrips
    .filter((trip) => trip.serviceDate === today)
    .flatMap((trip) => {
      const legs = [];
      if (trip.schoolMine && trip.schoolStatus !== 'declined')
        legs.push({
          key: `${trip.id}-school`,
          direction: 'school' as const,
          time: trip.time,
          from: trip.address,
          to: trip.school,
          children: trip.children,
          school: trip.school,
          status: trip.schoolStatus,
        });
      if (trip.homeMine && trip.homeStatus !== 'declined')
        legs.push({
          key: `${trip.id}-home`,
          direction: 'home' as const,
          time: trip.returnTime || trip.time,
          from: trip.school,
          to: trip.address,
          children: trip.children,
          school: trip.school,
          status: trip.homeStatus,
        });
      return legs;
    })
    .sort((first, second) => first.time.localeCompare(second.time));
  const todayLegs = todayRoute.length;
  const completedLegs = driverTrips.reduce(
    (count, trip) =>
      count +
      Number(trip.schoolMine && trip.schoolStatus === 'completed') +
      Number(trip.homeMine && trip.homeStatus === 'completed'),
    0,
  );
  return (
    <>
      <PageTitle
        eyebrow="Driver dashboard"
        title={`Ready for the road, ${driverName.split(' ')[0] || 'driver'}?`}
        subtitle="Your route, requests and collections in one place."
        side={
          <span className="flex items-center gap-2 rounded-xl bg-[#e3f3d7] px-3 py-2 text-xs font-extrabold text-[#2f6d3a]">
            <i className="size-2 rounded-full bg-[#4f9b49]" /> Available today
          </span>
        }
      />
      {tomorrowTrip && (
        <TomorrowCard accountRole="driver" trip={tomorrowTrip} />
      )}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Today’s legs"
          value={String(todayLegs)}
          icon={Route}
          tone="yellow"
        />
        <Stat
          label="Pending requests"
          value={String(active.filter((t) => t.status === 'awaiting').length)}
          icon={Bell}
          tone="orange"
        />
        <Stat
          label="Completed trips"
          value={String(completedLegs)}
          icon={CheckCircle2}
          tone="green"
        />
        <Stat
          label="Balance to collect"
          value={euro.format(due)}
          icon={WalletCards}
          tone="blue"
        />
      </div>
      <Card>
        <CardHeading
          title="Trip requests & upcoming route"
          subtitle="New requests appear in your Zoomigo inbox."
          badge={`${active.length} active`}
        />
        <div className="space-y-3">
          {active.map((trip) => (
            <div
              key={trip.id}
              className="rounded-2xl border border-[#eee4cd] bg-[#fffcf5] p-4"
            >
              <div className="flex flex-col gap-3 border-b border-[#eee4cd] pb-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-base">
                      {trip.children.join(' & ')}
                    </strong>
                    <Status status={trip.status} />
                    <DirectionBadge direction={trip.direction} />
                  </div>
                  <p className="mt-1 text-xs font-bold text-[#56644e]">
                    Parent: {trip.parent} · {trip.children.length}{' '}
                    {trip.children.length === 1 ? 'child' : 'children'} ·{' '}
                    {euro.format(trip.total)}
                  </p>
                </div>
                <p className="flex shrink-0 items-center gap-1.5 text-xs font-extrabold text-[#526078]">
                  <CalendarDays className="size-4 text-[#6C4BD3]" />
                  {formatTripDate(trip.serviceDate)}
                </p>
              </div>
              <div className="mt-3 grid gap-3 xl:grid-cols-2">
                {(['school', 'home'] as const)
                  .filter((leg) =>
                    leg === 'school' ? trip.schoolMine : trip.homeMine,
                  )
                  .map((leg) => {
                    const legStatus =
                      leg === 'school' ? trip.schoolStatus : trip.homeStatus;
                    const transferKey = `${trip.id}-${leg}`;
                    const replacementDrivers = drivers.filter(
                      (driver) => driver.id !== driverId,
                    );
                    const selectedReplacement = replacementDrivers.find(
                      (driver) => driver.id === transferTargets[transferKey],
                    );
                    const pickupTime =
                      leg === 'school'
                        ? trip.time
                        : trip.returnTime || trip.time;
                    const routeFrom =
                      leg === 'school'
                        ? `${trip.address}, ${trip.eircode}`
                        : `${trip.school}${trip.schoolAddress ? `, ${trip.schoolAddress}` : ''}`;
                    const routeTo =
                      leg === 'school'
                        ? `${trip.school}${trip.schoolAddress ? `, ${trip.schoolAddress}` : ''}`
                        : `${trip.address}, ${trip.eircode}`;
                    return (
                      <section
                        key={leg}
                        className="rounded-xl border border-[#e7eaf0] bg-white/85 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-heading text-sm font-bold text-[#202A44]">
                            {directionStyle[leg].label}
                          </span>
                          <span className="rounded-full bg-[#f3f5f7] px-2.5 py-1 text-[11px] font-extrabold capitalize text-[#526078]">
                            {(legStatus || 'awaiting').replaceAll('_', ' ')}
                          </span>
                        </div>
                        <div className="mt-2 grid gap-2 text-xs text-[#526078] sm:grid-cols-2">
                          <p className="flex items-center gap-1.5 font-bold">
                            <CalendarDays className="size-3.5 shrink-0 text-[#6C4BD3]" />
                            {formatTripDate(trip.serviceDate)}
                          </p>
                          <p className="flex items-center gap-1.5 font-bold">
                            <Clock3 className="size-3.5 shrink-0 text-[#FF6B2C]" />
                            Pickup at {pickupTime}
                          </p>
                          <p className="text-wrap-safe flex items-start gap-1.5 sm:col-span-2">
                            <MapPin className="mt-0.5 size-3.5 shrink-0 text-[#19C3C8]" />
                            <span>
                              {routeFrom} → {routeTo}
                            </span>
                          </p>
                        </div>
                        <div className="mt-3 grid gap-2 border-t border-[#e7eaf0] pt-3">
                          {legStatus === 'awaiting' && (
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void updateTrip(
                                    trip.id,
                                    { status: 'accepted' },
                                    `${directionStyle[leg].short} trip accepted.`,
                                    leg,
                                  )
                                }
                                className="action-btn min-h-11 justify-center bg-[#2f6d3a] text-white"
                              >
                                <Check className="size-4" /> Accept
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void updateTrip(
                                    trip.id,
                                    { status: 'declined' },
                                    `${directionStyle[leg].short} trip declined.`,
                                    leg,
                                  )
                                }
                                className="action-btn min-h-11 justify-center border border-[#e6a79e] bg-white text-[#a94335]"
                              >
                                <X className="size-4" /> Decline
                              </button>
                            </div>
                          )}
                          {legStatus !== 'completed' && (
                            <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                              <select
                                aria-label={`New driver for ${directionStyle[leg].short}`}
                                value={transferTargets[transferKey] ?? ''}
                                disabled={!replacementDrivers.length}
                                onChange={(event) =>
                                  setTransferTargets((current) => ({
                                    ...current,
                                    [transferKey]:
                                      Number(event.target.value) || undefined,
                                  }))
                                }
                                className="form-control min-w-0 w-full"
                              >
                                <option value="">
                                  {replacementDrivers.length
                                    ? 'Choose new driver'
                                    : 'No other driver available'}
                                </option>
                                {replacementDrivers.map((driver) => (
                                  <option key={driver.id} value={driver.id}>
                                    {driverLabel(driver)}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={!selectedReplacement}
                                onClick={() => {
                                  if (!selectedReplacement) return;
                                  void updateTrip(
                                    trip.id,
                                    {
                                      status: 'transferred',
                                      driver: selectedReplacement.fullName,
                                    },
                                    `Trip transferred to ${selectedReplacement.fullName}.`,
                                    leg,
                                    selectedReplacement.id,
                                    'transfer',
                                  );
                                }}
                                className="action-btn min-h-11 justify-center border border-[#ded5bd] bg-white disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                <ArrowRightLeft className="size-4" /> Transfer
                              </button>
                            </div>
                          )}
                        </div>
                      </section>
                    );
                  })}
              </div>
            </div>
          ))}
          {!active.length && (
            <p className="rounded-xl border border-dashed border-[#d7dce5] bg-white/60 px-4 py-8 text-center text-sm text-muted-foreground">
              No active trip requests are assigned to you.
            </p>
          )}
        </div>
      </Card>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeading
            title="Today’s route"
            subtitle="Optimised pickup order"
          />
          <div className="route-line mt-5 space-y-5">
            {todayRoute.map((route, i) => (
              <div key={route.key} className="relative flex gap-3">
                <span className="relative z-10 grid size-8 shrink-0 place-items-center rounded-full bg-[#fff0b0] text-xs font-black ring-4 ring-white">
                  {i + 1}
                </span>
                <div>
                  <p className="text-sm font-black">
                    {route.time} · {route.children.join(' & ')}
                  </p>
                  <p className="text-wrap-safe text-xs text-muted-foreground">
                    {route.from} → {route.to}
                  </p>
                  <p className="mt-1 text-xs font-bold capitalize text-[#6C4BD3]">
                    {directionStyle[route.direction].short} ·{' '}
                    {(route.status || 'awaiting').replaceAll('_', ' ')}
                  </p>
                </div>
              </div>
            ))}
            {!todayRoute.length && (
              <p className="py-5 text-center text-sm text-muted-foreground">
                No trips are assigned for today.
              </p>
            )}
          </div>
        </Card>
        <Card>
          <CardHeading
            title="Today’s children"
            subtitle="Children assigned to your school runs today"
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(['school', 'home'] as const).map((leg) => {
              const children = todayRoute.filter(
                (route) => route.direction === leg,
              );
              return (
                <section
                  key={leg}
                  className={`rounded-2xl p-3 ${leg === 'school' ? 'bg-[#fff0b7]/75' : 'bg-[#dff0f8]/75'}`}
                >
                  <p className="text-sm font-black">
                    {directionStyle[leg].short}
                  </p>
                  <div className="mt-2 space-y-2">
                    {children.map((route) => (
                      <div
                        key={route.key}
                        className="rounded-xl bg-white/75 p-2.5"
                      >
                        <p className="text-sm font-bold">
                          {route.children.join(' & ')}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {route.time} · {route.school}
                        </p>
                      </div>
                    ))}
                    {!children.length && (
                      <p className="py-3 text-center text-xs text-muted-foreground">
                        No children assigned.
                      </p>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </Card>
      </div>
    </>
  );
}

function AdminSchoolsPage({ catalog }: { catalog: Catalog }) {
  return (
    <>
      <PageTitle
        eyebrow="Admin role"
        title="School details"
        subtitle="Review every active school, its address, operating hours and current one-way fare."
      />
      <Card>
        <CardHeading
          title="Schools"
          subtitle={`${catalog.schools.length} active ${catalog.schools.length === 1 ? 'location' : 'locations'}`}
        />
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {catalog.schools.map((school) => (
            <article
              key={school.id}
              className="rounded-2xl border border-[#eadfbd] bg-white/75 p-4"
            >
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#e4f1d5] text-[#2f6d3a]">
                  <School className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-wrap-safe font-heading text-lg font-black">
                    {school.name}
                  </h2>
                  <p className="text-wrap-safe mt-1 text-sm text-muted-foreground">
                    {school.address || 'Address not added'}
                    {school.eircode ? ` · ${school.eircode}` : ''}
                  </p>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[#fffaf0]/80 p-3 text-sm">
                <div>
                  <dt className="text-xs font-bold text-muted-foreground">
                    Hours
                  </dt>
                  <dd className="mt-1 font-black">
                    {school.opensAt && school.closesAt
                      ? `${school.opensAt}–${school.closesAt}`
                      : 'Not set'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-bold text-muted-foreground">
                    One-way fare
                  </dt>
                  <dd className="mt-1 font-black">
                    {euro.format(Number(school.price ?? 0))}
                  </dd>
                </div>
              </dl>
            </article>
          ))}
          {!catalog.schools.length && (
            <p className="rounded-2xl bg-muted p-5 text-sm text-muted-foreground">
              No schools have been added yet.
            </p>
          )}
        </div>
      </Card>
    </>
  );
}

function AdminPricingPage({
  catalog,
  price,
  setPrice,
  notify,
}: {
  catalog: Catalog;
  price: number;
  setPrice: (price: number) => void;
  notify: (message: string) => void;
}) {
  const activeSchoolId = catalog.schools[0]?.id || 0;
  const savePrice = async () => {
    if (!activeSchoolId) return notify('Add a school before setting its fare.');
    const response = await fetch('/api/admin/pricing', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ schoolId: activeSchoolId, price }),
    });
    if (response.ok) notify(`Default fare updated to ${euro.format(price)}.`);
    else
      notify(
        ((await response.json()) as { error?: string }).error ??
          'Could not save this price.',
      );
  };
  return (
    <>
      <PageTitle
        eyebrow="Admin role"
        title="Trip fees"
        subtitle="Set the standard amount charged per child for each one-way trip."
      />
      <Card className="max-w-2xl">
        <CardHeading
          title={catalog.schools[0]?.name || 'Default school fare'}
          subtitle="New bookings use this price; historical booking fees remain unchanged."
        />
        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <Field label="Price per child, per direction">
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-black">
                €
              </span>
              <input
                type="number"
                min="1"
                step="0.5"
                value={price}
                onChange={(event) => setPrice(Number(event.target.value))}
                className="form-control pl-7"
              />
            </div>
          </Field>
          <button
            type="button"
            onClick={savePrice}
            className="action-btn bg-[#2f6d3a] text-white"
          >
            Save trip fee
          </button>
        </div>
        <p className="mt-3 rounded-xl bg-[#fff7d8] p-3 text-sm text-[#766a48]">
          Example: two children travelling both ways costs{' '}
          <strong className="text-foreground">{euro.format(price * 4)}</strong>.
        </p>
      </Card>
    </>
  );
}

function AdminAccountsPage({ notify }: { notify: (message: string) => void }) {
  const [accounts, setAccounts] = useState<
    {
      id: number;
      fullName: string;
      email: string;
      role: Role;
      phone?: string | null;
      address?: string | null;
      eircode?: string | null;
      active: number;
    }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const loadAccounts = async () => {
    const response = await fetch('/api/admin/users');
    if (response.ok) setAccounts(await response.json());
    setLoading(false);
  };
  useEffect(() => {
    void fetch('/api/admin/users')
      .then(async (response) => {
        if (response.ok) setAccounts(await response.json());
      })
      .finally(() => setLoading(false));
  }, []);
  const updateAccount = async (
    account: (typeof accounts)[number],
    patch: { role?: Role; active?: boolean },
  ) => {
    const response = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        userId: account.id,
        role: patch.role ?? account.role,
        fullName: account.fullName,
        phone: account.phone,
        address: account.address,
        eircode: account.eircode,
        active: patch.active ?? Boolean(account.active),
      }),
    });
    if (!response.ok) return notify('This account could not be updated.');
    await loadAccounts();
    notify('Account updated.');
  };
  return (
    <>
      <PageTitle
        eyebrow="Admin role"
        title="Driver and parent accounts"
        subtitle="Review contact details, change account type and control access."
      />
      <Card>
        <CardHeading
          title="User accounts"
          subtitle="The main administrator account is protected from this list."
          badge={`${accounts.filter((account) => account.role !== 'admin').length} accounts`}
        />
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {accounts
            .filter((account) => account.role !== 'admin')
            .map((account) => (
              <article
                key={account.id}
                className="rounded-2xl border border-[#eadfbd] bg-[#fffcf5]/90 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-wrap-safe font-heading text-base font-black">
                      {account.fullName}
                    </h2>
                    <p className="text-wrap-safe text-sm text-muted-foreground">
                      {account.email}
                    </p>
                    <p className="text-wrap-safe mt-1 text-xs text-muted-foreground">
                      {account.phone || 'No phone'} ·{' '}
                      {account.address || 'No address'} {account.eircode || ''}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#e4f2cd] px-2.5 py-1 text-xs font-black capitalize text-[#2f6d3a]">
                    {account.active ? account.role : 'inactive'}
                  </span>
                </div>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <select
                    aria-label={`Change role for ${account.fullName}`}
                    value={account.role}
                    onChange={(event) =>
                      void updateAccount(account, {
                        role: event.target.value as Role,
                      })
                    }
                    className="form-control min-h-11 flex-1"
                  >
                    <option value="parent">Parent</option>
                    <option value="driver">Driver</option>
                    <option value="admin">Admin</option>
                  </select>
                  <button
                    type="button"
                    className="action-btn border border-[#e7c4bb] bg-white text-[#a43f30]"
                    onClick={() =>
                      void updateAccount(account, { active: !account.active })
                    }
                  >
                    {account.active ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </article>
            ))}
          {!loading &&
            !accounts.some((account) => account.role !== 'admin') && (
              <p className="rounded-2xl bg-muted p-5 text-sm text-muted-foreground">
                No parent or driver accounts have been approved yet.
              </p>
            )}
          {loading && (
            <p className="p-5 text-sm text-muted-foreground">
              Loading accounts…
            </p>
          )}
        </div>
      </Card>
    </>
  );
}

function AdminDashboard({
  trips,
  catalog,
  updateTrip,
  notify,
  onOpenParent,
}: {
  trips: Trip[];
  catalog: Catalog;
  updateTrip: TripUpdater;
  notify: (message: string) => void;
  onOpenParent: () => void;
}) {
  const [signups, setSignups] = useState<
    { id: number; fullName: string; email: string; role: Role; phone: string }[]
  >([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [tripSearch, setTripSearch] = useState('');
  const [reassigningTrip, setReassigningTrip] = useState<Trip | null>(null);
  const [reassignDirection, setReassignDirection] = useState<'school' | 'home'>(
    'school',
  );
  const [reassignDriverId, setReassignDriverId] = useState('');
  const driverSelectRef = useRef<HTMLSelectElement>(null);
  const filteredTrips = tripSearch
    ? trips.filter((trip) =>
        `${trip.school} ${trip.parent} ${trip.children.join(' ')} ${trip.driver}`
          .toLowerCase()
          .includes(tripSearch.toLowerCase()),
      )
    : trips;
  const loadSignups = async () => {
    const response = await fetch('/api/admin/signups');
    if (response.ok) setSignups(await response.json());
  };
  useEffect(() => {
    void fetch('/api/admin/signups').then(async (response) => {
      if (response.ok) setSignups(await response.json());
    });
  }, []);
  useEffect(() => {
    if (!reassigningTrip) return;
    driverSelectRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setReassigningTrip(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [reassigningTrip]);
  const reviewSignup = async (
    userId: number,
    decision: 'approve' | 'reject',
  ) => {
    const response = await fetch('/api/admin/signups', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ userId, decision }),
    });
    if (response.ok) {
      await loadSignups();
      notify(`Signup ${decision === 'approve' ? 'approved' : 'rejected'}.`);
    } else notify('This signup could not be updated.');
  };
  const eligibleDirections = (trip: Trip) => {
    if (trip.paid > 0) return [] as ('school' | 'home')[];
    if (
      ['accepted', 'completed'].includes(trip.schoolStatus || '') ||
      ['accepted', 'completed'].includes(trip.homeStatus || '')
    )
      return [] as ('school' | 'home')[];
    const directions: ('school' | 'home')[] = [];
    if (
      trip.direction !== 'home' &&
      ['awaiting', 'declined'].includes(trip.schoolStatus || trip.status)
    )
      directions.push('school');
    if (
      trip.direction !== 'school' &&
      ['awaiting', 'declined'].includes(trip.homeStatus || trip.status)
    )
      directions.push('home');
    return directions;
  };
  const disabledReason = (trip: Trip) => {
    if (trip.paid > 0)
      return 'A payment has already been recorded for this trip.';
    if (
      ['accepted', 'completed'].includes(trip.schoolStatus || '') ||
      ['accepted', 'completed'].includes(trip.homeStatus || '')
    )
      return 'A driver has already accepted this trip.';
    if (!catalog.drivers.length) return 'No approved drivers are available.';
    return 'Only pending or declined trips can be reassigned.';
  };
  const openReassignment = (trip: Trip) => {
    const directions = eligibleDirections(trip);
    if (!directions.length) return notify(disabledReason(trip));
    setReassignDirection(directions[0]);
    setReassignDriverId('');
    setReassigningTrip(trip);
  };
  const currentDriverId = reassigningTrip
    ? reassignDirection === 'school'
      ? reassigningTrip.schoolDriverId
      : reassigningTrip.homeDriverId
    : undefined;
  const availableTargets = catalog.drivers.filter(
    (driver) => driver.id !== currentDriverId,
  );
  const confirmReassignment = async () => {
    if (!reassigningTrip || !reassignDriverId)
      return notify('Choose a new driver before reassigning.');
    const driver = catalog.drivers.find(
      (item) => item.id === Number(reassignDriverId),
    );
    if (!driver) return notify('Choose an available driver.');
    const updated = await updateTrip(
      reassigningTrip.id,
      { driver: driver.fullName, status: 'transferred' },
      `${reassignDirection === 'school' ? 'To-school' : 'To-home'} trip reassigned to ${driver.fullName}.`,
      reassignDirection,
      driver.id,
    );
    if (updated) setReassigningTrip(null);
  };
  return (
    <>
      <PageTitle
        eyebrow="Admin control centre"
        title="Today’s operations"
        subtitle="Approve new accounts and resolve pending or declined trips."
      />
      <Card className="mb-5 border-[#dfbd49]/60 bg-white/75 backdrop-blur-xl">
        <div className="flex items-start justify-between gap-4">
          <CardHeading
            title="Signup approvals"
            subtitle="Only approved users can enter their assigned workspace."
          />
          <span className="rounded-full bg-[#fff1bd] px-3 py-1 text-sm font-bold text-[#765700]">
            {signups.length} pending
          </span>
        </div>
        {signups.length ? (
          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            {signups.map((signup) => (
              <article
                key={signup.id}
                className="flex flex-col gap-3 rounded-xl border bg-white/80 p-4 sm:flex-row sm:items-center"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-secondary font-bold">
                  {signup.fullName
                    .split(' ')
                    .map((part) => part[0])
                    .join('')
                    .slice(0, 2)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{signup.fullName}</p>
                  <p className="text-wrap-safe text-sm text-muted-foreground">
                    {signup.email} · {signup.role}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="action-btn bg-primary text-primary-foreground"
                    onClick={() => void reviewSignup(signup.id, 'approve')}
                  >
                    <Check className="size-4" aria-hidden="true" /> Approve
                  </button>
                  <button
                    type="button"
                    className="action-btn border bg-white text-destructive"
                    onClick={() => void reviewSignup(signup.id, 'reject')}
                  >
                    <X className="size-4" aria-hidden="true" /> Reject
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-xl bg-muted p-4 text-sm text-muted-foreground">
            No pending signups. New requests will appear here and in
            notifications.
          </p>
        )}
      </Card>
      <Card>
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <CardHeading
            title="Trip operations"
            subtitle="All schools and booking statuses"
          />
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <button
              type="button"
              onClick={() => setSearchOpen((open) => !open)}
              aria-expanded={searchOpen}
              className="action-btn border border-[#dfd5bc] bg-white"
            >
              <Search className="size-4" aria-hidden="true" /> Search
            </button>
            <button
              type="button"
              onClick={onOpenParent}
              className="action-btn bg-[#2f6d3a] text-white"
            >
              <Plus className="size-4" aria-hidden="true" /> New trip
            </button>
          </div>
        </div>
        {searchOpen && (
          <Field label="Search trips">
            <input
              value={tripSearch}
              onChange={(event) => setTripSearch(event.target.value)}
              placeholder="Search by parent, child, school or driver"
              className="form-control mt-3"
            />
          </Field>
        )}
        <div className="mt-4 grid gap-3 md:hidden">
          {filteredTrips.map((trip) => (
            <AdminTripCard
              key={trip.id}
              trip={trip}
              onReassign={() => openReassignment(trip)}
              reassignDisabled={!eligibleDirections(trip).length}
              disabledReason={disabledReason(trip)}
            />
          ))}
        </div>
        <div className="mt-4 hidden overflow-x-auto md:block">
          <table className="w-full min-w-[720px] text-left">
            <thead>
              <tr className="border-b border-border text-sm text-muted-foreground">
                <th className="pb-3 font-extrabold">Trip</th>
                <th className="pb-3 font-extrabold">Family</th>
                <th className="pb-3 font-extrabold">Driver</th>
                <th className="pb-3 font-extrabold">Status</th>
                <th className="pb-3 text-right font-extrabold">Total</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredTrips.map((trip) => (
                <tr
                  key={trip.id}
                  className="border-b border-[#f2ead8] text-sm last:border-0"
                >
                  <td className="py-3 pr-4">
                    <p className="font-black">
                      {trip.shortDate} · {trip.time}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {trip.school}
                    </p>
                  </td>
                  <td className="py-3 pr-4">
                    <p className="font-bold">{trip.parent}</p>
                    <p className="text-xs text-muted-foreground">
                      {trip.children.join(', ')}
                    </p>
                  </td>
                  <td className="py-3 pr-4 font-bold">{trip.driver}</td>
                  <td className="py-3 pr-4">
                    <Status status={trip.status} />
                  </td>
                  <td className="py-3 text-right font-black">
                    {euro.format(trip.total)}
                  </td>
                  <td className="py-3 pl-3">
                    <button
                      type="button"
                      aria-label={`Manage ${trip.parent}'s trip`}
                      aria-haspopup="dialog"
                      disabled={!eligibleDirections(trip).length}
                      onClick={() => openReassignment(trip)}
                      title={
                        eligibleDirections(trip).length
                          ? 'Choose a new driver'
                          : disabledReason(trip)
                      }
                      className="grid size-11 place-items-center rounded-xl transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
                    >
                      <MoreHorizontal className="size-4" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filteredTrips.length && (
          <p className="py-8 text-center text-sm font-bold text-muted-foreground">
            No trips match this search.
          </p>
        )}
      </Card>
      {reassigningTrip && (
        <div
          className="fixed inset-0 z-[80] grid place-items-center bg-[#202A44]/35 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setReassigningTrip(null);
          }}
        >
          <dialog
            open
            aria-modal="true"
            aria-labelledby="reassign-title"
            className="w-full max-w-md rounded-3xl border border-white/80 bg-[#fffdf7]/95 p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-black uppercase tracking-[.12em] text-primary">
                  Trip operations
                </p>
                <h2
                  id="reassign-title"
                  className="mt-1 font-heading text-2xl font-black"
                >
                  Reassign driver
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {reassigningTrip.parent} · {reassigningTrip.shortDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReassigningTrip(null)}
                aria-label="Close reassignment"
                className="icon-button"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-5 grid gap-4">
              <Field label="Trip direction">
                <select
                  value={reassignDirection}
                  onChange={(event) => {
                    setReassignDirection(
                      event.target.value as 'school' | 'home',
                    );
                    setReassignDriverId('');
                  }}
                  className="form-control"
                >
                  {eligibleDirections(reassigningTrip).map((direction) => (
                    <option key={direction} value={direction}>
                      {direction === 'school'
                        ? 'Home → School'
                        : 'School → Home'}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="New driver">
                <select
                  ref={driverSelectRef}
                  value={reassignDriverId}
                  onChange={(event) => setReassignDriverId(event.target.value)}
                  className="form-control"
                >
                  <option value="">Select an approved driver</option>
                  {availableTargets.map((driver) => (
                    <option key={driver.id} value={driver.id}>
                      {driverLabel(driver)}
                    </option>
                  ))}
                </select>
              </Field>
              {!availableTargets.length && (
                <p className="rounded-xl bg-[#fff1ed] p-3 text-sm text-[#8f3f32]">
                  No other approved driver is available for this direction.
                </p>
              )}
            </div>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setReassigningTrip(null)}
                className="action-btn border bg-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!reassignDriverId || !availableTargets.length}
                onClick={() => void confirmReassignment()}
                className="action-btn bg-[#202A44] text-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ArrowRightLeft className="size-4" aria-hidden="true" /> Assign
                new driver
              </button>
            </div>
          </dialog>
        </div>
      )}
    </>
  );
}

function AdminTripCard({
  trip,
  onReassign,
  reassignDisabled = false,
  disabledReason,
}: {
  trip: Trip;
  onReassign?: () => void;
  reassignDisabled?: boolean;
  disabledReason?: string;
}) {
  return (
    <article className="rounded-2xl border border-[#eee4cd] bg-white/80 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-wrap-safe text-sm font-black">
            {trip.shortDate} · {trip.time}
          </p>
          <p className="text-wrap-safe mt-1 text-xs text-muted-foreground">
            {trip.school}
          </p>
        </div>
        <Status status={trip.status} />
      </div>
      <div className="mt-3 grid gap-3 rounded-xl bg-[#fffaf0]/80 p-3 text-sm">
        <div>
          <p className="text-xs font-bold uppercase text-muted-foreground">
            Family
          </p>
          <p className="text-wrap-safe font-black">{trip.parent}</p>
          <p className="text-wrap-safe text-xs text-muted-foreground">
            {trip.children.join(', ')}
          </p>
        </div>
        <div>
          <p className="text-xs font-bold uppercase text-muted-foreground">
            Driver
          </p>
          <p className="text-wrap-safe font-black">{trip.driver}</p>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-[#eadfbd] pt-3">
          <strong>{euro.format(trip.total)}</strong>
          <button
            type="button"
            onClick={onReassign}
            disabled={!onReassign || reassignDisabled}
            title={reassignDisabled ? disabledReason : 'Choose a new driver'}
            className="action-btn border border-[#dfd5bc] bg-white px-3"
          >
            <ArrowRightLeft className="size-4" />
            Reassign
          </button>
        </div>
        {reassignDisabled && disabledReason && (
          <p className="text-xs font-semibold leading-5 text-muted-foreground">
            {disabledReason}
          </p>
        )}
      </div>
    </article>
  );
}

function NotificationPanel({
  role,
  onClose,
  onNavigate,
  onUnreadChange,
}: {
  role: Role;
  onClose: () => void;
  onNavigate: (section: string) => void;
  onUnreadChange: (count: number) => void;
}) {
  const [content, setContent] = useState<
    {
      id: number;
      title: string;
      body: string;
      status: string;
      created_at: number;
      targetSection?: string;
    }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  useEffect(() => {
    void fetch('/api/notifications')
      .then(async (response) => {
        if (response.ok) setContent(await response.json());
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const markAllRead = async () => {
    const response = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (response.ok) {
      setContent((items) => items.map((item) => ({ ...item, status: 'read' })));
      onUnreadChange(0);
    }
  };
  const openNotification = async (item: (typeof content)[number]) => {
    if (item.status !== 'read') {
      const response = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      });
      if (response.ok) {
        const result = (await response.json()) as { unread?: number };
        setContent((items) =>
          items.map((entry) =>
            entry.id === item.id ? { ...entry, status: 'read' } : entry,
          ),
        );
        onUnreadChange(Number(result.unread ?? 0));
      }
    }
    const fallback = /payment|fee/i.test(`${item.title} ${item.body}`)
      ? 'fees-payments'
      : /account|signup/i.test(`${item.title} ${item.body}`)
        ? role === 'admin'
          ? 'admin-dashboard'
          : 'account'
        : role === 'driver'
          ? 'driver-trips'
          : role === 'admin'
            ? 'admin-dashboard'
            : 'parent-booking';
    onNavigate(item.targetSection || fallback);
  };
  return (
    <>
      <button
        aria-label="Close notifications"
        onClick={onClose}
        className="fixed inset-0 z-50 bg-black/20 backdrop-blur-[2px]"
      />
      <aside className="fixed inset-y-0 right-0 z-[60] w-full max-w-md overflow-y-auto bg-background p-4 shadow-2xl sm:p-8">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-[.12em] text-primary">
              Inbox
            </p>
            <h2 className="mt-1 text-2xl font-bold">Notifications</h2>
          </div>
          <button
            ref={closeButtonRef}
            onClick={onClose}
            aria-label="Close"
            className="grid size-9 place-items-center rounded-xl border border-[#e5dac0] bg-white"
          >
            <X className="size-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={markAllRead}
          disabled={!content.some((item) => item.status !== 'read')}
          className="mt-4 text-xs font-extrabold text-[#2f6d3a] disabled:opacity-45"
        >
          Mark all as read
        </button>
        <div className="mt-5 space-y-3">
          {content.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-label={`${item.title}: ${item.body}. Open details.`}
              onClick={() => void openNotification(item)}
              className={`w-full cursor-pointer rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${item.status !== 'read' ? 'border-[#c8ddaF] bg-[#f2f9e9]' : 'border-[#eadfbd] bg-white/85'}`}
            >
              <div className="flex gap-3">
                <span
                  className={`grid size-10 shrink-0 place-items-center rounded-xl ${item.status !== 'read' ? 'bg-[#dcefc9] text-[#2f6d3a]' : 'bg-[#f6efdc] text-[#796e51]'}`}
                >
                  {/trip|driver|route/i.test(item.title) ? (
                    <CarFront className="size-4" />
                  ) : (
                    <CircleEuro className="size-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <p
                    className={`text-base ${item.status !== 'read' ? 'font-black' : 'font-semibold'}`}
                  >
                    {item.title}
                  </p>
                  <p
                    className={`text-wrap-safe mt-1 text-sm leading-6 text-muted-foreground ${item.status !== 'read' ? 'font-bold' : 'font-normal'}`}
                  >
                    {item.body}
                  </p>
                  <p className="mt-2 flex items-center gap-1 text-sm font-bold text-primary">
                    {new Intl.DateTimeFormat('en-IE', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                      timeZone: 'Europe/Dublin',
                    }).format(new Date(item.created_at))}
                  </p>
                  <span className="mt-2 inline-flex items-center gap-1 text-xs font-extrabold text-[#087f84]">
                    Open details{' '}
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </button>
          ))}
          {!loading && !content.length && (
            <p className="rounded-2xl border border-[#eadfbd] bg-white p-5 text-sm text-muted-foreground">
              No notifications yet. Account, trip and payment updates will
              appear here.
            </p>
          )}
          {loading && (
            <p className="p-5 text-sm text-muted-foreground">
              Loading notifications…
            </p>
          )}
        </div>
      </aside>
    </>
  );
}

function ZoomigoLogo({ className = '' }: { className?: string }) {
  return (
    <Image
      src="/zoomigo-logo.png"
      alt="Zoomigo"
      width={1929}
      height={506}
      priority
      className={`h-auto object-contain ${className}`}
    />
  );
}

function PageTitle({
  eyebrow,
  title,
  subtitle,
  side,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  side?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
      <div>
        <p className="text-sm font-bold uppercase tracking-[.12em] text-primary">
          {eyebrow}
        </p>
        <h1 className="mt-1 font-heading text-2xl font-bold tracking-tight sm:text-3xl">
          {title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground sm:text-base">
          {subtitle}
        </p>
      </div>
      {side}
    </div>
  );
}
function Card({
  children,
  className = '',
  id,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={`w-full rounded-2xl border border-border bg-white p-3 shadow-[0_8px_24px_rgba(35,51,38,.06)] sm:p-4 ${className}`}
    >
      {children}
    </section>
  );
}
function CardHeading({
  title,
  subtitle,
  badge,
}: {
  title: string;
  subtitle: string;
  badge?: string;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <h2 className="font-heading text-lg font-bold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
      </div>
      {badge && (
        <span className="whitespace-nowrap rounded-full bg-[#fff3c2] px-3 py-1 text-xs font-bold text-[#765700]">
          {badge}
        </span>
      )}
    </div>
  );
}
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block flex-1 text-sm font-bold text-foreground">
      {label}
      <div className="mt-2">{children}</div>
    </label>
  );
}
function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <i className="size-2 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </span>
  );
}
function PrimaryButton({
  children,
  onClick,
  disabled = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-base font-bold text-primary-foreground shadow-sm transition-colors hover:bg-[#1b4929] active:bg-[#143b21] disabled:cursor-not-allowed disabled:opacity-45"
    >
      {children}
    </button>
  );
}
function DirectionBadge({ direction }: { direction: Direction }) {
  return (
    <span
      className={`inline-flex min-h-7 items-center rounded-full border px-2.5 text-xs font-bold ${directionStyle[direction].className}`}
    >
      {directionStyle[direction].label}
    </span>
  );
}
function Status({ status }: { status: TripStatus }) {
  return (
    <span
      className={`inline-flex min-h-7 items-center rounded-full px-2.5 text-xs font-bold ${statusStyle[status].className}`}
    >
      {statusStyle[status].label}
    </span>
  );
}
function TripLegSummary({ trip, leg }: { trip: Trip; leg: 'school' | 'home' }) {
  const status = leg === 'school' ? trip.schoolStatus : trip.homeStatus;
  const driver = leg === 'school' ? trip.schoolDriver : trip.homeDriver;
  const transfer = leg === 'school' ? trip.schoolTransfer : trip.homeTransfer;
  const statusDetails: Record<string, { label: string; className: string }> = {
    awaiting: {
      label: 'Awaiting approval',
      className: 'bg-[#fff1bd] text-[#765700]',
    },
    accepted: {
      label: 'Accepted',
      className: 'bg-[#e3f3d7] text-[#2f6d3a]',
    },
    declined: {
      label: 'Declined',
      className: 'bg-[#fde4df] text-[#96372d]',
    },
    completed: {
      label: 'Completed',
      className: 'bg-[#e8eee4] text-[#596653]',
    },
  };
  const detail = statusDetails[status ?? 'awaiting'] ?? statusDetails.awaiting;
  return (
    <div
      className={`rounded-xl p-3 ${leg === 'school' ? 'bg-[#fff0b7]/80' : 'bg-[#dff0f8]/80'}`}
    >
      <p
        className={`text-xs font-black uppercase tracking-wide ${leg === 'school' ? 'text-[#765800]' : 'text-[#246176]'}`}
      >
        {directionStyle[leg].short}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <p className="font-bold">{driver || 'Awaiting driver'}</p>
        <span
          className={`rounded-full px-2 py-1 text-[11px] font-black ${detail.className}`}
        >
          {detail.label}
        </span>
      </div>
      {transfer && (
        <p className="mt-2 text-xs font-bold text-[#6C4BD3]">{transfer}</p>
      )}
    </div>
  );
}
function TripMini({ trip }: { trip: Trip }) {
  return (
    <article className="rounded-2xl border border-[#eee4cd] bg-[#fffcf5] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-black">
            {trip.shortDate} · {trip.time}
          </p>
          <p className="text-wrap-safe mt-1 text-xs text-muted-foreground">
            {trip.school}
          </p>
        </div>
        <Status status={trip.status} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <DirectionBadge direction={trip.direction} />
        <span className="text-wrap-safe inline-flex min-h-7 items-center rounded-full bg-muted px-2.5 text-xs font-bold">
          {trip.children.join(' & ')}
        </span>
      </div>
      <div className="mt-3 grid gap-2 border-t border-[#eee6d4] pt-3 sm:grid-cols-2">
        {trip.direction !== 'home' && (
          <TripLegSummary trip={trip} leg="school" />
        )}
        {trip.direction !== 'school' && (
          <TripLegSummary trip={trip} leg="home" />
        )}
      </div>
    </article>
  );
}
function Stat({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'yellow' | 'green' | 'blue' | 'orange' | 'red';
}) {
  const tones = {
    yellow: 'bg-[#fff2bd] text-[#806100]',
    green: 'bg-[#e2f2d5] text-[#2f6d3a]',
    blue: 'bg-[#dff1f8] text-[#28657a]',
    orange: 'bg-[#fae3cd] text-[#9a5724]',
    red: 'bg-[#f9deda] text-[#a74034]',
  };
  return (
    <article className="rounded-2xl border border-[#eadfbd] bg-white p-4 shadow-[0_8px_24px_rgba(82,64,16,.06)]">
      <div
        className={`mb-3 grid size-9 place-items-center rounded-xl ${tones[tone]}`}
      >
        <Icon className="size-4" />
      </div>
      <p className="text-wrap-safe text-xl font-bold tabular-nums sm:text-2xl">
        {value}
      </p>
      <p className="text-sm text-muted-foreground">{label}</p>
    </article>
  );
}
