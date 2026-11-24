'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Image from 'next/image';
import {
  AlertTriangle,
  ArrowRightLeft,
  Bell,
  CalendarPlus,
  CalendarDays,
  CarFront,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleEuro,
  Clock3,
  Eye,
  EyeOff,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  MapPin,
  MailCheck,
  Menu,
  Pencil,
  PanelLeft,
  Plus,
  Route,
  School,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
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
  | 'unattended'
  | 'cancelled'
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
  dateOfBirth?: string | null;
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

type AdminChildProfile = ChildProfile & {
  parentId: number;
  parentName: string;
  parentEmail: string;
  parentPhone?: string | null;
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
  legStatus: string;
};

type PaymentRecord = {
  id: number;
  feeId: number;
  parentId: number;
  amount: number;
  receivedAt: number;
  note?: string | null;
  parentName: string;
  driverName: string;
  driverId?: number | null;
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
  parentPhone?: string | null;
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
  schoolPickupAddress?: string | null;
  schoolPickupEircode?: string | null;
  schoolDestinationAddress?: string | null;
  schoolDestinationEircode?: string | null;
  homePickupAddress?: string | null;
  homePickupEircode?: string | null;
  homeDestinationAddress?: string | null;
  homeDestinationEircode?: string | null;
  schoolTransferTo?: string | null;
  schoolTransferBy?: string | null;
  schoolTransferAt?: number | null;
  homeTransferTo?: string | null;
  homeTransferBy?: string | null;
  homeTransferAt?: number | null;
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
  unattended: {
    label: 'Unattended',
    className: 'bg-[#fde4df] text-[#96372d]',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-[#f1edf7] text-[#6C4BD3]',
  },
};

const euro = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
});

const driverLabel = (driver: Catalog['drivers'][number]) =>
  driver.role === 'admin' ? `${driver.fullName} (Admin)` : driver.fullName;

const dateFormatter = new Intl.DateTimeFormat('en-IE', {
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const formatTripDate = (date?: string) =>
  date
    ? dateFormatter.format(new Date(`${date}T12:00:00`))
    : 'Date unavailable';

const normalizeAmPm = (value: string) =>
  value.replace(/\s*a\.m\.$/i, ' AM').replace(/\s*p\.m\.$/i, ' PM');

const formatClockTime = (time?: string) => {
  if (!time) return 'Time unavailable';
  const [hours, minutes] = time.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return time;
  return normalizeAmPm(
    new Intl.DateTimeFormat('en-IE', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(2000, 0, 1, hours, minutes)),
  );
};

const formatDateTime = (value: number | string | Date) =>
  normalizeAmPm(
    new Intl.DateTimeFormat('en-IE', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Europe/Dublin',
    }).format(new Date(value)),
  );

const ageFromDateOfBirth = (dateOfBirth?: string | null) => {
  if (!dateOfBirth) return null;
  const [birthYear, birthMonth, birthDay] = dateOfBirth.split('-').map(Number);
  const todayParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Dublin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(todayParts.find((item) => item.type === type)?.value ?? 0);
  let age = part('year') - birthYear;
  const month = part('month');
  const day = part('day');
  if (month < birthMonth || (month === birthMonth && day < birthDay)) age -= 1;
  return Number.isFinite(age) ? age : null;
};

function DateInputWithWeekday({
  defaultValue,
  max,
}: {
  defaultValue?: string | null;
  max?: string;
}) {
  const [value, setValue] = useState(defaultValue ?? '');
  return (
    <>
      <input
        name="dateOfBirth"
        required
        type="date"
        max={max}
        className="form-control"
        defaultValue={defaultValue ?? ''}
        onChange={(event) => setValue(event.target.value)}
      />
      <span
        className="mt-1.5 block text-xs font-bold text-[#526078]"
        aria-live="polite"
      >
        {value ? formatTripDate(value) : 'Select a date to see the weekday.'}
      </span>
    </>
  );
}

type ConfirmationRequest = {
  title: string;
  message: string;
  confirmLabel: string;
};

function ConfirmationDialog({
  request,
  onConfirm,
  onCancel,
}: {
  request: ConfirmationRequest;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="confirmation-dialog-title"
      aria-describedby="confirmation-dialog-message"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-2xl border border-white/70 bg-[#fffdf7] p-0 text-[#202A44] shadow-2xl backdrop:bg-[#202A44]/55 backdrop:backdrop-blur-sm"
    >
      <div className="bg-[#202A44] px-5 py-4 text-white">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FF6B2C] text-white">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </span>
          <h2
            id="confirmation-dialog-title"
            className="font-heading text-xl font-black text-white"
          >
            {request.title}
          </h2>
        </div>
      </div>
      <div className="p-5">
        <p
          id="confirmation-dialog-message"
          className="text-sm leading-6 text-[#526078]"
        >
          {request.message}
        </p>
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="action-btn min-h-11 justify-center border border-[#cfd5e2] bg-white text-[#202A44] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C4BD3]"
          >
            Go back
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="action-btn min-h-11 justify-center bg-[#a43f30] text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a43f30]"
          >
            {request.confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

function useConfirmationDialog() {
  const [request, setRequest] = useState<ConfirmationRequest | null>(null);
  const resolverRef = useRef<((confirmed: boolean) => void) | null>(null);
  const confirmAction = useCallback((nextRequest: ConfirmationRequest) => {
    resolverRef.current?.(false);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setRequest(nextRequest);
    });
  }, []);
  const finish = useCallback((confirmed: boolean) => {
    resolverRef.current?.(confirmed);
    resolverRef.current = null;
    setRequest(null);
  }, []);
  useEffect(
    () => () => {
      resolverRef.current?.(false);
    },
    [],
  );
  return {
    confirmAction,
    confirmationDialog: request ? (
      <ConfirmationDialog
        request={request}
        onConfirm={() => finish(true)}
        onCancel={() => finish(false)}
      />
    ) : null,
  };
}

export default function HomePage() {
  const { confirmAction, confirmationDialog } = useConfirmationDialog();
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [loadFailed, setLoadFailed] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const appLoad = useRef<AbortController | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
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
  const [allFees, setAllFees] = useState<FeeData>({
    fees: [],
    payments: [],
  });
  const [price, setPrice] = useState(5);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [mobileNav, setMobileNav] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window === 'undefined'
      ? false
      : window.localStorage.getItem('zoomigo-sidebar-collapsed') === 'true',
  );
  const [toast, setToast] = useState('');
  const [activeSection, setActiveSection] = useState(() =>
    typeof window === 'undefined'
      ? 'dashboard'
      : new URLSearchParams(window.location.search).get('section') ||
        'dashboard',
  );
  const [requestedTrip, setRequestedTrip] = useState(() => ({
    id:
      typeof window === 'undefined'
        ? 0
        : Number(new URLSearchParams(window.location.search).get('trip')),
    sequence: 0,
  }));

  const setCollapsedSidebar = (collapsed: boolean) => {
    setSidebarCollapsed(collapsed);
    window.localStorage.setItem('zoomigo-sidebar-collapsed', String(collapsed));
  };

  const loadApp = useCallback(async () => {
    appLoad.current?.abort();
    const controller = new AbortController();
    appLoad.current = controller;
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(35_000),
    ]);
    async function read<T>(url: string): Promise<T> {
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error('Could not load ' + url);
      return (await response.json()) as T;
    }
    try {
      const profile = await fetch('/api/profile', { signal });
      if (controller.signal.aborted) return;
      if (profile.status === 401) {
        setSession({ status: 'signed_out' });
        setLoadFailed(false);
        return;
      }
      if (!profile.ok) throw new Error('Could not load profile');
      const nextSession = (await profile.json()) as Session;
      if (signal.aborted) return;
      if (
        nextSession.status === 'pending' ||
        nextSession.status === 'rejected'
      ) {
        setSession(nextSession);
        setLoadFailed(false);
        return;
      }
      if (nextSession.status !== 'approved' || !nextSession.role)
        throw new Error('Invalid account status');

      const [
        nextTrips,
        nextCatalog,
        nextFees,
        familyFees,
        ownDriverFees,
        notifications,
      ] = await Promise.all([
        read<Trip[]>('/api/trips'),
        read<Catalog>('/api/catalog'),
        read<FeeData>('/api/fees'),
        nextSession.role === 'driver' || nextSession.role === 'admin'
          ? read<FeeData>('/api/fees?view=parent')
          : null,
        nextSession.role === 'admin'
          ? read<FeeData>('/api/fees?view=driver')
          : null,
        read<{ status: string }[]>('/api/notifications').catch(() => null),
      ]);
      if (controller.signal.aborted) return;
      setTrips(nextTrips);
      setCatalog(nextCatalog);
      setPrice(Number(nextCatalog.schools[0]?.price ?? 5));
      if (nextSession.role === 'admin') setAllFees(nextFees);
      if (nextSession.role === 'parent') setParentFees(nextFees);
      if (nextSession.role === 'driver') setDriverFees(nextFees);
      if (familyFees) setParentFees(familyFees);
      if (ownDriverFees) setDriverFees(ownDriverFees);
      if (notifications)
        setUnread(
          notifications.filter((item) => item.status !== 'read').length,
        );
      setSession(nextSession);
      setLoadFailed(false);
    } catch {
      if (!controller.signal.aborted) {
        setLoadFailed(true);
        controller.abort();
      }
    } finally {
      if (appLoad.current === controller) appLoad.current = null;
    }
  }, []);

  useEffect(() => {
    void loadApp();
    return () => appLoad.current?.abort();
  }, [loadApp]);

  useEffect(() => {
    if (session.status !== 'approved') return;
    const refresh = () => {
      if (document.visibilityState === 'visible' && !appLoad.current)
        void loadApp();
    };
    const timer = window.setInterval(refresh, 8000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loadApp, session.status]);

  const closeMenu = useCallback(() => {
    setMobileNav(false);
    window.requestAnimationFrame(() => menuButton.current?.focus());
  }, []);

  const retryLoad = async () => {
    setRetrying(true);
    try {
      await loadApp();
    } finally {
      setRetrying(false);
    }
  };

  const navigate = (section: string, tripId?: number) => {
    setActiveSection(section);
    const url = new URL(window.location.href);
    url.searchParams.set('section', section);
    if (tripId) {
      url.searchParams.set('trip', String(tripId));
      setRequestedTrip((previous) => ({
        id: tripId,
        sequence: previous.sequence + 1,
      }));
    } else {
      url.searchParams.delete('trip');
      setRequestedTrip((previous) => ({ ...previous, id: 0 }));
    }
    window.history.replaceState({}, '', url);
  };

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2800);
  };

  const markTripNotificationsRead = async (tripId: number) => {
    const response = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tripId }),
    });
    if (!response.ok) return;
    const result = (await response.json()) as { unread?: number };
    setUnread(Number(result.unread ?? 0));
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

  const correctTrip = async (trip: Trip, legDirection: 'school' | 'home') => {
    if (
      !(await confirmAction({
        title: 'Confirm unattended trip?',
        message: `Confirm the ${directionStyle[legDirection].short.toLowerCase()} trip for ${trip.children.join(' & ')}? The original fare will become due.`,
        confirmLabel: 'Confirm trip',
      }))
    )
      return null;
    try {
      const response = await fetch(`/api/trips/${trip.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'correct_unattended',
          legDirection,
          status: 'accepted',
        }),
      });
      if (!response.ok) {
        const result = await response.json();
        return String(result.error ?? 'Could not correct the trip.');
      }
      await loadApp();
      notify('Trip confirmed.');
      return null;
    } catch {
      return 'The correction could not be confirmed. Refresh the booking before retrying.';
    }
  };

  const cancelBooking = async (trip: Trip) => {
    if (
      !(await confirmAction({
        title: 'Cancel this booking?',
        message: `Cancel the booking for ${trip.children.join(' & ')} on ${formatTripDate(trip.serviceDate)}? The assigned driver will be notified.`,
        confirmLabel: 'Cancel booking',
      }))
    )
      return;
    const response = await fetch(`/api/trips/${trip.id}`, { method: 'DELETE' });
    if (!response.ok)
      return notify(
        ((await response.json()) as { error?: string }).error ??
          'This booking could not be cancelled.',
      );
    await loadApp();
    notify('Booking cancelled. The assigned driver was notified.');
  };

  const removeTripRecord = async (trip: Trip) => {
    if (
      !(await confirmAction({
        title: 'Remove this trip record?',
        message: `Permanently remove the ${formatTripDate(trip.serviceDate)} booking for ${trip.children.join(' & ')}? This admin-only action cannot be undone.`,
        confirmLabel: 'Remove trip',
      }))
    )
      return;
    const response = await fetch(`/api/trips/${trip.id}?adminRemove=true`, {
      method: 'DELETE',
    });
    if (!response.ok)
      return notify(
        ((await response.json()) as { error?: string }).error ??
          'This trip record could not be removed.',
      );
    await loadApp();
    notify('Trip record removed.');
  };

  if (loadFailed && session.status !== 'approved')
    return (
      <main className="auth-shell">
        <section className="auth-card text-center">
          <ZoomigoLogo className="mx-auto mb-6 w-48" />
          <LoadNotice retrying={retrying} onRetry={retryLoad} />
        </section>
      </main>
    );
  if (session.status === 'loading') return <LoadingScreen />;
  if (session.status === 'signed_out')
    return <AuthScreen onAuthenticated={loadApp} />;
  if (session.status === 'pending' || session.status === 'rejected')
    return <ApprovalScreen status={session.status} />;
  const role = session.role ?? 'parent';
  const allowedSections: Record<Role, string[]> = {
    parent: [
      'dashboard',
      'parent-booking',
      'parent-children',
      'parent-payments',
      'fees-payments',
      'account',
    ],
    driver: [
      'dashboard',
      'driver-trips',
      'parent-booking',
      'parent-children',
      'driver-payments',
      'parent-payments',
      'fees-payments',
      'account',
    ],
    admin: [
      'dashboard',
      'admin-dashboard',
      'admin-schools',
      'admin-pricing',
      'admin-accounts',
      'admin-payments',
      'driver-trips',
      'parent-booking',
      'parent-children',
      'fees-payments',
      'account',
    ],
  };
  const displayedSection = allowedSections[role].includes(activeSection)
    ? activeSection
    : 'dashboard';
  const sidebarExpanded = !sidebarCollapsed;
  const utilityItems = buildUtilityRailItems(role, trips);
  const showUtilityRail = utilityItems.length > 0;
  return (
    <main className="app-shell min-h-dvh overflow-x-clip bg-transparent text-foreground">
      <a href="#dashboard-content" className="skip-link" inert={mobileNav}>
        Skip to main content
      </a>
      <Header
        unread={unread}
        sidebarExpanded={sidebarExpanded}
        onHome={() => navigate('dashboard')}
        onNotifications={() => setNotificationsOpen(true)}
        onMenu={() => setMobileNav(true)}
        menuOpen={mobileNav}
        menuButton={menuButton}
      />
      <div
        className={`w-full transition-[padding-left,padding-right] duration-200 ${showUtilityRail ? 'xl:pr-[224px]' : ''} ${sidebarExpanded ? 'lg:pl-[264px]' : 'lg:pl-[72px]'}`}
      >
        <Sidebar
          role={role}
          name={session.fullName ?? 'Zoomigo user'}
          open={mobileNav}
          onClose={closeMenu}
          activeSection={displayedSection}
          onNavigate={navigate}
          collapsed={sidebarCollapsed}
          onCollapsedChange={setCollapsedSidebar}
        />
        <RightUtilityRail role={role} items={utilityItems} />
        <section
          id="dashboard-content"
          inert={mobileNav}
          className="content-viewport min-w-0 w-full max-w-full px-4 pb-5 pt-28 sm:px-5 lg:px-6 lg:pb-6 lg:pt-28"
        >
          {loadFailed && (
            <div className="mb-4">
              <LoadNotice stale retrying={retrying} onRetry={retryLoad} />
            </div>
          )}
          {displayedSection === 'account' ? (
            <AccountSettings
              session={session}
              onSaved={loadApp}
              notify={notify}
            />
          ) : displayedSection === 'parent-children' ? (
            <ChildrenDashboard
              children={catalog.children}
              schools={catalog.schools}
              session={session}
              onSaved={loadApp}
              notify={notify}
            />
          ) : displayedSection === 'fees-payments' ||
            displayedSection === 'parent-payments' ||
            displayedSection === 'driver-payments' ||
            displayedSection === 'admin-payments' ? (
            <UnifiedFeesDashboard
              role={role}
              parentData={parentFees}
              driverData={driverFees}
              adminData={allFees}
              onSaved={loadApp}
              notify={notify}
            />
          ) : displayedSection === 'parent-booking' ||
            (displayedSection === 'dashboard' && role === 'parent') ? (
            <ParentDashboard
              trips={trips}
              price={price}
              parentName={session.fullName ?? ''}
              catalog={catalog}
              onBook={saveBooking}
              onCancel={cancelBooking}
            />
          ) : displayedSection === 'driver-trips' ||
            (displayedSection === 'dashboard' && role === 'driver') ? (
            <DriverDashboard
              key={requestedTrip.sequence}
              initialTripId={requestedTrip.id}
              clearTripLink={() => navigate('driver-trips')}
              trips={trips}
              driverId={session.id}
              driverName={session.fullName ?? 'driver'}
              drivers={catalog.drivers}
              fees={driverFees}
              updateTrip={updateTrip}
              onTripOpened={markTripNotificationsRead}
              isAdmin={role === 'admin'}
              onAdminRemove={removeTripRecord}
            />
          ) : displayedSection === 'admin-schools' ||
            displayedSection === 'admin-pricing' ? (
            <AdminSchoolsPage
              catalog={catalog}
              onSaved={loadApp}
              notify={notify}
            />
          ) : displayedSection === 'admin-accounts' ? (
            <AdminAccountsPage notify={notify} />
          ) : (
            <AdminDashboard
              trips={trips}
              notify={notify}
              onOpenParent={() => navigate('parent-booking')}
              onRemoveTrip={removeTripRecord}
              onApprovalReviewed={loadApp}
              onCorrectTrip={correctTrip}
            />
          )}
        </section>
      </div>
      {notificationsOpen && (
        <NotificationPanel
          role={role}
          onClose={() => setNotificationsOpen(false)}
          onNavigate={(section, tripId) => {
            navigate(section, tripId);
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
      {confirmationDialog}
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
  const [verification, setVerification] = useState<{
    email: string;
    maskedEmail: string;
  } | null>(null);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [forgotPassword, setForgotPassword] = useState(false);

  async function sendAuthRequest<T>(endpoint: string, body: object) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(35_000),
      });
      return { ok: response.ok, result: (await response.json()) as T };
    } catch {
      setError('Zoomigo could not complete the request. Please try again.');
      return null;
    } finally {
      setSaving(false);
    }
  }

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

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setInterval(
      () => setResendSeconds((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  const submit = async (
    event: React.SyntheticEvent<HTMLFormElement, SubmitEvent>,
  ) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const passwordEntry = form.get('password');
    const password = typeof passwordEntry === 'string' ? passwordEntry : '';
    const emailEntry = form.get('email');
    const submittedEmail =
      typeof emailEntry === 'string' ? emailEntry.trim().toLowerCase() : '';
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
    const response = await sendAuthRequest<{
      error?: string;
      email?: string;
      maskedEmail?: string;
      resendAfterSeconds?: number;
    }>(endpoint, body);
    if (!response) return;
    const { result } = response;
    if (!response.ok) {
      setError(result.error ?? 'Unable to continue. Please try again.');
      return;
    }
    if (authMode === 'signup') {
      setVerification({
        email: result.email ?? submittedEmail,
        maskedEmail: result.maskedEmail ?? submittedEmail,
      });
      setResendSeconds(result.resendAfterSeconds ?? 60);
      return;
    }
    await onAuthenticated();
  };

  const verifyEmail = async (
    event: React.SyntheticEvent<HTMLFormElement, SubmitEvent>,
  ) => {
    event.preventDefault();
    if (!verification) return;
    setSaving(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const response = await sendAuthRequest<{ error?: string }>(
      '/api/signup/verify',
      {
        email: verification.email,
        code: form.get('code'),
      },
    );
    if (!response) return;
    const { result } = response;
    if (!response.ok) {
      setError(result.error ?? 'The email could not be verified.');
      return;
    }
    setVerification(null);
    setApprovalNeeded(true);
  };

  const resendCode = async () => {
    if (!verification || resendSeconds > 0) return;
    setSaving(true);
    setError('');
    const response = await sendAuthRequest<{
      error?: string;
      resendAfterSeconds?: number;
      retryAfterSeconds?: number;
    }>('/api/signup/resend', { email: verification.email });
    if (!response) return;
    const { result } = response;
    if (!response.ok) {
      setError(result.error ?? 'A new code could not be sent.');
      if (result.retryAfterSeconds) setResendSeconds(result.retryAfterSeconds);
      return;
    }
    setResendSeconds(result.resendAfterSeconds ?? 60);
  };

  if (forgotPassword)
    return (
      <PasswordResetScreen
        onBack={() => {
          setForgotPassword(false);
          setError('');
          setAuthMode('login');
        }}
      />
    );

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

  if (verification)
    return (
      <main className="auth-shell auth-shell-masked">
        <div className="auth-backdrop" />
        <section className="auth-card auth-entry-card text-center">
          <ZoomigoLogo className="mx-auto w-48 sm:w-56" />
          <span className="mx-auto mt-7 grid size-16 place-items-center rounded-2xl bg-[#dff7f7] text-[#147b80]">
            <MailCheck aria-hidden="true" className="size-8" />
          </span>
          <h1 className="mt-4 font-heading text-2xl font-bold text-[#202A44]">
            Check your email
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
            We sent a six-digit verification code to{' '}
            <strong className="text-[#202A44]">
              {verification.maskedEmail}
            </strong>
            . The code expires in 10 minutes.
          </p>
          <form onSubmit={verifyEmail} className="mt-6 text-left">
            <Field label="Verification code">
              <input
                name="code"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="000000"
                className="form-control text-center font-heading text-2xl tracking-[0.35em]"
              />
            </Field>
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
              {saving ? 'Verifying…' : 'Verify email and create account'}
            </button>
          </form>
          <button
            type="button"
            disabled={saving || resendSeconds > 0}
            onClick={() => void resendCode()}
            className="mt-4 text-sm font-bold text-[#6C4BD3] disabled:cursor-not-allowed disabled:text-[#202A44]/45"
          >
            {resendSeconds > 0
              ? `Send a new code in ${resendSeconds}s`
              : 'Send a new code'}
          </button>
          <button
            type="button"
            onClick={() => {
              setVerification(null);
              setError('');
            }}
            className="mx-auto mt-3 block text-xs font-bold text-[#202A44]/65"
          >
            Change signup details
          </button>
        </section>
      </main>
    );

  return (
    <main className="auth-shell auth-shell-masked">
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
            {authMode === 'admin-setup' && (
              <Field label="Administrator setup code">
                <input
                  name="setupCode"
                  type="password"
                  required
                  autoComplete="off"
                  className="form-control"
                />
              </Field>
            )}
            <Field label="Email address">
              <input
                name="email"
                required
                type="email"
                autoComplete="email"
                className="form-control"
              />
            </Field>
            <PasswordField
              label={authMode === 'admin-setup' ? 'New password' : 'Password'}
              name="password"
              autoComplete={
                authMode === 'login' ? 'current-password' : 'new-password'
              }
            />
            {authMode !== 'login' && (
              <PasswordField
                label="Confirm password"
                name="confirmPassword"
                autoComplete="new-password"
              />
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
          {authMode === 'login' && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setForgotPassword(true);
              }}
              className="mt-4 block text-sm font-bold text-[#6C4BD3] hover:underline focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C4BD3]"
            >
              Forgot password?
            </button>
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
                  ? 'Email verification'
                  : 'Set administrator password'}
          </button>
          {authMode === 'signup' && (
            <p className="mt-4 text-center text-xs leading-5 text-muted-foreground">
              We will verify your email first. After verification, the
              administrator will be notified and your account will remain locked
              until approved.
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

function PasswordResetScreen({ onBack }: { onBack: () => void }) {
  const [stage, setStage] = useState<'request' | 'verify' | 'complete'>(
    'request',
  );
  const [email, setEmail] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setInterval(
      () => setResendSeconds((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  const requestCode = async (submittedEmail: string) => {
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/auth/forgot-password/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: submittedEmail }),
      });
      const result = (await response.json()) as {
        error?: string;
        maskedEmail?: string;
        resendAfterSeconds?: number;
      };
      if (!response.ok) {
        setError(result.error ?? 'A reset code could not be requested.');
        return false;
      }
      setEmail(submittedEmail.trim().toLowerCase());
      setMaskedEmail(result.maskedEmail ?? submittedEmail);
      setResendSeconds(result.resendAfterSeconds ?? 60);
      setStage('verify');
      return true;
    } catch {
      setError('Unable to connect. Check your connection and try again.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const submitEmail = async (
    event: React.SyntheticEvent<HTMLFormElement, SubmitEvent>,
  ) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = form.get('email');
    await requestCode(typeof value === 'string' ? value : '');
  };

  const submitReset = async (
    event: React.SyntheticEvent<HTMLFormElement, SubmitEvent>,
  ) => {
    event.preventDefault();
    setError('');
    const form = new FormData(event.currentTarget);
    const password = getFormText(form, 'password');
    const confirmPassword = getFormText(form, 'confirmPassword');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const response = await fetch('/api/auth/forgot-password/reset', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email,
          code: form.get('code'),
          password,
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? 'Your password could not be reset.');
        return;
      }
      setStage('complete');
    } catch {
      setError('Unable to connect. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="auth-shell auth-shell-masked">
      <div className="auth-backdrop" />
      <section className="auth-card auth-entry-card">
        <ZoomigoLogo className="mx-auto w-48 sm:w-56" />

        {stage === 'request' && (
          <>
            <div className="mt-6 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#dff7f7] text-[#147b80]">
                <MailCheck aria-hidden="true" className="size-7" />
              </span>
              <h1 className="mt-4 font-heading text-2xl font-bold text-[#202A44]">
                Reset your password
              </h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Enter your account email. If it belongs to an active Zoomigo
                account, we will send a six-digit reset code.
              </p>
            </div>
            <form onSubmit={submitEmail} className="mt-6">
              <Field label="Email address">
                <input
                  name="email"
                  required
                  type="email"
                  autoComplete="email"
                  className="form-control"
                />
              </Field>
              <InlineAuthError message={error} />
              <button
                type="submit"
                disabled={saving}
                className="auth-primary mt-5 w-full"
              >
                <MailCheck aria-hidden="true" className="size-5" />
                {saving ? 'Sending securely…' : 'Send reset code'}
              </button>
            </form>
          </>
        )}

        {stage === 'verify' && (
          <>
            <div className="mt-6 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#fff1bd] text-[#765700]">
                <ShieldCheck aria-hidden="true" className="size-7" />
              </span>
              <h1 className="mt-4 font-heading text-2xl font-bold text-[#202A44]">
                Check your email
              </h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                If an active account uses{' '}
                <strong className="text-[#202A44]">{maskedEmail}</strong>, its
                code will arrive shortly and expire in 10 minutes.
              </p>
            </div>
            <form onSubmit={submitReset} className="mt-6 space-y-4">
              <Field label="Six-digit reset code">
                <input
                  name="code"
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="000000"
                  className="form-control text-center font-heading text-2xl tracking-[0.35em]"
                />
              </Field>
              <PasswordField
                label="New password"
                name="password"
                autoComplete="new-password"
              />
              <PasswordField
                label="Confirm new password"
                name="confirmPassword"
                autoComplete="new-password"
              />
              <p className="text-xs leading-5 text-muted-foreground">
                Use at least 10 characters with at least one letter and one
                number.
              </p>
              <InlineAuthError message={error} />
              <button
                type="submit"
                disabled={saving}
                className="auth-primary w-full"
              >
                <ShieldCheck aria-hidden="true" className="size-5" />
                {saving ? 'Updating securely…' : 'Set new password'}
              </button>
            </form>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-3 text-sm font-bold">
              <button
                type="button"
                disabled={saving || resendSeconds > 0}
                onClick={() => void requestCode(email)}
                className="text-[#6C4BD3] disabled:cursor-not-allowed disabled:text-[#202A44]/45"
              >
                {resendSeconds > 0
                  ? `Send another code in ${resendSeconds}s`
                  : 'Send another code'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStage('request');
                  setError('');
                }}
                className="text-[#202A44]/70"
              >
                Change email
              </button>
            </div>
          </>
        )}

        {stage === 'complete' && (
          <div className="mt-7 text-center">
            <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-[#e3f4d9] text-[#2f6d3a]">
              <CheckCircle2 aria-hidden="true" className="size-8" />
            </span>
            <h1 className="mt-4 font-heading text-2xl font-bold text-[#202A44]">
              Password updated
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Your new password is ready. For your security, all previous
              Zoomigo sessions have been signed out.
            </p>
            <button
              type="button"
              onClick={onBack}
              className="auth-primary mt-6 w-full"
            >
              Return to login
            </button>
          </div>
        )}

        {stage !== 'complete' && (
          <button
            type="button"
            onClick={onBack}
            className="auth-secondary mx-auto mt-4 flex"
          >
            Back to login
          </button>
        )}
      </section>
    </main>
  );
}

function InlineAuthError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="mt-4 rounded-xl bg-[#fde4df] p-3 text-sm font-bold text-[#96372d]"
    >
      {message}
    </p>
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
        <span
          aria-hidden="true"
          className="mx-auto block size-10 rounded-full border-4 border-primary/20 border-t-primary motion-safe:animate-spin"
        />
        <p className="mt-4 font-bold">Loading your Zoomigo account…</p>
      </section>
    </main>
  );
}

function LoadNotice({
  stale = false,
  retrying,
  onRetry,
}: {
  stale?: boolean;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl border border-[#FFE66D] bg-[#fffdf5] p-4 text-left text-[#202A44] sm:flex-row sm:items-center sm:justify-between">
      <div role="alert">
        <p className="font-black">
          {stale ? 'Could not refresh Zoomigo' : 'Could not load Zoomigo'}
        </p>
        <p className="mt-1 text-sm text-[#526078]">
          {stale
            ? 'You’re viewing the last loaded details. Try again for the latest information.'
            : 'Check your connection and try again.'}
        </p>
      </div>
      <button
        type="button"
        className="min-h-11 shrink-0 rounded-xl bg-[#202A44] px-4 text-sm font-bold text-white hover:bg-[#6C4BD3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C4BD3] disabled:opacity-70"
        disabled={retrying}
        onClick={onRetry}
      >
        {retrying ? 'Retrying…' : 'Try again'}
      </button>
    </div>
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
      <Card className="mt-5 max-w-3xl">
        <CardHeading
          title="Password & security"
          subtitle="Confirm your current password before choosing a new one. Other signed-in sessions will be closed."
        />
        <ChangePasswordForm notify={notify} />
      </Card>
    </>
  );
}

function ChangePasswordForm({ notify }: { notify: (message: string) => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (
    event: React.SyntheticEvent<HTMLFormElement, SubmitEvent>,
  ) => {
    event.preventDefault();
    setError('');
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const currentPassword = getFormText(form, 'currentPassword');
    const newPassword = getFormText(form, 'newPassword');
    const confirmPassword = getFormText(form, 'confirmPassword');
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? 'Your password could not be changed.');
        return;
      }
      formElement.reset();
      notify('Password changed. Other signed-in sessions were closed.');
    } catch {
      setError('Unable to connect. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <PasswordField
          label="Current password"
          name="currentPassword"
          autoComplete="current-password"
          minLength={1}
        />
        <span aria-hidden="true" className="hidden sm:block" />
        <PasswordField
          label="New password"
          name="newPassword"
          autoComplete="new-password"
        />
        <PasswordField
          label="Confirm new password"
          name="confirmPassword"
          autoComplete="new-password"
        />
      </div>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        Use at least 10 characters with at least one letter and one number.
      </p>
      <InlineAuthError message={error} />
      <button
        type="submit"
        disabled={saving}
        className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-base font-bold text-primary-foreground shadow-sm transition-colors hover:bg-[#1b4929] active:bg-[#143b21] disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto sm:min-w-52"
      >
        <ShieldCheck aria-hidden="true" className="size-5" />
        {saving ? 'Changing securely…' : 'Change password'}
      </button>
    </form>
  );
}

function Header({
  unread,
  sidebarExpanded,
  onHome,
  onNotifications,
  onMenu,
  menuOpen,
  menuButton,
}: {
  unread: number;
  sidebarExpanded: boolean;
  onHome: () => void;
  onNotifications: () => void;
  onMenu: () => void;
  menuOpen: boolean;
  menuButton: React.Ref<HTMLButtonElement>;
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
      inert={menuOpen}
      className={`floating-navbar fixed left-3 right-3 top-4 z-40 rounded-full border border-white/80 bg-white/65 shadow-[0_14px_40px_rgba(32,42,68,.14)] backdrop-blur-2xl transition-[transform,opacity,left] duration-300 sm:left-5 sm:right-5 lg:right-5 ${sidebarExpanded ? 'lg:left-[284px]' : 'lg:left-[92px]'} ${hidden ? 'navbar-hidden' : ''}`}
    >
      <div className="grid h-16 w-full grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 px-3 sm:px-4 lg:grid-cols-[minmax(0,1fr)_44px] lg:px-6">
        <button
          ref={menuButton}
          type="button"
          aria-label="Open menu"
          aria-controls="role-sidebar"
          aria-expanded={menuOpen}
          onClick={onMenu}
          className="icon-button lg:hidden"
        >
          <Menu className="size-5" />
        </button>
        <button
          type="button"
          onClick={onHome}
          aria-label="Go to Zoomigo home"
          className="flex min-w-0 justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C4BD3] focus-visible:ring-offset-2 lg:justify-self-start"
        >
          <ZoomigoLogo className="w-28 sm:w-36 lg:w-40" />
        </button>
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

type UtilityRailItem = {
  key: string;
  title: string;
  subtitle: string;
  meta: string;
  time?: string;
};

const dublinDateKey = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Dublin',
  }).format(new Date());

const dublinDateTime = (value: number | Date = Date.now()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Dublin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
  };
};

const isUpcomingTripLeg = (
  trip: Trip,
  leg: 'school' | 'home',
  current: ReturnType<typeof dublinDateTime>,
) => {
  const pickupTime =
    leg === 'school' ? trip.time : trip.returnTime || trip.time;
  return Boolean(
    trip.serviceDate &&
    (trip.serviceDate > current.date ||
      (trip.serviceDate === current.date && pickupTime > current.time)),
  );
};

const isPastOrCurrentTripTime = (
  serviceDate: string | undefined,
  pickupTime: string,
  current: ReturnType<typeof dublinDateTime>,
) =>
  Boolean(
    serviceDate &&
    (serviceDate < current.date ||
      (serviceDate === current.date && pickupTime <= current.time)),
  );

const canCancelTrip = (
  trip: Trip,
  current: ReturnType<typeof dublinDateTime> = dublinDateTime(),
) => {
  const statuses = [
    trip.direction !== 'home' ? trip.schoolStatus : undefined,
    trip.direction !== 'school' ? trip.homeStatus : undefined,
  ].filter(Boolean);
  if (
    statuses.some((status) =>
      ['accepted', 'completed', 'unattended', 'cancelled'].includes(
        status ?? '',
      ),
    )
  )
    return false;
  const firstPickupTime =
    trip.direction === 'home' ? trip.returnTime || trip.time : trip.time;
  return !isPastOrCurrentTripTime(trip.serviceDate, firstPickupTime, current);
};

function buildUtilityRailItems(role: Role, trips: Trip[]): UtilityRailItem[] {
  const today = dublinDateKey();

  if (role === 'driver') {
    return trips
      .flatMap((trip) => {
        if (trip.serviceDate !== today) return [];
        const items: UtilityRailItem[] = [];
        if (trip.schoolMine && trip.schoolStatus === 'accepted') {
          items.push({
            key: `${trip.id}-school`,
            title: trip.children.join(' & '),
            subtitle: `To school · ${trip.school}`,
            meta: `${trip.address}, ${trip.eircode}`,
            time: trip.time,
          });
        }
        if (trip.homeMine && trip.homeStatus === 'accepted') {
          items.push({
            key: `${trip.id}-home`,
            title: trip.children.join(' & '),
            subtitle: `From school · ${trip.school}`,
            meta: `${trip.address}, ${trip.eircode}`,
            time: trip.returnTime || trip.time,
          });
        }
        return items;
      })
      .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  }

  if (role === 'parent') {
    return trips
      .filter(
        (trip) =>
          Boolean(trip.serviceDate && trip.serviceDate >= today) &&
          !['completed', 'unattended'].includes(trip.status),
      )
      .sort((a, b) =>
        `${a.serviceDate ?? ''}-${a.time}`.localeCompare(
          `${b.serviceDate ?? ''}-${b.time}`,
        ),
      )
      .slice(0, 3)
      .map((trip) => ({
        key: String(trip.id),
        title: trip.children.join(' & '),
        subtitle: `${formatTripDate(trip.serviceDate)} · ${directionStyle[trip.direction].label}`,
        meta:
          trip.direction === 'both'
            ? `${trip.schoolDriver || 'School driver pending'} · ${trip.homeDriver || 'Home driver pending'}`
            : trip.driver || 'Driver pending',
        time:
          trip.direction === 'home' ? trip.returnTime || trip.time : trip.time,
      }));
  }

  return trips
    .filter(
      (trip) =>
        trip.schoolStatus === 'awaiting' || trip.homeStatus === 'awaiting',
    )
    .sort((a, b) =>
      `${a.serviceDate ?? ''}-${a.time}`.localeCompare(
        `${b.serviceDate ?? ''}-${b.time}`,
      ),
    )
    .slice(0, 4)
    .map((trip) => ({
      key: String(trip.id),
      title: trip.children.join(' & '),
      subtitle: `${trip.parent} · ${formatTripDate(trip.serviceDate)}`,
      meta: [
        trip.schoolStatus === 'awaiting' ? 'To school pending' : '',
        trip.homeStatus === 'awaiting' ? 'To home pending' : '',
      ]
        .filter(Boolean)
        .join(' · '),
      time: trip.time,
    }));
}

function RightUtilityRail({
  role,
  items,
}: {
  role: Role;
  items: UtilityRailItem[];
}) {
  if (!items.length) return null;
  const heading =
    role === 'driver'
      ? "Today's children"
      : role === 'parent'
        ? 'Upcoming bookings'
        : 'Needs attention';

  return (
    <aside
      aria-label={heading}
      className="fixed bottom-8 right-4 top-28 z-20 hidden w-[clamp(190px,16vw,210px)] flex-col xl:flex"
    >
      <section className="utility-glass max-h-full overflow-y-auto rounded-2xl border border-white/75 p-3">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-heading text-base font-bold text-[#202A44]">
            {heading}
          </h2>
          <span
            role="status"
            aria-atomic="true"
            className="grid min-w-7 place-items-center rounded-full bg-[#FFE66D] px-2 py-1 text-xs font-black text-[#202A44]"
          >
            {items.length}
          </span>
        </div>
        <div className="space-y-2">
          {items.map((item) => (
            <article
              key={item.key}
              className="rounded-xl border border-white/80 bg-white/70 p-3 text-[#202A44]"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 text-sm font-extrabold leading-5">
                  {item.title}
                </p>
                {item.time && (
                  <span className="shrink-0 rounded-lg bg-[#fff1bd] px-2 py-1 text-xs font-black">
                    {formatClockTime(item.time)}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs font-bold leading-5 text-[#6C4BD3]">
                {item.subtitle}
              </p>
              <p className="text-wrap-safe mt-1 text-xs leading-5 text-[#526078]">
                {item.meta}
              </p>
            </article>
          ))}
        </div>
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
  collapsed,
  onCollapsedChange,
}: {
  role: Role;
  name: string;
  open: boolean;
  onClose: () => void;
  activeSection: string;
  onNavigate: (section: string) => void;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const desktop = window.matchMedia('(min-width: 1024px)');
    function handleMenuKeys(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const buttons = closeButton.current
        ?.closest('aside')
        ?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
      const visibleButtons = Array.from(buttons ?? []).filter(
        (button) => button.getClientRects().length > 0,
      );
      const first = visibleButtons[0];
      const last = visibleButtons.at(-1);
      if (event.shiftKey && document.activeElement === first && last) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last && first) {
        event.preventDefault();
        first.focus();
      }
    }
    function closeOnResize() {
      if (desktop.matches) onClose();
    }
    window.addEventListener('keydown', handleMenuKeys);
    desktop.addEventListener('change', closeOnResize);
    return () => {
      window.removeEventListener('keydown', handleMenuKeys);
      desktop.removeEventListener('change', closeOnResize);
    };
  }, [onClose, open]);
  const menus = {
    parent: [
      {
        title: 'Parent role',
        items: [
          ['Booking', 'parent-booking', CalendarPlus],
          ['Kids details', 'parent-children', GraduationCap],
          ['Fees & payments', 'parent-payments', WalletCards],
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
          ['Booking', 'parent-booking', CalendarPlus],
          ['Kids details', 'parent-children', GraduationCap],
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
          ['Dashboard', 'admin-dashboard', LayoutDashboard],
          ['Schools & fares', 'admin-schools', School],
          ['Accounts & students', 'admin-accounts', Users],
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
          ['Booking', 'parent-booking', CalendarPlus],
          ['Kids details', 'parent-children', GraduationCap],
        ],
      },
      { title: 'Account', items: [['Personal account', 'account', Settings]] },
    ],
  } as const;
  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/20 lg:hidden ${open ? 'block' : 'hidden'}`}
      />
      <aside
        id="role-sidebar"
        aria-label="Main menu"
        role={open ? 'dialog' : undefined}
        aria-modal={open || undefined}
        className={`${open ? 'visible translate-x-0' : 'invisible -translate-x-full lg:visible'} ${collapsed ? 'lg:w-[72px]' : 'lg:w-[264px]'} glass-sidebar fixed inset-y-0 left-0 z-50 flex w-[min(292px,90vw)] flex-col overflow-x-hidden overflow-y-auto border-r border-white/25 bg-[#202A44]/88 px-4 pb-6 pt-20 text-white shadow-2xl backdrop-blur-2xl motion-safe:transition-[transform,width] duration-200 lg:bottom-0 lg:top-0 lg:z-50 lg:h-dvh lg:translate-x-0 lg:overflow-visible lg:px-3 lg:pt-16`}
      >
        <button
          ref={closeButton}
          type="button"
          onClick={onClose}
          aria-label="Close menu"
          className="absolute right-3 top-3 z-10 grid size-11 place-items-center rounded-xl border border-white/70 bg-white text-[#202A44] shadow-md lg:hidden"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
        <button
          type="button"
          onClick={() => onCollapsedChange(!collapsed)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-pressed={collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute left-3 top-3 hidden size-9 place-items-center rounded-lg border border-transparent bg-transparent text-white transition-colors hover:bg-white/15 focus-visible:bg-white/15 lg:grid"
        >
          <PanelLeft aria-hidden="true" className="size-[18px]" />
        </button>
        <div
          className={`mb-6 rounded-2xl border border-white/20 bg-white/10 p-3 text-white shadow-sm backdrop-blur-xl ${collapsed ? 'lg:p-1.5' : ''}`}
        >
          <div
            className={`flex items-center gap-3 ${collapsed ? 'lg:justify-center' : ''}`}
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#FFE66D] text-sm font-black text-[#202A44]">
              {name
                .split(' ')
                .map((part) => part[0])
                .join('')
                .slice(0, 2)}
            </span>
            <div className={`min-w-0 ${collapsed ? 'lg:hidden' : ''}`}>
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
              <p
                className={`mb-2 px-3 text-[11px] font-black uppercase tracking-[.16em] text-[#FFE66D] ${collapsed ? 'lg:hidden' : ''}`}
              >
                {group.title}
              </p>
              <div className="space-y-1.5">
                {group.items.map(([label, section, Icon]) => (
                  <button
                    key={section}
                    data-active={
                      activeSection === section ||
                      (section === 'admin-dashboard' &&
                        activeSection === 'dashboard')
                    }
                    aria-label={label}
                    onClick={() => {
                      onNavigate(section);
                      if (open) onClose();
                    }}
                    className={`group/sidebar-item relative z-0 flex min-h-11 w-full items-center gap-3 whitespace-nowrap rounded-xl px-3 text-sm font-bold lg:px-[15px] ${collapsed ? 'collapsed-sidebar-item lg:w-12 lg:overflow-hidden' : 'transition-colors'} ${activeSection === section || (section === 'admin-dashboard' && activeSection === 'dashboard') ? 'bg-white/90 text-[#202A44] shadow-md' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}
                  >
                    <Icon aria-hidden="true" className="size-[18px] shrink-0" />
                    <span
                      className={
                        collapsed
                          ? 'lg:translate-x-2 lg:opacity-0 lg:transition-[transform,opacity] lg:duration-200 lg:ease-out lg:group-hover/sidebar-item:translate-x-0 lg:group-hover/sidebar-item:opacity-100 lg:group-focus-visible/sidebar-item:translate-x-0 lg:group-focus-visible/sidebar-item:opacity-100'
                          : ''
                      }
                    >
                      {label}
                    </span>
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
          aria-label="Sign out"
          className={`group/sidebar-item relative z-0 mt-auto flex min-h-11 w-full items-center gap-3 whitespace-nowrap rounded-xl border border-white/20 bg-white/10 px-3 text-sm font-bold text-white hover:bg-white/20 lg:px-[15px] ${collapsed ? 'collapsed-sidebar-item lg:w-12 lg:justify-start lg:overflow-hidden' : 'justify-center transition-colors'}`}
        >
          <LogOut aria-hidden="true" className="size-[18px] shrink-0" />
          <span
            className={
              collapsed
                ? 'lg:translate-x-2 lg:opacity-0 lg:transition-[transform,opacity] lg:duration-200 lg:ease-out lg:group-hover/sidebar-item:translate-x-0 lg:group-hover/sidebar-item:opacity-100 lg:group-focus-visible/sidebar-item:translate-x-0 lg:group-focus-visible/sidebar-item:opacity-100'
                : ''
            }
          >
            Sign out
          </span>
        </button>
      </aside>
    </>
  );
}

function TomorrowCard({
  accountRole,
  trip,
  passengerCount,
}: {
  accountRole: Role;
  trip: Trip;
  passengerCount?: number;
}) {
  const passengers = passengerCount ?? trip.children.length;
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
              ? `${passengers} ${passengers === 1 ? 'passenger' : 'passengers'} ready for your morning route.`
              : 'Two happy passengers, one easy morning.'}
          </h2>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#e5f2dc]">
            <span className="flex items-center gap-1.5">
              <Clock3 className="size-4" />
              {formatClockTime(trip.time)} pickup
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
  schools,
  session,
  onSaved,
  notify,
}: {
  children: ChildProfile[];
  schools: Catalog['schools'];
  session: Session;
  onSaved: () => Promise<void>;
  notify: (message: string) => void;
}) {
  const { confirmAction, confirmationDialog } = useConfirmationDialog();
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

  const removeStudent = async (child: ChildProfile) => {
    if (
      !(await confirmAction({
        title: 'Remove this child profile?',
        message: `Remove ${child.fullName}'s profile? Historical trips and payments will be kept.`,
        confirmLabel: 'Remove child',
      }))
    )
      return;
    const response = await fetch('/api/children', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ childId: child.id }),
    });
    if (!response.ok)
      return notify(
        ((await response.json()) as { error?: string }).error ??
          'This child profile could not be removed.',
      );
    if (editingChild?.id === child.id) closeForm();
    await onSaved();
    notify('Child profile removed. Historical records were kept.');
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
            <Field label="Date of birth *">
              <DateInputWithWeekday
                max={new Date().toISOString().slice(0, 10)}
                defaultValue={editingChild?.dateOfBirth ?? ''}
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
              <p className="font-heading text-lg font-bold">School</p>
              <p className="mt-1 text-sm text-muted-foreground">
                The administrator manages school addresses, hours and fares.
              </p>
            </div>
            <div className="md:col-span-2">
              <Field label="School name *">
                <select
                  name="schoolId"
                  required
                  defaultValue={editingChild?.schoolId ?? schools[0]?.id ?? ''}
                  className="form-control"
                >
                  <option value="" disabled>
                    Select a school
                  </option>
                  {schools.map((school) => (
                    <option key={school.id} value={school.id}>
                      {school.name}
                    </option>
                  ))}
                </select>
              </Field>
              {!schools.length && (
                <p className="mt-2 rounded-xl bg-[#fff1ed] p-3 text-sm text-[#8f3f32]">
                  No school is available yet. Ask the administrator to add it
                  first.
                </p>
              )}
            </div>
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
                    {child.gender} ·{' '}
                    {ageFromDateOfBirth(child.dateOfBirth) ?? child.age ?? '—'}{' '}
                    years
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
                    {formatClockTime(child.schoolOpensAt)}–
                    {formatClockTime(child.schoolClosesAt)}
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
                  <p className="mt-1 text-xs text-muted-foreground">
                    Date of birth:{' '}
                    {child.dateOfBirth
                      ? formatTripDate(child.dateOfBirth)
                      : 'Not added'}
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-2 border-t border-[#dfe4eb] px-4 py-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => openEditStudent(child)}
                  className="action-btn w-full justify-center border border-[#c9d2df] bg-white text-[#202A44] sm:w-auto"
                >
                  <Pencil className="size-4" /> Edit student details
                </button>
                <button
                  type="button"
                  onClick={() => void removeStudent(child)}
                  className="action-btn w-full justify-center border border-[#e6a79e] bg-white text-[#a43f30] sm:w-auto"
                >
                  <Trash2 className="size-4" aria-hidden="true" /> Remove child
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
      {confirmationDialog}
    </>
  );
}

function UnifiedFeesDashboard({
  role,
  parentData,
  driverData,
  adminData,
  onSaved,
  notify,
}: {
  role: Role;
  parentData: FeeData;
  driverData: FeeData;
  adminData: FeeData;
  onSaved: () => Promise<void>;
  notify: (message: string) => void;
}) {
  const [view, setView] = useState<'parent' | 'driver' | 'overview'>(
    role === 'admin' ? 'overview' : role === 'driver' ? 'driver' : 'parent',
  );
  const [balanceAccount, setBalanceAccount] = useState<{
    parentId: number;
    driverId: number;
    driverName: string;
  } | null>(null);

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
        className="mb-4 flex w-full flex-wrap rounded-2xl border border-white/70 bg-white/65 p-1.5 backdrop-blur-xl sm:w-fit"
        role="tablist"
        aria-label="Fees and payments view"
      >
        {role === 'admin' && (
          <button
            type="button"
            role="tab"
            aria-selected={view === 'overview'}
            onClick={() => setView('overview')}
            className={`min-h-11 flex-1 rounded-xl px-4 text-sm font-extrabold transition sm:flex-none ${view === 'overview' ? 'bg-[#202A44] text-white' : 'text-[#202A44] hover:bg-white/70'}`}
          >
            All balances
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={view === 'driver'}
          onClick={() => {
            setBalanceAccount(null);
            setView('driver');
          }}
          className={`min-h-11 rounded-xl px-4 text-sm font-extrabold transition ${view === 'driver' ? 'bg-[#202A44] text-white' : 'text-[#202A44] hover:bg-white/70'}`}
        >
          {role === 'admin' ? 'Owed to me' : 'Driver collections'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'parent'}
          onClick={() => setView('parent')}
          className={`min-h-11 rounded-xl px-4 text-sm font-extrabold transition ${view === 'parent' ? 'bg-[#202A44] text-white' : 'text-[#202A44] hover:bg-white/70'}`}
        >
          My family fees
        </button>
      </div>
      {view === 'overview' ? (
        <AdminBalanceOverview
          data={adminData}
          onOpen={(account) => {
            setBalanceAccount(account);
            setView('driver');
          }}
        />
      ) : view === 'driver' && balanceAccount ? (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white/90 px-4 py-3">
            <p className="text-sm font-bold">
              Driver account: {balanceAccount.driverName}
            </p>
            <button
              type="button"
              onClick={() => setBalanceAccount(null)}
              className="action-btn border bg-white"
            >
              My collections
            </button>
          </div>
          <FeesDashboard
            key={`balance-${balanceAccount.parentId}-${balanceAccount.driverId}`}
            data={{
              fees: adminData.fees.filter(
                (fee) => Number(fee.driverId) === balanceAccount.driverId,
              ),
              payments: adminData.payments.filter(
                (payment) =>
                  Number(payment.driverId) === balanceAccount.driverId,
              ),
            }}
            mode="admin"
            initialParentId={balanceAccount.parentId}
            onSaved={onSaved}
            notify={notify}
          />
        </>
      ) : (
        <FeesDashboard
          key={view}
          data={view === 'driver' ? driverData : parentData}
          mode={view}
          onSaved={onSaved}
          notify={notify}
        />
      )}
    </>
  );
}

function AdminBalanceOverview({
  data,
  onOpen,
}: {
  data: FeeData;
  onOpen: (account: {
    parentId: number;
    driverId: number;
    driverName: string;
  }) => void;
}) {
  const balances = Array.from(
    data.fees
      .filter(
        (fee) => fee.status !== 'void' && fee.status !== 'awaiting_approval',
      )
      .reduce((groups, fee) => {
        const key = `${fee.parentId}:${fee.driverId ?? 'pending'}`;
        const current = groups.get(key) ?? {
          key,
          parentId: Number(fee.parentId),
          driverId: Number(fee.driverId),
          parentName: fee.parentName,
          driverName: fee.driverName || 'Awaiting driver approval',
          trips: 0,
          charged: 0,
          paid: 0,
          due: 0,
        };
        current.trips += 1;
        current.charged += Number(fee.amount);
        current.paid += Number(fee.paid);
        current.due += Number(fee.balance);
        groups.set(key, current);
        return groups;
      }, new Map<string, { key: string; parentId: number; driverId: number; parentName: string; driverName: string; trips: number; charged: number; paid: number; due: number }>())
      .values(),
  ).sort((first, second) => second.due - first.due);
  const outstanding = balances.reduce((sum, balance) => sum + balance.due, 0);

  return (
    <>
      <PageTitle
        eyebrow="Admin role"
        title="Parent-to-driver balances"
        subtitle="A clear account-by-account view of who must pay each driver."
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <Stat
          label="Total outstanding"
          value={euro.format(outstanding)}
          icon={WalletCards}
          tone="orange"
        />
        <Stat
          label="Parent–driver accounts"
          value={String(balances.length)}
          icon={Users}
          tone="blue"
        />
      </div>
      <Card>
        <CardHeading
          title="Outstanding by parent and driver"
          subtitle="Only driver-approved trip directions are included."
          badge={`${balances.filter((balance) => balance.due > 0).length} pending`}
        />
        <div className="mt-4 space-y-3">
          {balances.map((balance) => (
            <article
              key={balance.key}
              className="relative overflow-hidden rounded-2xl border border-[#e0d8ef] bg-white/82 shadow-[0_8px_24px_rgba(32,42,68,.07)] focus-within:ring-2 focus-within:ring-[#6C4BD3]"
            >
              {balance.driverId > 0 && (
                <button
                  type="button"
                  className="absolute inset-0 z-10 rounded-2xl hover:bg-[#202A44]/5"
                  onClick={() => onOpen(balance)}
                  aria-label={`View trips and payments for ${balance.parentName} and ${balance.driverName}`}
                />
              )}
              <div className="bg-[#6C4BD3] px-4 py-3 text-white">
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2 text-xs font-black uppercase tracking-[.1em] text-white/90">
                    <span>Parent → Driver</span>
                    {balance.driverId > 0 && (
                      <ChevronRight
                        className="size-4 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <p className="mt-1 text-wrap-safe font-heading text-base font-black text-white">
                    {balance.parentName}{' '}
                    <span className="text-[#FFE66D]">→</span>{' '}
                    {balance.driverName}
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">
                    {balance.trips} approved{' '}
                    {balance.trips === 1 ? 'trip' : 'trips'} ·{' '}
                    {euro.format(balance.charged)} charged ·{' '}
                    {euro.format(balance.paid)} received
                  </p>
                </div>
                <div className="rounded-xl bg-[#fff1e9] px-4 py-2 text-left sm:text-right">
                  <p className="text-[11px] font-black uppercase text-[#a14a27]">
                    Pending
                  </p>
                  <p className="font-heading text-xl font-black text-[#FF6B2C]">
                    {euro.format(balance.due)}
                  </p>
                </div>
              </div>
            </article>
          ))}
          {!balances.length && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Approved trip balances will appear here.
            </p>
          )}
        </div>
      </Card>
    </>
  );
}

function FeesDashboard({
  data,
  mode,
  onSaved,
  notify,
  initialParentId,
}: {
  data: FeeData;
  mode: 'parent' | 'driver' | 'admin';
  onSaved: () => Promise<void>;
  notify: (message: string) => void;
  initialParentId?: number;
}) {
  const { confirmAction, confirmationDialog } = useConfirmationDialog();
  const [receiptAccountKey, setReceiptAccountKey] = useState('');
  const [receiptAmount, setReceiptAmount] = useState('');
  const [selectedDriverKey, setSelectedDriverKey] = useState('');
  const [selectedParentKey, setSelectedParentKey] = useState(
    initialParentId ? `parent-${initialParentId}` : '',
  );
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
  const selectedDriver = byDriver.find(
    (record) => record.id === selectedDriverKey,
  );
  const selectedDriverId = selectedDriverKey.startsWith('driver-')
    ? Number(selectedDriverKey.replace('driver-', ''))
    : 0;
  const selectedParent = byParent.find(
    (record) => record.id === selectedParentKey,
  );
  const selectedParentId = selectedParentKey.startsWith('parent-')
    ? Number(selectedParentKey.replace('parent-', ''))
    : 0;
  const displayedFees = data.fees.filter((fee) => {
    const matchesDriver =
      mode === 'driver' ||
      !selectedDriverId ||
      Number(fee.driverId) === selectedDriverId;
    const matchesParent =
      mode === 'parent' ||
      !selectedParentId ||
      Number(fee.parentId) === selectedParentId;
    return matchesDriver && matchesParent;
  });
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
  const displayedReceivableAccounts = selectedParentId
    ? receivableAccounts.filter(
        (account) => Number(account.parentId) === selectedParentId,
      )
    : receivableAccounts;
  const selectedReceiptAccount =
    displayedReceivableAccounts.find(
      (account) => account.key === receiptAccountKey,
    ) ?? displayedReceivableAccounts[0];
  const paymentReceipts = Array.from(
    data.payments
      .filter((payment) => {
        const matchesDriver =
          mode === 'driver' ||
          !selectedDriverId ||
          Number(payment.driverId) === selectedDriverId;
        const matchesParent =
          mode === 'parent' ||
          !selectedParentId ||
          Number(payment.parentId) === selectedParentId;
        return matchesDriver && matchesParent;
      })
      .reduce((receipts, payment) => {
        const key = `${payment.receivedAt}:${payment.parentName}:${payment.driverId ?? payment.driverName}`;
        const current = receipts.get(key) ?? {
          key,
          receivedAt: payment.receivedAt,
          parentName: payment.parentName,
          driverName: payment.driverName,
          driverId: payment.driverId,
          amount: 0,
          allocations: 0,
        };
        current.amount += Number(payment.amount);
        current.allocations += 1;
        receipts.set(key, current);
        return receipts;
      }, new Map<string, { key: string; receivedAt: number; parentName: string; driverName: string; driverId?: number | null; amount: number; allocations: number }>())
      .values(),
  ).sort((first, second) => second.receivedAt - first.receivedAt);

  const RelatedBalances = ({
    title,
    records,
    dueOnly = false,
    selectedId,
    onSelect,
  }: {
    title: string;
    records: RelatedFeeTotal[];
    dueOnly?: boolean;
    selectedId?: string;
    onSelect?: (record: RelatedFeeTotal) => void;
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
            <button
              type="button"
              key={record.id}
              disabled={!onSelect}
              aria-pressed={onSelect ? selectedId === record.id : undefined}
              onClick={() => onSelect?.(record)}
              className={`min-h-14 w-full rounded-2xl border p-3.5 text-left transition-colors ${selectedId === record.id ? 'border-[#6C4BD3] bg-[#f0edff] ring-2 ring-[#6C4BD3]/20' : 'border-[#e8dfc9] bg-white/65'} ${onSelect ? 'hover:border-[#6C4BD3]/60 hover:bg-white/90' : 'cursor-default'}`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-wrap-safe text-sm font-black text-[#202A44]">
                    {record.name}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {record.trips} {record.trips === 1 ? 'trip' : 'trips'}
                  </p>
                </div>
                {onSelect && (
                  <ChevronRight
                    aria-hidden="true"
                    className={`size-5 shrink-0 text-[#6C4BD3] transition-transform ${selectedId === record.id ? 'rotate-90' : ''}`}
                  />
                )}
              </div>
              <div
                className={`mt-3 grid gap-2 border-t border-[#e8dfc9] pt-3 ${dueOnly ? 'grid-cols-1' : 'grid-cols-3'}`}
              >
                {!dueOnly && (
                  <>
                    <div className="min-w-0 rounded-xl bg-white/65 px-2.5 py-2">
                      <span className="block text-[10px] font-black uppercase tracking-wide text-muted-foreground">
                        Charged
                      </span>
                      <strong className="mt-1 block whitespace-nowrap text-[13px] text-[#202A44] sm:text-sm">
                        {euro.format(record.charged)}
                      </strong>
                    </div>
                    <div className="min-w-0 rounded-xl bg-[#edf7e7] px-2.5 py-2">
                      <span className="block text-[10px] font-black uppercase tracking-wide text-[#52714d]">
                        Paid
                      </span>
                      <strong className="mt-1 block whitespace-nowrap text-[13px] text-[#2f6d3a] sm:text-sm">
                        {euro.format(record.paid)}
                      </strong>
                    </div>
                  </>
                )}
                <div className="min-w-0 rounded-xl bg-[#fff1e9] px-2.5 py-2">
                  <span className="block text-[10px] font-black uppercase tracking-wide text-[#a14a27]">
                    Due
                  </span>
                  <strong className="mt-1 block whitespace-nowrap text-[13px] text-[#FF6B2C] sm:text-sm">
                    {euro.format(record.due)}
                  </strong>
                </div>
              </div>
            </button>
          ))
        ) : (
          <p className="py-5 text-center text-sm text-muted-foreground">
            Approved trip totals will appear here.
          </p>
        )}
      </div>
    </Card>
  );

  const recordReceipt = async (
    event: React.SyntheticEvent<HTMLFormElement, SubmitEvent>,
  ) => {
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

  const voidFee = async (fee: FeeRecord) => {
    if (
      !(await confirmAction({
        title: 'Void this trip fee?',
        message: `Void the ${euro.format(fee.amount)} fee for ${fee.childName}? Use this only when the accepted trip was not run.`,
        confirmLabel: 'Void fee',
      }))
    )
      return;
    const response = await fetch('/api/fees', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'void', feeId: fee.id }),
    });
    if (!response.ok)
      return notify(
        ((await response.json()) as { error?: string }).error ??
          'This trip fee could not be voided.',
      );
    await onSaved();
    notify(`${euro.format(fee.amount)} fee voided. The balance was updated.`);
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
            selectedId={selectedDriverKey}
            onSelect={(record) =>
              setSelectedDriverKey((current) =>
                current === record.id ? '' : record.id,
              )
            }
          />
        )}
        {(mode === 'driver' || mode === 'admin') && (
          <RelatedBalances
            title="Totals by parent"
            records={byParent}
            selectedId={selectedParentKey}
            onSelect={(record) => {
              const nextParentKey =
                selectedParentKey === record.id ? '' : record.id;
              setSelectedParentKey(nextParentKey);
              if (!nextParentKey) {
                setReceiptAccountKey('');
                return;
              }
              const parentId = Number(record.id.replace('parent-', ''));
              const matchingAccount = receivableAccounts.find(
                (account) => Number(account.parentId) === parentId,
              );
              setReceiptAccountKey(matchingAccount?.key ?? '');
            }}
          />
        )}
      </div>
      {(selectedDriver || selectedParent) && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#6C4BD3]/30 bg-[#f0edff]/85 px-4 py-3 text-sm text-[#41358f] backdrop-blur-xl">
          <p className="font-bold">
            Showing trips and payments for{' '}
            {(selectedDriver || selectedParent)?.name}
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedDriverKey('');
              setSelectedParentKey('');
              setReceiptAccountKey('');
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-3 font-black text-[#202A44]"
          >
            <X aria-hidden="true" className="size-4" /> Clear filter
          </button>
        </div>
      )}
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
                disabled={!displayedReceivableAccounts.length}
                onChange={(event) => setReceiptAccountKey(event.target.value)}
                className="form-control"
              >
                {!displayedReceivableAccounts.length && (
                  <option value="">No outstanding balances</option>
                )}
                {displayedReceivableAccounts.map((account) => (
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
          title={
            selectedDriver
              ? `Trips with ${selectedDriver.name}`
              : selectedParent
                ? `Trips for ${selectedParent.name}`
                : mode === 'parent'
                  ? 'My trip fees'
                  : 'Parent balances'
          }
          subtitle="One fee is created for each driver-approved trip direction."
          badge={`${displayedFees.length} records`}
        />
        <div className="mt-4 space-y-3">
          {displayedFees.length ? (
            displayedFees.map((fee) => (
              <div
                key={fee.id}
                className="overflow-hidden rounded-2xl border border-[#d6dce7] bg-white/85 shadow-[0_8px_24px_rgba(32,42,68,.07)]"
              >
                <div className="flex flex-col lg:flex-row lg:items-stretch">
                  <div className="min-w-0 flex-1 bg-[#202A44] p-3 text-white">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-white">{fee.childName}</strong>
                      <DirectionBadge direction={fee.direction} />
                      <span className="rounded-full bg-white/90 px-2 py-1 text-xs font-bold capitalize text-[#202A44]">
                        {fee.status.replaceAll('_', ' ')}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-white/70">
                      {formatTripDate(fee.serviceDate)} ·{' '}
                      {formatClockTime(fee.pickupTime)} · {fee.schoolName}
                    </p>
                    <p className="mt-1 text-xs font-bold text-white/85">
                      {mode !== 'parent' ? `Parent: ${fee.parentName} · ` : ''}
                      Driver: {fee.driverName || 'Awaiting approval'}
                    </p>
                  </div>
                  <div
                    className={`grid w-full gap-2 p-3 text-left text-xs lg:w-auto lg:min-w-[250px] lg:items-center lg:gap-3 lg:text-right ${mode === 'parent' ? 'grid-cols-1' : 'grid-cols-3'}`}
                  >
                    <div className="min-w-0 rounded-xl bg-white/70 p-2 lg:bg-transparent lg:p-0">
                      <span className="block text-[10px] font-black uppercase tracking-wide text-muted-foreground lg:text-xs lg:font-normal lg:normal-case lg:tracking-normal">
                        Fee
                      </span>
                      <p className="whitespace-nowrap font-black">
                        {euro.format(fee.amount)}
                      </p>
                    </div>
                    {mode !== 'parent' && (
                      <>
                        <div className="min-w-0 rounded-xl bg-[#edf7e7] p-2 lg:bg-transparent lg:p-0">
                          <span className="block text-[10px] font-black uppercase tracking-wide text-[#52714d] lg:text-xs lg:font-normal lg:normal-case lg:tracking-normal lg:text-muted-foreground">
                            Paid
                          </span>
                          <p className="whitespace-nowrap font-black text-[#2f6d3a]">
                            {euro.format(fee.paid)}
                          </p>
                        </div>
                        <div className="min-w-0 rounded-xl bg-[#fff1e9] p-2 lg:bg-transparent lg:p-0">
                          <span className="block text-[10px] font-black uppercase tracking-wide text-[#a14a27] lg:text-xs lg:font-normal lg:normal-case lg:tracking-normal lg:text-muted-foreground">
                            Due
                          </span>
                          <p className="whitespace-nowrap font-black text-[#FF6B2C]">
                            {euro.format(fee.balance)}
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                {mode === 'driver' &&
                  fee.status === 'due' &&
                  fee.legStatus === 'accepted' &&
                  Number(fee.paid) === 0 &&
                  isPastOrCurrentTripTime(
                    fee.serviceDate,
                    fee.pickupTime,
                    dublinDateTime(),
                  ) && (
                    <div className="flex flex-col gap-2 border-t border-[#e6d9d4] bg-[#fff8f5] px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs font-bold text-[#7e4b3b]">
                        Confirmed trip not run? Void this fee to remove it from
                        the parent’s balance.
                      </p>
                      <button
                        type="button"
                        onClick={() => void voidFee(fee)}
                        className="action-btn shrink-0 border border-[#d98b76] bg-white text-[#9d3d2d]"
                      >
                        <AlertTriangle className="size-4" aria-hidden="true" />
                        Void trip fee
                      </button>
                    </div>
                  )}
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
          title={
            selectedDriver
              ? `Payments to ${selectedDriver.name}`
              : selectedParent
                ? `Payments from ${selectedParent.name}`
                : 'Payment history'
          }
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
                    {formatDateTime(payment.receivedAt)} · received by{' '}
                    {payment.driverName} · applied to {payment.allocations}{' '}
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
      {confirmationDialog}
    </>
  );
}

function ParentDashboard({
  trips,
  price,
  parentName,
  catalog,
  onBook,
  onCancel,
}: {
  trips: Trip[];
  price: number;
  parentName: string;
  catalog: Catalog;
  onBook: (trip: Trip, existingId?: number) => void;
  onCancel: (trip: Trip) => Promise<void>;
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
  const myTrips = trips.filter(
    (trip) =>
      trip.status !== 'cancelled' &&
      catalog.children.some((child) => trip.childIds.includes(child.id)),
  );
  const currentDublinTime = dublinDateTime();
  const upcomingTrips = myTrips.filter(
    (trip) =>
      (trip.direction !== 'home' &&
        !['completed', 'unattended', 'declined'].includes(
          trip.schoolStatus ?? '',
        ) &&
        isUpcomingTripLeg(trip, 'school', currentDublinTime)) ||
      (trip.direction !== 'school' &&
        !['completed', 'unattended', 'declined'].includes(
          trip.homeStatus ?? '',
        ) &&
        isUpcomingTripLeg(trip, 'home', currentDublinTime)),
  );
  const bookingDates = myTrips.reduce(
    (dates, trip) => {
      if (!trip.serviceDate) return dates;
      const [year, month, day] = trip.serviceDate.split('-').map(Number);
      if (!year || !month || !day) return dates;
      const date = new Date(year, month - 1, day);
      if (trip.status === 'accepted' || trip.status === 'completed') {
        dates.confirmed.push(date);
      } else if (trip.status === 'declined' || trip.status === 'unattended') {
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
  const selectedDateTrips = myTrips
    .filter((trip) => trip.serviceDate === serviceDate)
    .sort((first, second) => first.time.localeCompare(second.time));
  const bookedChildIds = new Set(
    myTrips
      .filter((trip) => trip.serviceDate === serviceDate)
      .flatMap((trip) => trip.childIds),
  );
  const eligibleChildren = catalog.children.filter(
    (child) => !bookedChildIds.has(child.id),
  );
  const selectableChildren =
    existingTrip && selectedChild ? [selectedChild] : eligibleChildren;
  const schoolLocked = Boolean(
    existingTrip &&
    ['accepted', 'completed'].includes(existingTrip.schoolStatus ?? ''),
  );
  const homeLocked = Boolean(
    existingTrip &&
    ['accepted', 'completed'].includes(existingTrip.homeStatus ?? ''),
  );
  const hasLockedLeg = schoolLocked || homeLocked;
  const schoolEditable = Boolean(
    existingTrip &&
    existingTrip.direction !== 'home' &&
    !schoolLocked &&
    !['unattended', 'cancelled'].includes(existingTrip.schoolStatus ?? '') &&
    isUpcomingTripLeg(existingTrip, 'school', currentDublinTime),
  );
  const homeEditable = Boolean(
    existingTrip &&
    existingTrip.direction !== 'school' &&
    !homeLocked &&
    !['unattended', 'cancelled'].includes(existingTrip.homeStatus ?? '') &&
    isUpcomingTripLeg(existingTrip, 'home', currentDublinTime),
  );
  const hasEditableLeg = schoolEditable || homeEditable;
  const canCancelExistingTrip = Boolean(
    existingTrip && canCancelTrip(existingTrip, currentDublinTime),
  );
  const selectedDateLabel = selectedDate
    ? dateFormatter.format(selectedDate)
    : 'Selected day';
  const tomorrowTrip = myTrips.find((trip) => {
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    const tomorrowKey = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    return (
      trip.serviceDate === tomorrowKey &&
      now.getHours() >= 16 &&
      !['completed', 'unattended'].includes(trip.status)
    );
  });

  const startAnotherBooking = () => {
    const nextChild = eligibleChildren[0];
    if (!nextChild) return;
    setSelectedChildId(nextChild.id);
    setDirection('both');
    setSchoolDriverId(undefined);
    setHomeDriverId(undefined);
    setEditing(true);
    setDirty(false);
  };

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
        shortDate: selectedDate ? dateFormatter.format(selectedDate) : '',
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
              selectedDate ? dateFormatter.format(selectedDate) : undefined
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
            className="zoomigo-calendar mx-auto mt-3 w-fit max-w-full p-0 [--cell-size:36px] sm:[--cell-size:38px]"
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
          {selectedDateTrips.length > 0 && (
            <section className="mb-4 rounded-2xl border border-[#d9d4e8] bg-white/65 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-black uppercase tracking-[.1em] text-[#6C4BD3]">
                    Bookings for this date
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Select a child to view that booking.
                  </p>
                </div>
                <span className="rounded-full bg-[#6C4BD3] px-2.5 py-1 text-xs font-black text-white">
                  {selectedDateTrips.length}{' '}
                  {selectedDateTrips.length === 1 ? 'booking' : 'bookings'}
                </span>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {selectedDateTrips.map((trip) => (
                  <button
                    key={trip.id}
                    type="button"
                    aria-pressed={existingTrip?.id === trip.id && !editing}
                    onClick={() => {
                      setSelectedChildId(trip.childIds[0]);
                      setEditing(false);
                    }}
                    className={`min-h-16 rounded-xl border px-3 py-2 text-left transition-colors ${existingTrip?.id === trip.id && !editing ? 'border-[#6C4BD3] bg-[#f0edff] ring-2 ring-[#6C4BD3]/15' : 'border-[#dfe4eb] bg-white hover:border-[#6C4BD3]/55'}`}
                  >
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-wrap-safe text-sm text-[#202A44]">
                        {trip.children.join(' & ')}
                      </strong>
                      <Status status={trip.status} />
                    </span>
                    <span className="mt-1 block text-xs font-bold text-muted-foreground">
                      {directionStyle[trip.direction].label} ·{' '}
                      {formatClockTime(
                        trip.direction === 'home'
                          ? trip.returnTime || trip.time
                          : trip.time,
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {existingTrip && !editing ? (
            <div>
              <p className="text-sm font-bold uppercase tracking-[.12em] text-primary">
                Booking for this date
              </p>
              <div className="mt-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-bold">
                    {formatTripDate(existingTrip.serviceDate)} ·{' '}
                    {formatClockTime(existingTrip.time)}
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
              <div className="mt-5 flex flex-wrap gap-2">
                {hasEditableLeg && (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="action-btn border bg-white"
                  >
                    <Settings className="size-4" /> Edit unapproved trip
                  </button>
                )}
                {canCancelExistingTrip && (
                  <button
                    type="button"
                    onClick={() => void onCancel(existingTrip)}
                    className="action-btn border border-[#e6a79e] bg-white text-[#a43f30]"
                  >
                    <Trash2 className="size-4" /> Cancel booking
                  </button>
                )}
                {eligibleChildren.length > 0 && (
                  <button
                    type="button"
                    onClick={startAnotherBooking}
                    className="action-btn bg-[#FF6B2C] text-white"
                  >
                    <Plus className="size-4" /> Add another booking
                  </button>
                )}
              </div>
              {!hasEditableLeg && (
                <p className="mt-5 rounded-xl bg-[#e3f3d7] p-3 text-sm font-bold text-[#2f6d3a]">
                  {hasLockedLeg
                    ? 'Confirmed trips can no longer be edited or cancelled.'
                    : 'This booking is closed and can no longer be edited or cancelled.'}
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
                    disabled={Boolean(existingTrip)}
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
                    {selectableChildren.map((child) => (
                      <option key={child.id} value={child.id}>
                        {child.fullName} · {child.schoolName}
                      </option>
                    ))}
                  </select>
                </Field>
                {!existingTrip &&
                  catalog.children.length > 0 &&
                  !eligibleChildren.length && (
                    <p className="mt-2 rounded-xl bg-[#fff7d8] p-3 text-sm font-bold text-[#6d5815]">
                      Every child already has a booking for this date. Choose a
                      different date or cancel an existing booking first.
                    </p>
                  )}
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
          badge={`${upcomingTrips.length} upcoming`}
        />
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {upcomingTrips.map((trip) => (
            <TripMini
              key={trip.id}
              trip={trip}
              onCancel={
                canCancelTrip(trip, currentDublinTime) ? onCancel : undefined
              }
            />
          ))}
          {!upcomingTrips.length && (
            <p className="rounded-xl border border-dashed border-[#d7dce5] bg-white/60 px-4 py-8 text-center text-sm text-muted-foreground md:col-span-2">
              No upcoming trips are booked.
            </p>
          )}
        </div>
      </Card>
    </>
  );
}

const tripMatchesSearch = (trip: Trip, query: string) => {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  return [
    trip.serviceDate,
    formatTripDate(trip.serviceDate),
    trip.time,
    formatClockTime(trip.time),
    trip.returnTime,
    formatClockTime(trip.returnTime),
    trip.parent,
    trip.parentPhone,
    ...trip.children,
    trip.school,
    trip.driver,
    trip.schoolDriver,
    trip.homeDriver,
    trip.status,
    trip.schoolStatus,
    trip.homeStatus,
    directionStyle[trip.direction].label,
    trip.address,
    trip.eircode,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(normalized);
};

const assignedTripDirection = (trip: Trip): Direction =>
  trip.schoolMine && trip.homeMine ? 'both' : trip.homeMine ? 'home' : 'school';

const assignedTripStatus = (trip: Trip): TripStatus => {
  const statuses = [
    trip.schoolMine ? trip.schoolStatus : null,
    trip.homeMine ? trip.homeStatus : null,
  ].filter(Boolean) as TripStatus[];
  return statuses.length === 1 ||
    statuses.every((status) => status === statuses[0])
    ? (statuses[0] ?? trip.status)
    : trip.status;
};

function DriverTripListItem({
  trip,
  onOpen,
  allDrivers = false,
}: {
  trip: Trip;
  onOpen: () => void;
  allDrivers?: boolean;
}) {
  const direction = allDrivers ? trip.direction : assignedTripDirection(trip);
  const pickupTime =
    direction === 'home'
      ? trip.returnTime || trip.time
      : direction === 'both'
        ? `${formatClockTime(trip.time)} / ${formatClockTime(trip.returnTime || trip.time)}`
        : trip.time;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="group grid min-h-[76px] w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-xl border border-[#d7dce6] bg-white/85 px-3 py-3 text-left transition hover:border-[#6C4BD3] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C4BD3] md:grid-cols-[minmax(0,.9fr)_minmax(0,1fr)_minmax(0,1.25fr)_24px] md:gap-3 md:px-4"
        aria-label={`View trip for ${trip.children.join(' and ')} on ${formatTripDate(trip.serviceDate)}`}
      >
        <span className="col-start-1 row-start-1 min-w-0 md:col-start-2">
          <strong className="text-wrap-safe block text-sm text-[#202A44]">
            {trip.children.join(' & ')}
          </strong>
          <span className="text-wrap-safe block text-xs text-muted-foreground">
            {trip.parent}
          </span>
        </span>
        <span className="col-start-1 row-start-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold text-[#526078] md:col-start-1 md:row-start-1 md:block">
          <span className="block font-extrabold text-[#202A44]">
            {formatTripDate(trip.serviceDate)}
          </span>
          <span className="mt-0.5 block">
            {direction === 'both' ? pickupTime : formatClockTime(pickupTime)}
          </span>
        </span>
        <span className="col-span-2 col-start-1 row-start-3 flex flex-wrap gap-1.5 md:col-span-1 md:col-start-3 md:row-start-1 md:items-center md:gap-2">
          <span>
            <DirectionBadge direction={direction} />
          </span>
          <span>
            <Status
              status={allDrivers ? trip.status : assignedTripStatus(trip)}
            />
          </span>
        </span>
        <ChevronRight
          className="col-start-2 row-span-2 row-start-1 size-5 justify-self-end text-[#6C4BD3] transition-transform group-hover:translate-x-0.5 md:col-start-4 md:row-span-1 md:row-start-1"
          aria-hidden="true"
        />
      </button>
    </li>
  );
}

function DriverTripListHeader() {
  return (
    <div
      aria-hidden="true"
      className="mt-3 hidden grid-cols-[minmax(0,.9fr)_minmax(0,1fr)_minmax(0,1.25fr)_24px] gap-3 border-b border-[#d7dce6] px-4 pb-2 text-[11px] font-black uppercase tracking-[.08em] text-[#68748a] md:grid"
    >
      <span>Date & pickup</span>
      <span>Child & parent</span>
      <span>Direction & status</span>
      <span />
    </div>
  );
}

function DriverTripDialog({
  trip,
  driverId,
  drivers,
  transferTargets,
  setTransferTargets,
  updateTrip,
  currentDublinTime,
  isAdmin,
  onAdminRemove,
  onClose,
}: {
  trip: Trip;
  driverId?: number;
  drivers: Catalog['drivers'];
  transferTargets: Record<string, number | undefined>;
  setTransferTargets: React.Dispatch<
    React.SetStateAction<Record<string, number | undefined>>
  >;
  updateTrip: TripUpdater;
  currentDublinTime: ReturnType<typeof dublinDateTime>;
  isAdmin: boolean;
  onAdminRemove?: (trip: Trip) => Promise<void>;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);
  const legs = (['school', 'home'] as const).filter(
    (leg) =>
      (leg === 'school' ? trip.schoolMine : trip.homeMine) &&
      (trip.direction === 'both' || trip.direction === leg),
  );
  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      aria-labelledby="driver-trip-dialog-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] max-w-3xl overflow-hidden rounded-2xl border border-white/60 bg-[#fffdf7] p-0 text-[#202A44] shadow-2xl backdrop:bg-[#202A44]/55 backdrop:backdrop-blur-sm"
    >
      <div className="sticky top-0 z-10 flex items-start justify-between gap-3 bg-[#202A44] px-4 py-4 text-white sm:px-5">
        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-[.14em] text-[#FFE66D]">
            {formatTripDate(trip.serviceDate)}
          </p>
          <h2
            id="driver-trip-dialog-title"
            className="text-wrap-safe mt-1 font-heading text-xl font-black text-white"
          >
            {trip.children.join(' & ')}
          </h2>
          <p className="text-wrap-safe mt-1 text-sm text-white/75">
            {trip.parent} · {trip.school} · {euro.format(trip.total)}
          </p>
        </div>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          aria-label="Close trip details"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[calc(100dvh-9rem)] overflow-y-auto p-3 sm:p-5">
        <div className="grid gap-3">
          {legs.map((leg) => {
            const legStatus =
              leg === 'school' ? trip.schoolStatus : trip.homeStatus;
            const transferTo =
              leg === 'school' ? trip.schoolTransferTo : trip.homeTransferTo;
            const transferBy =
              leg === 'school' ? trip.schoolTransferBy : trip.homeTransferBy;
            const transferAt =
              leg === 'school' ? trip.schoolTransferAt : trip.homeTransferAt;
            const transferKey = `${trip.id}-${leg}`;
            const assignedDriver =
              leg === 'school' ? trip.schoolDriver : trip.homeDriver;
            const replacementDrivers = drivers.filter(
              (driver) => driver.id !== driverId,
            );
            const selectedReplacement = replacementDrivers.find(
              (driver) => driver.id === transferTargets[transferKey],
            );
            const pickupTime =
              leg === 'school' ? trip.time : trip.returnTime || trip.time;
            const routeFrom =
              leg === 'school'
                ? `${trip.schoolPickupAddress || trip.address}${trip.schoolPickupEircode || trip.eircode ? `, ${trip.schoolPickupEircode || trip.eircode}` : ''}`
                : `${trip.homePickupAddress || trip.schoolAddress || trip.school}${trip.homePickupEircode || trip.schoolEircode ? `, ${trip.homePickupEircode || trip.schoolEircode}` : ''}`;
            const routeTo =
              leg === 'school'
                ? `${trip.schoolDestinationAddress || trip.schoolAddress || trip.school}${trip.schoolDestinationEircode || trip.schoolEircode ? `, ${trip.schoolDestinationEircode || trip.schoolEircode}` : ''}`
                : `${trip.homeDestinationAddress || trip.address}${trip.homeDestinationEircode || trip.eircode ? `, ${trip.homeDestinationEircode || trip.eircode}` : ''}`;
            const actionsAvailable =
              isUpcomingTripLeg(trip, leg, currentDublinTime) &&
              ['awaiting', 'accepted', 'declined'].includes(legStatus ?? '');
            return (
              <section
                key={leg}
                className="overflow-hidden rounded-xl border border-[#dfe4ec] bg-white"
              >
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 px-3 py-3 ${leg === 'school' ? 'bg-[#FFE66D]' : 'bg-[#19C3C8]'}`}
                >
                  <span className="font-heading text-sm font-black text-[#202A44]">
                    {directionStyle[leg].label}
                  </span>
                  <Status status={legStatus} />
                </div>
                <div className="grid gap-3 p-3 text-sm text-[#526078] sm:grid-cols-2">
                  <p className="flex items-center gap-2 font-bold">
                    <Clock3
                      className="size-4 shrink-0 text-[#FF6B2C]"
                      aria-hidden="true"
                    />{' '}
                    Pickup at {formatClockTime(pickupTime)}
                  </p>
                  <p className="flex items-center gap-2 font-bold">
                    <CarFront
                      className="size-4 shrink-0 text-[#6C4BD3]"
                      aria-hidden="true"
                    />{' '}
                    {assignedDriver || 'Awaiting assignment'}
                  </p>
                  <div className="text-wrap-safe flex items-start gap-2 rounded-lg bg-[#f8f9fc] p-3 sm:col-span-2">
                    <MapPin
                      className="mt-0.5 size-4 shrink-0 text-[#19C3C8]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p>
                        <strong className="text-[#202A44]">From:</strong>{' '}
                        {routeFrom}
                      </p>
                      <p className="mt-1">
                        <strong className="text-[#202A44]">To:</strong>{' '}
                        {routeTo}
                      </p>
                    </div>
                  </div>
                </div>
                {transferTo && transferBy && (
                  <p className="mx-3 mb-3 rounded-lg bg-[#f0edff] px-3 py-2 text-xs font-bold leading-5 text-[#5a43b5]">
                    Trip transferred to {transferTo} by {transferBy}
                    {transferAt ? ` · ${formatDateTime(transferAt)}` : ''}
                  </p>
                )}
                {actionsAvailable && (
                  <div className="grid gap-2 border-t border-[#e7eaf0] p-3">
                    {legStatus === 'awaiting' && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void updateTrip(
                              trip.id,
                              { status: 'accepted' },
                              `${directionStyle[leg].short} trip confirmed.`,
                              leg,
                            )
                          }
                          className="action-btn min-h-11 justify-center bg-[#2f6d3a] text-white"
                        >
                          <Check className="size-4" aria-hidden="true" />{' '}
                          Confirm trip
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void updateTrip(
                              trip.id,
                              { status: 'declined' },
                              `${directionStyle[leg].short} trip marked unavailable.`,
                              leg,
                            )
                          }
                          className="action-btn min-h-11 justify-center border border-[#e6a79e] bg-white text-[#a94335]"
                        >
                          <X className="size-4" aria-hidden="true" /> Mark
                          unavailable
                        </button>
                      </div>
                    )}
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
                        <ArrowRightLeft className="size-4" aria-hidden="true" />{' '}
                        Transfer
                      </button>
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
        {isAdmin && onAdminRemove && (
          <div className="mt-4 border-t border-[#eadfbd] pt-4">
            <button
              type="button"
              onClick={() => void onAdminRemove(trip)}
              className="action-btn w-full justify-center border border-[#e6a79e] bg-white text-[#a43f30] sm:w-auto"
            >
              <Trash2 className="size-4" aria-hidden="true" /> Remove trip
              record
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}

function TripDateCalendar({
  trips,
  selectedDate,
  onSelect,
  allDrivers = false,
}: {
  trips: Trip[];
  selectedDate: Date;
  onSelect: (date: Date) => void;
  allDrivers?: boolean;
}) {
  const statusesByDate = trips.reduce((dates, trip) => {
    if (!trip.serviceDate) return dates;
    const statuses = dates.get(trip.serviceDate) ?? [];
    statuses.push(
      ...(allDrivers
        ? ([trip.schoolStatus, trip.homeStatus].filter(Boolean) as TripStatus[])
        : [assignedTripStatus(trip)]),
    );
    dates.set(trip.serviceDate, statuses);
    return dates;
  }, new Map<string, TripStatus[]>());
  const driverTripDates = Array.from(statusesByDate.entries()).reduce(
    (dates, [serviceDate, statuses]) => {
      const [year, month, day] = serviceDate.split('-').map(Number);
      if (!year || !month || !day) return dates;
      const date = new Date(year, month - 1, day);
      if (
        statuses.some((status) => ['awaiting', 'transferred'].includes(status))
      ) {
        dates.awaiting.push(date);
      } else if (
        statuses.some((status) => ['accepted', 'completed'].includes(status))
      ) {
        dates.confirmed.push(date);
      } else {
        dates.unavailable.push(date);
      }
      return dates;
    },
    {
      confirmed: [] as Date[],
      awaiting: [] as Date[],
      unavailable: [] as Date[],
    },
  );

  return (
    <section className="min-w-0 2xl:border-r 2xl:border-[#ded9c9] 2xl:pr-5">
      <CardHeading
        title="Choose a date"
        subtitle={
          allDrivers
            ? 'Dates with bookings have a coloured marker.'
            : 'Dates with assigned trips have a coloured marker.'
        }
        badge={dateFormatter.format(selectedDate)}
      />
      <Calendar
        mode="single"
        required
        selected={selectedDate}
        onSelect={(date) => {
          if (date) onSelect(date);
        }}
        modifiers={{
          bookingConfirmed: driverTripDates.confirmed,
          bookingAwaiting: driverTripDates.awaiting,
          bookingUnavailable: driverTripDates.unavailable,
        }}
        modifiersClassNames={{
          bookingConfirmed: 'booking-dot booking-dot-confirmed',
          bookingAwaiting: 'booking-dot booking-dot-awaiting',
          bookingUnavailable: 'booking-dot booking-dot-unavailable',
        }}
        className="zoomigo-calendar mx-auto mt-3 w-fit max-w-full p-0 [--cell-size:34px] sm:[--cell-size:38px]"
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
        <Legend color="#FF6B2C" label="Awaiting" />
        <Legend color="#6C4BD3" label="Closed / unavailable" />
      </div>
    </section>
  );
}

function useBookingDayDialog() {
  const [dayOpen, setDayOpen] = useState(false);
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)');
    const dismiss = () => {
      if (desktop.matches) setDayOpen(false);
    };
    desktop.addEventListener('change', dismiss);
    return () => desktop.removeEventListener('change', dismiss);
  }, []);
  return { dayOpen, setDayOpen };
}

function DriverDashboard({
  trips,
  driverId,
  driverName,
  drivers,
  fees,
  updateTrip,
  onTripOpened,
  isAdmin = false,
  onAdminRemove,
  initialTripId = 0,
  clearTripLink,
}: {
  trips: Trip[];
  driverId?: number;
  driverName: string;
  drivers: Catalog['drivers'];
  fees: FeeData;
  updateTrip: TripUpdater;
  onTripOpened: (tripId: number) => Promise<void>;
  isAdmin?: boolean;
  onAdminRemove?: (trip: Trip) => Promise<void>;
  initialTripId?: number;
  clearTripLink: () => void;
}) {
  const [transferTargets, setTransferTargets] = useState<
    Record<string, number | undefined>
  >({});
  const [selectedTripId, setSelectedTripId] = useState<number | null>(
    initialTripId || null,
  );
  const [tripSearch, setTripSearch] = useState('');
  const { dayOpen, setDayOpen } = useBookingDayDialog();
  const [selectedDriverDate, setSelectedDriverDate] = useState<Date>(() => {
    const trip = trips.find(
      (item) => item.id === initialTripId && (item.schoolMine || item.homeMine),
    );
    return trip ? new Date(`${trip.serviceDate}T12:00:00`) : new Date();
  });
  const [currentMinute, setCurrentMinute] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(
      () => setCurrentMinute(Date.now()),
      30_000,
    );
    return () => window.clearInterval(timer);
  }, []);
  const currentDublinTime = dublinDateTime(currentMinute);
  const driverTrips = trips.filter((trip) => trip.schoolMine || trip.homeMine);
  const active = driverTrips
    .filter(
      (trip) =>
        (trip.schoolMine &&
          ['awaiting', 'accepted'].includes(trip.schoolStatus ?? '') &&
          isUpcomingTripLeg(trip, 'school', currentDublinTime)) ||
        (trip.homeMine &&
          ['awaiting', 'accepted'].includes(trip.homeStatus ?? '') &&
          isUpcomingTripLeg(trip, 'home', currentDublinTime)),
    )
    .sort((first, second) => second.id - first.id);
  const selectedDriverDateKey = `${selectedDriverDate.getFullYear()}-${String(selectedDriverDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDriverDate.getDate()).padStart(2, '0')}`;
  const selectedDateTrips = driverTrips
    .filter(
      (trip) =>
        trip.serviceDate === selectedDriverDateKey &&
        tripMatchesSearch(trip, tripSearch),
    )
    .sort((first, second) => second.id - first.id);
  const selectedTrip = driverTrips.find((trip) => trip.id === selectedTripId);
  const openTrip = (trip: Trip) => {
    setSelectedTripId(trip.id);
    void onTripOpened(trip.id);
  };
  const dayTitle = `Bookings on ${formatTripDate(selectedDriverDateKey)}`;
  const due = fees.fees
    .filter((fee) => ['due', 'part_paid'].includes(fee.status))
    .reduce((sum, fee) => sum + Number(fee.balance), 0);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Dublin',
  }).format(tomorrow);
  const tomorrowTrips = active.filter(
    (trip) => trip.serviceDate === tomorrowKey,
  );
  const tomorrowTrip = tomorrowTrips[0];
  const tomorrowPassengerCount = tomorrowTrips.reduce(
    (count, trip) => count + trip.children.length,
    0,
  );
  const completedLegs = driverTrips.reduce(
    (count, trip) =>
      count +
      Number(Boolean(trip.schoolMine && trip.schoolStatus === 'completed')) +
      Number(Boolean(trip.homeMine && trip.homeStatus === 'completed')),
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
      {selectedTripId && !selectedTrip && (
        <p role="alert" className="mb-4 rounded-xl border bg-white p-4 text-sm">
          This booking is no longer assigned to you or is unavailable.
        </p>
      )}
      <Card className="mb-5">
        <div className="grid items-start gap-5 2xl:grid-cols-[320px_minmax(0,1fr)]">
          <div className="min-w-0">
            <TripDateCalendar
              trips={driverTrips}
              selectedDate={selectedDriverDate}
              onSelect={(date) => {
                setSelectedDriverDate(date);
                setTripSearch('');
                if (window.matchMedia('(max-width: 767px)').matches)
                  setDayOpen(true);
              }}
            />
            <button
              type="button"
              className="action-btn mt-3 w-full justify-center border bg-white md:hidden"
              onClick={() => setDayOpen(true)}
            >
              View bookings for selected date
            </button>
          </div>
          <section className="hidden min-w-0 md:block">
            <CardHeading
              title={`Trips on ${formatTripDate(selectedDriverDateKey)}`}
              subtitle="Select a child to view the route and available actions."
              badge={`${selectedDateTrips.length} ${selectedDateTrips.length === 1 ? 'trip' : 'trips'}`}
            />
            <label className="relative mt-4 block">
              <span className="sr-only">Search trips on selected date</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#6C4BD3]"
                aria-hidden="true"
              />
              <input
                value={tripSearch}
                onChange={(event) => setTripSearch(event.target.value)}
                placeholder="Search parent, child, school or status"
                className="form-control w-full pl-10"
                type="search"
              />
            </label>
            <DriverTripListHeader />
            <ul className="mt-2 space-y-2">
              {selectedDateTrips.map((trip) => (
                <DriverTripListItem
                  key={trip.id}
                  trip={trip}
                  onOpen={() => openTrip(trip)}
                />
              ))}
            </ul>
            {!selectedDateTrips.length && (
              <p className="mt-3 rounded-xl border border-dashed border-[#d7dce5] bg-white/60 px-4 py-8 text-center text-sm text-muted-foreground">
                {tripSearch
                  ? 'No assigned trips match your search on this date.'
                  : 'No children are assigned to you on this date.'}
              </p>
            )}
          </section>
        </div>
      </Card>
      {dayOpen && (
        <BookingDayDialog title={dayTitle} onClose={() => setDayOpen(false)}>
          <Field label="Search bookings on this date">
            <input
              type="search"
              className="form-control"
              value={tripSearch}
              onChange={(event) => setTripSearch(event.target.value)}
            />
          </Field>
          <div className="mt-4 grid gap-3">
            {selectedDateTrips.map((trip) => (
              <BookingDayCard
                key={trip.id}
                trip={trip}
                onOpen={() => openTrip(trip)}
              />
            ))}
            {!selectedDateTrips.length && (
              <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
                {tripSearch
                  ? 'No bookings match this search.'
                  : 'No assigned bookings on this date.'}
              </p>
            )}
          </div>
        </BookingDayDialog>
      )}
      {tomorrowTrip && (
        <TomorrowCard
          accountRole="driver"
          trip={tomorrowTrip}
          passengerCount={tomorrowPassengerCount}
        />
      )}
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Stat
          label="Pending requests"
          value={String(
            active.filter((trip) => assignedTripStatus(trip) === 'awaiting')
              .length,
          )}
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
      {selectedTrip && (
        <DriverTripDialog
          trip={selectedTrip}
          driverId={driverId}
          drivers={drivers}
          transferTargets={transferTargets}
          setTransferTargets={setTransferTargets}
          updateTrip={updateTrip}
          currentDublinTime={currentDublinTime}
          isAdmin={isAdmin}
          onAdminRemove={onAdminRemove}
          onClose={() => {
            setSelectedTripId(null);
            if (initialTripId) clearTripLink();
          }}
        />
      )}
    </>
  );
}

function AdminSchoolsPage({
  catalog,
  onSaved,
  notify,
}: {
  catalog: Catalog;
  onSaved: () => Promise<void>;
  notify: (message: string) => void;
}) {
  const { confirmAction, confirmationDialog } = useConfirmationDialog();
  const [selectedId, setSelectedId] = useState('new');
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const selectedSchool = catalog.schools.find(
    (school) => school.id === Number(selectedId),
  );
  const saveSchool = async (
    event: React.SyntheticEvent<HTMLFormElement, SubmitEvent>,
  ) => {
    event.preventDefault();
    setSaving(true);
    const form = new FormData(event.currentTarget);
    const response = await fetch('/api/admin/schools', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        schoolId: selectedSchool?.id,
        name: form.get('name'),
        address: form.get('address'),
        eircode: form.get('eircode'),
        opensAt: form.get('opensAt'),
        closesAt: form.get('closesAt'),
        price: Number(form.get('price')),
      }),
    });
    setSaving(false);
    if (!response.ok)
      return notify(
        ((await response.json()) as { error?: string }).error ??
          'Could not save this school.',
      );
    await onSaved();
    setFormOpen(false);
    notify('School details and one-way fare saved.');
  };
  const removeSchool = async (school: Catalog['schools'][number]) => {
    if (
      !(await confirmAction({
        title: 'Remove this school?',
        message: `Remove ${school.name}? Historical trips and fees will be kept, but it will no longer appear in new child profiles.`,
        confirmLabel: 'Remove school',
      }))
    )
      return;
    const response = await fetch('/api/admin/schools', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ schoolId: school.id }),
    });
    if (!response.ok)
      return notify(
        ((await response.json()) as { error?: string }).error ??
          'This school could not be removed.',
      );
    if (selectedId === String(school.id)) setFormOpen(false);
    await onSaved();
    notify('School removed. Historical records were kept.');
  };
  return (
    <>
      <PageTitle
        eyebrow="Admin role"
        title="Schools & one-way fares"
        subtitle="Manage each school and the price charged per child for one trip direction."
        side={
          <button
            type="button"
            aria-expanded={formOpen}
            className="action-btn bg-[#202A44] text-white"
            onClick={() => {
              if (!formOpen) setSelectedId('new');
              setFormOpen(!formOpen);
            }}
          >
            {formOpen ? 'Close form' : 'Add a school'}
          </button>
        }
      />
      {formOpen && (
        <Card id="school-fare-form" className="mb-5 scroll-mt-28">
          <CardHeading
            title={
              selectedSchool ? `Edit ${selectedSchool.name}` : 'Add a school'
            }
            subtitle="New bookings use the saved fare; historical fees stay unchanged."
          />
          <Field label="Choose a school to edit or add a new one">
            <select
              value={selectedId}
              onChange={(event) => setSelectedId(event.target.value)}
              className="form-control mt-3"
            >
              <option value="new">Add a new school</option>
              {catalog.schools.map((school) => (
                <option key={school.id} value={school.id}>
                  {school.name}
                </option>
              ))}
            </select>
          </Field>
          <form
            key={selectedId}
            onSubmit={saveSchool}
            className="mt-4 grid gap-3 md:grid-cols-2"
          >
            <Field label="School name *">
              <input
                name="name"
                required
                defaultValue={selectedSchool?.name ?? ''}
                className="form-control"
              />
            </Field>
            <Field label="School Eircode *">
              <input
                name="eircode"
                required
                defaultValue={selectedSchool?.eircode ?? ''}
                className="form-control uppercase"
              />
            </Field>
            <div className="md:col-span-2">
              <Field label="School address *">
                <input
                  name="address"
                  required
                  defaultValue={selectedSchool?.address ?? ''}
                  className="form-control"
                />
              </Field>
            </div>
            <Field label="Opening time *">
              <input
                name="opensAt"
                type="time"
                required
                defaultValue={selectedSchool?.opensAt ?? ''}
                className="form-control"
              />
            </Field>
            <Field label="Closing time *">
              <input
                name="closesAt"
                type="time"
                required
                defaultValue={selectedSchool?.closesAt ?? ''}
                className="form-control"
              />
            </Field>
            <Field label="One-way fare per child *">
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-black">
                  €
                </span>
                <input
                  name="price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  defaultValue={selectedSchool?.price ?? 5}
                  className="form-control pl-7"
                />
              </div>
            </Field>
            <div className="flex items-end">
              <button
                disabled={saving}
                className="action-btn w-full justify-center bg-[#202A44] text-white disabled:opacity-50"
                type="submit"
              >
                {saving
                  ? 'Saving…'
                  : selectedSchool
                    ? 'Update school & fare'
                    : 'Add school & fare'}
              </button>
            </div>
          </form>
        </Card>
      )}
      <Card>
        <CardHeading
          title="School directory"
          subtitle={`${catalog.schools.length} active ${catalog.schools.length === 1 ? 'location' : 'locations'}`}
        />
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {catalog.schools
            .toSorted((first, second) => second.id - first.id)
            .map((school) => (
              <article
                key={school.id}
                className="overflow-hidden rounded-2xl border border-[#bee4e6] bg-white/85 shadow-[0_8px_24px_rgba(32,42,68,.07)]"
              >
                <div className="flex items-start gap-3 bg-[#19C3C8] p-4 text-[#202A44]">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/85 text-[#202A44]">
                    <School className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-wrap-safe font-heading text-lg font-black">
                      {school.name}
                    </h2>
                    <p className="text-wrap-safe mt-1 text-sm text-[#202A44]/75">
                      {school.address || 'Address not added'}
                      {school.eircode ? ` · ${school.eircode}` : ''}
                    </p>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-3 p-4 text-sm">
                  <div>
                    <dt className="text-xs font-bold text-muted-foreground">
                      Hours
                    </dt>
                    <dd className="mt-1 font-black">
                      {school.opensAt && school.closesAt
                        ? `${formatClockTime(school.opensAt)}–${formatClockTime(school.closesAt)}`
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
                <div className="flex flex-col gap-2 border-t border-[#dfe4eb] px-4 py-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(String(school.id));
                      setFormOpen(true);
                      requestAnimationFrame(() =>
                        document
                          .getElementById('school-fare-form')
                          ?.scrollIntoView({ block: 'start' }),
                      );
                    }}
                    className="action-btn w-full justify-center border border-[#c9d2df] bg-white text-[#202A44] sm:w-auto"
                  >
                    <Pencil className="size-4" aria-hidden="true" /> Edit school
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeSchool(school)}
                    className="action-btn w-full justify-center border border-[#e6a79e] bg-white text-[#a43f30] sm:w-auto"
                  >
                    <Trash2 className="size-4" aria-hidden="true" /> Remove
                    school
                  </button>
                </div>
              </article>
            ))}
          {!catalog.schools.length && (
            <p className="rounded-2xl bg-muted p-5 text-sm text-muted-foreground">
              No schools have been added yet.
            </p>
          )}
        </div>
      </Card>
      {confirmationDialog}
    </>
  );
}

function AdminStudentIdCard({ child }: { child: AdminChildProfile }) {
  const age = ageFromDateOfBirth(child.dateOfBirth) ?? child.age ?? '—';
  return (
    <article className="min-w-0 overflow-hidden rounded-2xl border border-white/80 bg-white/88 shadow-[0_10px_28px_rgba(32,42,68,.09)] backdrop-blur-xl">
      <header className="relative flex min-w-0 items-start gap-3 bg-[#202A44] p-4 text-white sm:gap-4">
        <div className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#FFE66D] text-xl font-black text-[#202A44] sm:size-20 sm:text-2xl">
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
            child.fullName.slice(0, 1).toUpperCase()
          )}
        </div>
        <div className="min-w-0 flex-1 pr-1">
          <p className="text-[10px] font-black uppercase tracking-[.18em] text-[#19C3C8]">
            Zoomigo student
          </p>
          <h2 className="text-wrap-safe mt-1 font-heading text-lg font-black text-white sm:text-xl">
            {child.fullName}
          </h2>
          <p className="text-wrap-safe mt-1 text-sm text-white/75">
            {child.nickname ? `“${child.nickname}” · ` : ''}
            {child.className || 'Class not added'}
          </p>
          <p className="mt-2 inline-flex rounded-full bg-[#FFE66D] px-2.5 py-1 text-xs font-black text-[#202A44]">
            ID ZM-{String(child.id).padStart(5, '0')}
          </p>
        </div>
      </header>

      <div className="border-b border-[#dfe4eb] bg-[#ecfbfb] px-4 py-3">
        <div className="flex items-start gap-2.5">
          <Users
            className="mt-0.5 size-4 shrink-0 text-[#087f83]"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-xs font-black uppercase tracking-wide text-[#087f83]">
              Parent or guardian
            </p>
            <p className="text-wrap-safe mt-0.5 text-sm font-extrabold text-[#202A44]">
              {child.parentName}
            </p>
            <p className="text-wrap-safe mt-0.5 text-sm text-[#526078]">
              {child.parentEmail}
              {child.parentPhone ? ` · ${child.parentPhone}` : ''}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 p-4 sm:grid-cols-2">
        <section className="min-w-0">
          <div className="flex items-center gap-2 text-[#b3441d]">
            <School className="size-4 shrink-0" aria-hidden="true" />
            <h3 className="text-xs font-black uppercase tracking-wide">
              School
            </h3>
          </div>
          <p className="text-wrap-safe mt-2 text-sm font-extrabold text-[#202A44]">
            {child.schoolName}
          </p>
          <p className="text-wrap-safe mt-1 text-sm leading-5 text-[#526078]">
            {child.schoolAddress}, {child.schoolEircode}
          </p>
          <p className="mt-2 text-xs font-bold text-[#526078]">
            {formatClockTime(child.schoolOpensAt)}–
            {formatClockTime(child.schoolClosesAt)}
          </p>
        </section>
        <section className="min-w-0 sm:border-l sm:border-[#dfe4eb] sm:pl-4">
          <div className="flex items-center gap-2 text-[#5840b0]">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            <h3 className="text-xs font-black uppercase tracking-wide">Home</h3>
          </div>
          <p className="text-wrap-safe mt-2 text-sm font-extrabold text-[#202A44]">
            {child.homeAddress || 'Address not added'}
          </p>
          <p className="mt-1 text-sm font-bold uppercase text-[#526078]">
            {child.homeEircode || 'Eircode not added'}
          </p>
        </section>
      </div>

      <dl className="grid grid-cols-3 border-t border-[#dfe4eb] bg-white/65 px-4 py-3 text-sm">
        <div className="min-w-0 border-r border-[#dfe4eb] pr-2">
          <dt className="text-xs font-bold text-[#68748a]">Date of birth</dt>
          <dd className="mt-1 font-extrabold text-[#202A44]">
            {child.dateOfBirth
              ? formatTripDate(child.dateOfBirth)
              : 'Not added'}
          </dd>
        </div>
        <div className="min-w-0 border-r border-[#dfe4eb] px-2 text-center">
          <dt className="text-xs font-bold text-[#68748a]">Age</dt>
          <dd className="mt-1 font-extrabold text-[#202A44]">{age}</dd>
        </div>
        <div className="min-w-0 pl-2 text-right">
          <dt className="text-xs font-bold text-[#68748a]">Gender</dt>
          <dd className="mt-1 font-extrabold capitalize text-[#202A44]">
            {child.gender || 'Not added'}
          </dd>
        </div>
      </dl>
    </article>
  );
}

function AdminAccountsPage({ notify }: { notify: (message: string) => void }) {
  const { confirmAction, confirmationDialog } = useConfirmationDialog();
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
  const [children, setChildren] = useState<AdminChildProfile[]>([]);
  const [activeView, setActiveView] = useState<'accounts' | 'students'>(
    'accounts',
  );
  const [loading, setLoading] = useState(true);
  const [childrenLoading, setChildrenLoading] = useState(true);
  const [accountSearch, setAccountSearch] = useState('');
  const [accountRoleFilter, setAccountRoleFilter] = useState<
    'all' | 'parent' | 'driver'
  >('all');
  const [studentSearch, setStudentSearch] = useState('');
  const [studentParentFilter, setStudentParentFilter] = useState('all');
  const loadAccounts = async () => {
    const response = await fetch('/api/admin/users');
    if (response.ok) setAccounts(await response.json());
    setLoading(false);
  };
  useEffect(() => {
    void Promise.allSettled([
      fetch('/api/admin/users')
        .then(async (response) => {
          if (response.ok) setAccounts(await response.json());
        })
        .finally(() => setLoading(false)),
      fetch('/api/admin/children')
        .then(async (response) => {
          if (response.ok) setChildren(await response.json());
        })
        .finally(() => setChildrenLoading(false)),
    ]);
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
  const removeAccount = async (account: (typeof accounts)[number]) => {
    if (
      !(await confirmAction({
        title: 'Remove this account?',
        message: `Remove ${account.fullName}'s account? They will be signed out and unable to log in. Historical records will be kept.`,
        confirmLabel: 'Remove account',
      }))
    )
      return;
    const response = await fetch('/api/admin/users', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ userId: account.id }),
    });
    if (!response.ok)
      return notify(
        ((await response.json()) as { error?: string }).error ??
          'This account could not be removed.',
      );
    await loadAccounts();
    notify('Account removed. Historical records were kept.');
  };
  const managedAccounts = accounts.filter(
    (account) => account.role !== 'admin',
  );
  const normalizedAccountSearch = accountSearch.trim().toLowerCase();
  const filteredAccounts = managedAccounts.filter((account) => {
    const matchesRole =
      accountRoleFilter === 'all' || account.role === accountRoleFilter;
    const matchesSearch =
      !normalizedAccountSearch ||
      [
        account.fullName,
        account.email,
        account.phone,
        account.address,
        account.eircode,
        account.role,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(normalizedAccountSearch);
    return matchesRole && matchesSearch;
  });
  const parentOptions = Array.from(
    new Map(
      children.map((child) => [
        child.parentId,
        { id: child.parentId, name: child.parentName },
      ]),
    ).values(),
  ).sort((left, right) => left.name.localeCompare(right.name));
  const normalizedStudentSearch = studentSearch.trim().toLowerCase();
  const filteredChildren = children.filter((child) => {
    const matchesParent =
      studentParentFilter === 'all' ||
      String(child.parentId) === studentParentFilter;
    const matchesSearch =
      !normalizedStudentSearch ||
      [
        child.fullName,
        child.nickname,
        child.className,
        child.parentName,
        child.parentEmail,
        child.parentPhone,
        child.schoolName,
        child.schoolAddress,
        child.schoolEircode,
        child.homeAddress,
        child.homeEircode,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(normalizedStudentSearch);
    return matchesParent && matchesSearch;
  });
  return (
    <>
      <PageTitle
        eyebrow="Admin role"
        title="Accounts and student profiles"
        subtitle="Manage parent and driver access, and review every child profile registered by a family."
      />
      <Card>
        <nav
          aria-label="Account management views"
          className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-[#efedf4] p-1.5"
        >
          <button
            type="button"
            aria-current={activeView === 'accounts' ? 'page' : undefined}
            onClick={() => setActiveView('accounts')}
            className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 text-sm font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C4BD3] sm:text-base ${
              activeView === 'accounts'
                ? 'bg-white text-[#202A44] shadow-sm'
                : 'text-[#526078] hover:bg-white/60 hover:text-[#202A44]'
            }`}
          >
            <Users className="size-4 shrink-0" aria-hidden="true" />
            <span>Accounts</span>
            <span className="hidden rounded-full bg-[#e8e4f6] px-2 py-0.5 text-xs text-[#5840b0] sm:inline-flex">
              {managedAccounts.length}
            </span>
          </button>
          <button
            type="button"
            aria-current={activeView === 'students' ? 'page' : undefined}
            onClick={() => setActiveView('students')}
            className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 text-sm font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C4BD3] sm:text-base ${
              activeView === 'students'
                ? 'bg-white text-[#202A44] shadow-sm'
                : 'text-[#526078] hover:bg-white/60 hover:text-[#202A44]'
            }`}
          >
            <GraduationCap className="size-4 shrink-0" aria-hidden="true" />
            <span>Student IDs</span>
            <span className="hidden rounded-full bg-[#dff5f5] px-2 py-0.5 text-xs text-[#087f83] sm:inline-flex">
              {children.length}
            </span>
          </button>
        </nav>
        {activeView === 'accounts' ? (
          <>
            <CardHeading
              title="User accounts"
              subtitle="The main administrator account is protected from this list."
              badge={`${managedAccounts.length} accounts`}
            />
            <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
              <label className="block min-w-0">
                <span className="mb-2 block text-sm font-extrabold text-[#202A44]">
                  Search accounts
                </span>
                <span className="relative block">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#6C4BD3]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={accountSearch}
                    onChange={(event) => setAccountSearch(event.target.value)}
                    placeholder="Search name, email, phone or address"
                    className="form-control w-full pl-10"
                  />
                </span>
              </label>
              <fieldset className="min-w-0">
                <legend className="mb-2 text-sm font-extrabold text-[#202A44]">
                  Account type
                </legend>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#efedf4] p-1">
                  {(
                    [
                      ['all', 'All'],
                      ['parent', 'Parents'],
                      ['driver', 'Drivers'],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={accountRoleFilter === value}
                      onClick={() => setAccountRoleFilter(value)}
                      className={`min-h-11 rounded-lg px-3 text-sm font-extrabold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6C4BD3] ${
                        accountRoleFilter === value
                          ? 'bg-[#202A44] text-white shadow-sm'
                          : 'text-[#526078] hover:bg-white/75 hover:text-[#202A44]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
            <p
              className="mt-3 text-xs font-bold text-muted-foreground"
              aria-live="polite"
            >
              Showing {filteredAccounts.length} of {managedAccounts.length}{' '}
              accounts
            </p>
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              {filteredAccounts.map((account) => (
                <article
                  key={account.id}
                  className="overflow-hidden rounded-2xl border border-[#ddd5f1] bg-white/85 shadow-[0_8px_24px_rgba(32,42,68,.07)]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 bg-[#6C4BD3] p-4 text-white">
                    <div className="min-w-0">
                      <h2 className="text-wrap-safe font-heading text-base font-black text-white">
                        {account.fullName}
                      </h2>
                      <p className="text-wrap-safe text-sm text-white/75">
                        {account.email}
                      </p>
                      <p className="text-wrap-safe mt-1 text-xs text-white/75">
                        {account.phone || 'No phone'} ·{' '}
                        {account.address || 'No address'}{' '}
                        {account.eircode || ''}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#e4f2cd] px-2.5 py-1 text-xs font-black capitalize text-[#2f6d3a]">
                      {account.active ? account.role : 'inactive'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2 p-4 sm:flex-row">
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
                      onClick={() => void removeAccount(account)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" /> Remove
                      account
                    </button>
                  </div>
                </article>
              ))}
              {!loading && !managedAccounts.length && (
                <p className="rounded-2xl bg-muted p-5 text-sm text-muted-foreground">
                  No parent or driver accounts have been approved yet.
                </p>
              )}
              {!loading &&
                managedAccounts.length > 0 &&
                !filteredAccounts.length && (
                  <p className="rounded-2xl border border-dashed border-[#d7dce5] bg-white/60 p-5 text-sm text-muted-foreground lg:col-span-2">
                    No accounts match this search and account type.
                  </p>
                )}
              {loading && (
                <p className="p-5 text-sm text-muted-foreground">
                  Loading accounts…
                </p>
              )}
            </div>
          </>
        ) : (
          <>
            <CardHeading
              title="Student ID cards"
              subtitle="Every active child profile created by a parent, grouped into a searchable ID-card view."
              badge={`${children.length} students`}
            />
            <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(220px,320px)] md:items-end">
              <label className="block min-w-0">
                <span className="mb-2 block text-sm font-extrabold text-[#202A44]">
                  Search students
                </span>
                <span className="relative block">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#6C4BD3]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={studentSearch}
                    onChange={(event) => setStudentSearch(event.target.value)}
                    placeholder="Search child, parent, school, class or address"
                    className="form-control w-full pl-10"
                  />
                </span>
              </label>
              <label className="block min-w-0">
                <span className="mb-2 block text-sm font-extrabold text-[#202A44]">
                  Parent
                </span>
                <select
                  value={studentParentFilter}
                  onChange={(event) =>
                    setStudentParentFilter(event.target.value)
                  }
                  className="form-control w-full"
                >
                  <option value="all">All parents</option>
                  {parentOptions.map((parent) => (
                    <option key={parent.id} value={parent.id}>
                      {parent.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p
              className="mt-3 text-xs font-bold text-muted-foreground"
              aria-live="polite"
            >
              Showing {filteredChildren.length} of {children.length} students
            </p>
            <div className="mt-4 grid min-w-0 gap-4 xl:grid-cols-2">
              {filteredChildren.map((child) => (
                <AdminStudentIdCard key={child.id} child={child} />
              ))}
              {childrenLoading && (
                <p className="rounded-2xl bg-muted p-5 text-sm text-muted-foreground">
                  Loading student profiles…
                </p>
              )}
              {!childrenLoading && !children.length && (
                <p className="rounded-2xl bg-muted p-5 text-sm text-muted-foreground">
                  No active student profiles have been created yet.
                </p>
              )}
              {!childrenLoading &&
                children.length > 0 &&
                !filteredChildren.length && (
                  <p className="rounded-2xl border border-dashed border-[#d7dce5] bg-white/60 p-5 text-sm text-muted-foreground xl:col-span-2">
                    No student profiles match this search and parent filter.
                  </p>
                )}
            </div>
          </>
        )}
      </Card>
      {confirmationDialog}
    </>
  );
}

function AdminDashboard({
  trips,
  notify,
  onOpenParent,
  onRemoveTrip,
  onApprovalReviewed,
  onCorrectTrip,
}: {
  trips: Trip[];
  notify: (message: string) => void;
  onOpenParent: () => void;
  onRemoveTrip: (trip: Trip) => Promise<void>;
  onApprovalReviewed: () => Promise<void>;
  onCorrectTrip: (trip: Trip, leg: 'school' | 'home') => Promise<string | null>;
}) {
  const [signups, setSignups] = useState<
    { id: number; fullName: string; email: string; role: Role; phone: string }[]
  >([]);
  const [selectedDate, setSelectedDate] = useState(
    () => new Date(`${dublinDateTime().date}T12:00:00`),
  );
  const { dayOpen, setDayOpen } = useBookingDayDialog();
  const [selectedTripId, setSelectedTripId] = useState<number | null>(null);
  const selectedTrip = trips.find((trip) => trip.id === selectedTripId);
  const dateKey = new Intl.DateTimeFormat('en-CA').format(selectedDate);
  const [tripSearch, setTripSearch] = useState('');
  const filteredTrips = trips
    .filter(
      (trip) =>
        trip.serviceDate === dateKey && tripMatchesSearch(trip, tripSearch),
    )
    .sort((first, second) => second.id - first.id);
  const loadSignups = async () => {
    const response = await fetch('/api/admin/signups');
    if (response.ok) setSignups(await response.json());
  };
  useEffect(() => {
    void loadSignups();
    const timer = window.setInterval(() => void loadSignups(), 8000);
    return () => window.clearInterval(timer);
  }, []);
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
      await Promise.all([loadSignups(), onApprovalReviewed()]);
      notify(`Signup ${decision === 'approve' ? 'approved' : 'rejected'}.`);
    } else notify('This signup could not be updated.');
  };
  const dayTitle = `Bookings on ${formatTripDate(dateKey)}`;
  const searchField = (
    <Field label="Search bookings on this date">
      <input
        value={tripSearch}
        onChange={(event) => setTripSearch(event.target.value)}
        placeholder="Search child, parent, driver or school"
        className="form-control"
        type="search"
      />
    </Field>
  );
  const dayList = (
    <>
      {searchField}
      <div className="mt-4 grid min-w-0 gap-3">
        {filteredTrips.map((trip) => (
          <BookingDayCard
            key={trip.id}
            trip={trip}
            onRemove={() => onRemoveTrip(trip)}
            onConfirm={(leg) => onCorrectTrip(trip, leg)}
          />
        ))}
        {!filteredTrips.length && (
          <p className="rounded-xl border border-dashed bg-white/60 px-4 py-8 text-center text-sm text-muted-foreground">
            {tripSearch
              ? 'No bookings match this search.'
              : 'No bookings on this date.'}
          </p>
        )}
      </div>
    </>
  );
  return (
    <>
      <PageTitle
        eyebrow="Admin role"
        title="Booking calendar"
        subtitle="View bookings for every driver."
        side={
          <button
            type="button"
            onClick={onOpenParent}
            className="action-btn bg-[#202A44] text-white"
          >
            <Plus className="size-4" aria-hidden="true" /> New trip
          </button>
        }
      />
      <Card className="mb-5">
        <div className="grid items-start gap-5 2xl:grid-cols-[320px_minmax(0,1fr)]">
          <div className="min-w-0">
            <TripDateCalendar
              trips={trips}
              selectedDate={selectedDate}
              allDrivers
              onSelect={(date) => {
                setSelectedDate(date);
                setTripSearch('');
                if (window.matchMedia('(max-width: 767px)').matches)
                  setDayOpen(true);
              }}
            />
            <button
              type="button"
              className="action-btn mt-3 w-full justify-center border bg-white md:hidden"
              onClick={() => setDayOpen(true)}
            >
              View bookings for selected date
            </button>
          </div>
          <section className="hidden min-w-0 md:block">
            <CardHeading
              title={dayTitle}
              subtitle="All drivers and trip directions"
              badge={`${filteredTrips.length} ${filteredTrips.length === 1 ? 'booking' : 'bookings'}`}
            />
            <div className="mt-4">{searchField}</div>
            <DriverTripListHeader />
            <ul className="mt-2 space-y-2">
              {filteredTrips.map((trip) => (
                <DriverTripListItem
                  key={trip.id}
                  trip={trip}
                  allDrivers
                  onOpen={() => setSelectedTripId(trip.id)}
                />
              ))}
            </ul>
            {!filteredTrips.length && (
              <p className="mt-3 rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
                {tripSearch
                  ? 'No bookings match this search.'
                  : 'No bookings on this date.'}
              </p>
            )}
          </section>
        </div>
      </Card>
      {dayOpen && (
        <BookingDayDialog title={dayTitle} onClose={() => setDayOpen(false)}>
          {dayList}
        </BookingDayDialog>
      )}
      {selectedTrip && (
        <BookingDayDialog
          title="Trip details"
          closeLabel="Close trip details"
          onClose={() => setSelectedTripId(null)}
        >
          <BookingDayCard
            trip={selectedTrip}
            onRemove={() => onRemoveTrip(selectedTrip)}
            onConfirm={(leg) => onCorrectTrip(selectedTrip, leg)}
          />
        </BookingDayDialog>
      )}
      {signups.length > 0 && (
        <Card className="mb-5 border-[#dfbd49]/60 bg-white/75 backdrop-blur-xl">
          <CardHeading
            title="Signup approvals"
            subtitle="Only approved users can enter their assigned workspace."
            badge={`${signups.length} pending`}
          />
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
        </Card>
      )}
    </>
  );
}

function BookingDayDialog({
  title,
  children,
  onClose,
  closeLabel = 'Close bookings',
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  closeLabel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-xl overflow-hidden rounded-2xl bg-[#fffdf7] text-[#202A44] shadow-2xl backdrop:bg-[#202A44]/55"
    >
      <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col">
        <header className="flex items-center justify-between gap-3 bg-[#202A44] px-4 py-3 text-white">
          <h2
            id={titleId}
            className="font-heading text-lg font-black text-white"
          >
            {title}
          </h2>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label={closeLabel}
            className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/15"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-4">
          {children}
        </div>
      </div>
    </dialog>
  );
}

function BookingDayCard({
  trip,
  onRemove,
  onConfirm,
  onOpen,
}: {
  trip: Trip;
  onRemove?: () => Promise<void>;
  onConfirm?: (leg: 'school' | 'home') => Promise<string | null>;
  onOpen?: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [confirmationError, setConfirmationError] = useState('');
  const driverView = Boolean(onOpen);
  const confirm = async (leg: 'school' | 'home') => {
    if (!onConfirm) return;
    setConfirming(true);
    setConfirmationError('');
    try {
      setConfirmationError((await onConfirm(leg)) ?? '');
    } finally {
      setConfirming(false);
    }
  };
  const legs = (['school', 'home'] as const).filter(
    (leg) =>
      (trip.direction === 'both' || trip.direction === leg) &&
      (!driverView || (leg === 'school' ? trip.schoolMine : trip.homeMine)),
  );
  return (
    <article className="overflow-hidden rounded-2xl border border-[#d6dce7] bg-white/85 shadow-[0_8px_24px_rgba(32,42,68,.08)]">
      <header className="flex items-start justify-between gap-3 bg-[#202A44] px-4 py-3 text-white">
        <div className="min-w-0">
          <h3 className="text-wrap-safe font-heading text-base font-black text-white">
            {trip.children.join(' & ')}
          </h3>
          <p className="text-wrap-safe text-sm font-bold text-white">
            {trip.parent}
          </p>
          {trip.parentPhone && (
            <p className="text-wrap-safe text-xs text-white/80">
              {trip.parentPhone}
            </p>
          )}
          <p className="text-wrap-safe mt-1 text-xs text-white/80">
            {formatTripDate(trip.serviceDate)} · {trip.school}
          </p>
        </div>
        <Status status={driverView ? assignedTripStatus(trip) : trip.status} />
      </header>
      <div className="grid min-w-0 gap-3 p-4 text-sm">
        {legs.map((leg) => (
          <div key={leg}>
            <TripLegSummary trip={trip} leg={leg} />
            {onConfirm &&
              (leg === 'school' ? trip.schoolStatus : trip.homeStatus) ===
                'unattended' && (
                <button
                  disabled={confirming}
                  type="button"
                  className="action-btn mt-2 bg-[#202A44] text-white"
                  onClick={() => void confirm(leg)}
                >
                  Confirm {directionStyle[leg].short.toLowerCase()} trip
                </button>
              )}
          </div>
        ))}
        {confirmationError && (
          <p
            role="alert"
            className="rounded-xl bg-[#fde4df] p-3 text-sm font-bold text-[#96372d]"
          >
            {confirmationError}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eadfbd] pt-3">
          {!driverView && <strong>{euro.format(trip.total)}</strong>}
          {onRemove && (
            <button
              type="button"
              onClick={() => void onRemove()}
              className="action-btn border border-[#e6a79e] bg-white text-[#a43f30]"
            >
              <Trash2 className="size-4" aria-hidden="true" /> Remove record
            </button>
          )}
          {onOpen && (
            <button
              type="button"
              onClick={onOpen}
              className="action-btn border bg-white"
            >
              View trip details{' '}
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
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
  onNavigate: (section: string, tripId?: number) => void;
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
      trip_id?: number | null;
    }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const loadNotifications = useCallback(async () => {
    try {
      const response = await fetch('/api/notifications');
      if (!response.ok) return;
      const items = (await response.json()) as typeof content;
      setContent(items);
      onUnreadChange(items.filter((item) => item.status !== 'read').length);
    } finally {
      setLoading(false);
    }
  }, [onUnreadChange]);

  useEffect(() => {
    closeButtonRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  useEffect(() => {
    void loadNotifications();
    const timer = window.setInterval(() => void loadNotifications(), 8000);
    return () => window.clearInterval(timer);
  }, [loadNotifications]);

  const markAllRead = async () => {
    const response = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (response.ok) {
      setContent((items) => items.map((item) => ({ ...item, status: 'read' })));
      onUnreadChange(0);
      onClose();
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
    const isApproval =
      Boolean(item.trip_id) &&
      (role === 'admin' || role === 'driver') &&
      /approval needed|needs approval|^Updated (to-school|to-home) trip/i.test(
        item.title,
      );
    const section = isApproval
      ? 'driver-trips'
      : item.targetSection || fallback;
    onNavigate(
      section,
      section === 'driver-trips' ? (item.trip_id ?? undefined) : undefined,
    );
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
                    {formatDateTime(item.created_at)}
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
function getFormText(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block min-w-0 max-w-full flex-1 text-sm font-bold text-foreground">
      {label}
      <div className="mt-2 min-w-0 max-w-full">{children}</div>
    </label>
  );
}
function PasswordField({
  label,
  name,
  autoComplete,
  minLength = 10,
}: {
  label: string;
  name: string;
  autoComplete: 'current-password' | 'new-password';
  minLength?: number;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="block min-w-0 max-w-full flex-1 text-sm font-bold text-foreground">
      <label htmlFor={id}>{label}</label>
      <div className="relative mt-2 min-w-0 max-w-full">
        <input
          id={id}
          name={name}
          required
          type={visible ? 'text' : 'password'}
          minLength={minLength}
          maxLength={128}
          autoComplete={autoComplete}
          className="form-control w-full pr-14"
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 grid min-w-12 place-items-center rounded-r-xl text-[#566078] transition-colors hover:bg-[#202A44]/5 hover:text-[#202A44] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#6C4BD3]"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="size-5" />
          ) : (
            <Eye aria-hidden="true" className="size-5" />
          )}
        </button>
      </div>
    </div>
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
function Status({ status }: { status?: string }) {
  const detail =
    status && Object.hasOwn(statusStyle, status)
      ? statusStyle[status as TripStatus]
      : statusStyle.awaiting;
  return (
    <span
      className={`inline-flex min-h-7 items-center rounded-full px-2.5 text-xs font-bold ${detail.className}`}
    >
      {detail.label}
    </span>
  );
}
function TripLegSummary({ trip, leg }: { trip: Trip; leg: 'school' | 'home' }) {
  const status = leg === 'school' ? trip.schoolStatus : trip.homeStatus;
  const driver = leg === 'school' ? trip.schoolDriver : trip.homeDriver;
  const transferTo =
    leg === 'school' ? trip.schoolTransferTo : trip.homeTransferTo;
  const transferBy =
    leg === 'school' ? trip.schoolTransferBy : trip.homeTransferBy;
  const transferAt =
    leg === 'school' ? trip.schoolTransferAt : trip.homeTransferAt;
  const pickupTime =
    leg === 'school' ? trip.time : trip.returnTime || trip.time;
  const routeFrom =
    leg === 'school'
      ? `${trip.schoolPickupAddress || trip.address}${trip.schoolPickupEircode || trip.eircode ? `, ${trip.schoolPickupEircode || trip.eircode}` : ''}`
      : `${trip.homePickupAddress || trip.schoolAddress || trip.school}${trip.homePickupEircode || trip.schoolEircode ? `, ${trip.homePickupEircode || trip.schoolEircode}` : ''}`;
  const routeTo =
    leg === 'school'
      ? `${trip.schoolDestinationAddress || trip.schoolAddress || trip.school}${trip.schoolDestinationEircode || trip.schoolEircode ? `, ${trip.schoolDestinationEircode || trip.schoolEircode}` : ''}`
      : `${trip.homeDestinationAddress || trip.address}${trip.homeDestinationEircode || trip.eircode ? `, ${trip.homeDestinationEircode || trip.eircode}` : ''}`;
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
        <Status status={status} />
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-[#202A44]">
        <Clock3 className="size-3.5 shrink-0" aria-hidden="true" />
        Pickup at {formatClockTime(pickupTime)}
      </p>
      <div className="text-wrap-safe mt-2 flex items-start gap-1.5 text-xs leading-5 text-[#526078]">
        <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <span>
          {routeFrom} → {routeTo}
        </span>
      </div>
      {transferTo && transferBy && (
        <p className="mt-2 text-xs font-bold leading-5 text-[#6C4BD3]">
          Trip transferred to {transferTo} by {transferBy}
          {transferAt ? ` · ${formatDateTime(transferAt)}` : ''}
        </p>
      )}
    </div>
  );
}
function TripMini({
  trip,
  onCancel,
}: {
  trip: Trip;
  onCancel?: (trip: Trip) => Promise<void>;
}) {
  return (
    <article className="overflow-hidden rounded-2xl border border-[#d6dce7] bg-white/85 shadow-[0_8px_24px_rgba(32,42,68,.08)]">
      <div className="flex flex-wrap items-start justify-between gap-2 bg-[#6C4BD3] px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="text-sm font-black text-white">
            {formatTripDate(trip.serviceDate)} · {formatClockTime(trip.time)}
          </p>
          <p className="text-wrap-safe mt-1 text-xs text-white/75">
            {trip.school}
          </p>
        </div>
        <Status status={trip.status} />
      </div>
      <div className="flex flex-wrap gap-2 px-4 pt-4">
        <DirectionBadge direction={trip.direction} />
        <span className="text-wrap-safe inline-flex min-h-7 items-center rounded-full bg-muted px-2.5 text-xs font-bold">
          {trip.children.join(' & ')}
        </span>
      </div>
      <div className="mt-3 grid gap-2 border-t border-[#eee6d4] p-4 pt-3 sm:grid-cols-2">
        {trip.direction !== 'home' && (
          <TripLegSummary trip={trip} leg="school" />
        )}
        {trip.direction !== 'school' && (
          <TripLegSummary trip={trip} leg="home" />
        )}
      </div>
      {onCancel && (
        <div className="border-t border-[#eee6d4] px-4 py-3">
          <button
            type="button"
            onClick={() => void onCancel(trip)}
            className="action-btn w-full justify-center border border-[#e6a79e] bg-white text-[#a43f30] sm:w-auto"
          >
            <Trash2 className="size-4" aria-hidden="true" /> Cancel booking
          </button>
        </div>
      )}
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
