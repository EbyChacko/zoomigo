'use client';

import { useState } from 'react';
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
  CircleEuro,
  Clock3,
  CreditCard,
  Home,
  MapPin,
  Menu,
  MessageCircle,
  MoreHorizontal,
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

type Trip = {
  id: number;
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
};

const initialTrips: Trip[] = [
  {
    id: 1,
    date: 'Tomorrow',
    shortDate: '11 Sep',
    time: '07:45',
    returnTime: '14:35',
    school: 'St. Brigid’s Primary',
    parent: 'Aoife Murphy',
    children: ['Finn', 'Niamh'],
    address: '14 Willow Park',
    eircode: 'D06 W2H4',
    direction: 'both',
    status: 'accepted',
    driver: 'Jamie O’Connor',
    total: 20,
    paid: 10,
  },
  {
    id: 2,
    date: 'Monday',
    shortDate: '14 Sep',
    time: '08:10',
    school: 'Gaelscoil na Mara',
    parent: 'Siobhán Kelly',
    children: ['Rían'],
    address: '8 Seaview Terrace',
    eircode: 'A96 K2P1',
    direction: 'school',
    status: 'awaiting',
    driver: 'Jamie O’Connor',
    total: 5,
    paid: 0,
  },
  {
    id: 3,
    date: 'Tuesday',
    shortDate: '15 Sep',
    time: '15:05',
    school: 'Oakwood Community School',
    parent: 'David Byrne',
    children: ['Ella', 'Max'],
    address: '23 Meadow Close',
    eircode: 'D14 F8V2',
    direction: 'home',
    status: 'accepted',
    driver: 'Jamie O’Connor',
    total: 10,
    paid: 0,
  },
  {
    id: 4,
    date: 'Wednesday',
    shortDate: '16 Sep',
    time: '07:55',
    school: 'St. Brigid’s Primary',
    parent: 'Meabh Walsh',
    children: ['Saoirse'],
    address: '41 Orchard Lane',
    eircode: 'D06 C9R3',
    direction: 'school',
    status: 'completed',
    driver: 'Luca Rossi',
    total: 5,
    paid: 5,
  },
];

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

export default function HomePage() {
  const [role, setRole] = useState<Role>('parent');
  const [trips, setTrips] = useState(initialTrips);
  const [price, setPrice] = useState(5);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unread, setUnread] = useState(3);
  const [mobileNav, setMobileNav] = useState(false);
  const [toast, setToast] = useState('');

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2800);
  };

  const updateTrip = (id: number, patch: Partial<Trip>, message: string) => {
    setTrips((items) =>
      items.map((trip) => (trip.id === id ? { ...trip, ...patch } : trip)),
    );
    notify(message);
  };

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <a href="#dashboard-content" className="skip-link">
        Skip to main content
      </a>
      <Header
        role={role}
        setRole={setRole}
        unread={unread}
        onNotifications={() => {
          setNotificationsOpen(true);
          setUnread(0);
        }}
        onMenu={() => setMobileNav(!mobileNav)}
      />
      <div className="mx-auto grid max-w-[1500px] lg:grid-cols-[224px_minmax(0,1fr)]">
        <Sidebar
          role={role}
          open={mobileNav}
          onClose={() => setMobileNav(false)}
        />
        <section
          id="dashboard-content"
          className="min-w-0 px-4 py-7 sm:px-6 lg:px-10 lg:py-10"
        >
          {role === 'parent' && (
            <ParentDashboard
              trips={trips}
              price={price}
              onBook={(trip) => {
                setTrips((items) => [trip, ...items]);
                notify('Trip requested — your driver has been notified.');
              }}
            />
          )}
          {role === 'driver' && (
            <DriverDashboard trips={trips} updateTrip={updateTrip} />
          )}
          {role === 'admin' && (
            <AdminDashboard
              trips={trips}
              price={price}
              setPrice={setPrice}
              updateTrip={updateTrip}
              notify={notify}
            />
          )}
        </section>
      </div>
      {notificationsOpen && (
        <NotificationPanel
          role={role}
          onClose={() => setNotificationsOpen(false)}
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

function Header({
  role,
  setRole,
  unread,
  onNotifications,
  onMenu,
}: {
  role: Role;
  setRole: (role: Role) => void;
  unread: number;
  onNotifications: () => void;
  onMenu: () => void;
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-white/95 backdrop-blur-xl">
      <div className="mx-auto flex h-20 max-w-[1500px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            aria-label="Open menu"
            onClick={onMenu}
            className="icon-button lg:hidden"
          >
            <Menu className="size-5" />
          </button>
          <div className="grid size-11 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-[0_4px_0_#c79d16]">
            <CarFront className="size-5" strokeWidth={2.4} />
          </div>
          <div className="hidden sm:block">
            <p className="font-heading text-xl font-bold leading-none tracking-tight">
              SchoolRun
            </p>
            <p className="mt-1 hidden text-xs font-bold uppercase tracking-[.12em] text-muted-foreground sm:block">
              Safe rides, happy days
            </p>
          </div>
        </div>
        <div
          className="flex rounded-xl border border-[#e3d6b5] bg-white p-1"
          aria-label="Preview account role"
        >
          {(['parent', 'driver', 'admin'] as Role[]).map((item) => (
            <button
              key={item}
              onClick={() => setRole(item)}
              aria-pressed={role === item}
              className={`min-h-11 rounded-lg px-2.5 py-2 text-xs font-bold capitalize transition sm:px-5 sm:text-sm ${role === item ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-muted'}`}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            aria-label="Open notifications"
            onClick={onNotifications}
            className="icon-button relative"
          >
            <Bell className="size-[18px]" />
            {unread > 0 && (
              <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-destructive text-xs font-bold text-white ring-2 ring-white">
                {unread}
              </span>
            )}
          </button>
          <button className="hidden min-h-11 items-center gap-2 rounded-xl border border-border bg-white py-1.5 pl-1.5 pr-3 text-sm font-bold transition hover:bg-muted sm:flex">
            <span className="grid size-7 place-items-center rounded-lg bg-[#e4f2cd] text-xs">
              {role === 'parent' ? 'AM' : role === 'driver' ? 'JO' : 'AT'}
            </span>
            <span>
              {role === 'parent'
                ? 'Aoife Murphy'
                : role === 'driver'
                  ? 'Jamie O’Connor'
                  : 'Admin'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}

function Sidebar({
  role,
  open,
  onClose,
}: {
  role: Role;
  open: boolean;
  onClose: () => void;
}) {
  const menus = {
    parent: [
      ['Overview', Home],
      ['My trips', CarFront],
      ['Children', Users],
      ['Payments', CreditCard],
    ],
    driver: [
      ['Today’s route', Route],
      ['Trip requests', Bell],
      ['My trips', CarFront],
      ['Collections', WalletCards],
    ],
    admin: [
      ['Dashboard', Home],
      ['Trips', CalendarDays],
      ['Accounts', Users],
      ['Schools', School],
      ['Pricing', CircleEuro],
      ['Audit log', ShieldCheck],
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
        className={`${open ? 'translate-x-0' : '-translate-x-full'} fixed inset-y-0 left-0 z-50 flex w-[268px] flex-col border-r border-white/10 bg-[#173d25] px-4 pb-6 pt-20 text-white transition-transform lg:sticky lg:top-20 lg:z-20 lg:min-h-[calc(100dvh-5rem)] lg:w-auto lg:translate-x-0 lg:pt-7`}
      >
        <button
          onClick={onClose}
          aria-label="Close menu"
          className="absolute right-4 top-4 grid size-9 place-items-center rounded-xl bg-white lg:hidden"
        >
          <X className="size-4" />
        </button>
        <nav className="space-y-1.5" aria-label={`${role} navigation`}>
          {menus[role].map(([label, Icon], index) => (
            <button
              key={label}
              onClick={onClose}
              className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-base font-bold transition ${index === 0 ? 'bg-white text-[#173d25] shadow-md' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}
            >
              <Icon className="size-[18px]" />
              {label}
            </button>
          ))}
        </nav>
        <div className="mt-auto rounded-2xl border border-white/15 bg-white/10 p-5 text-white">
          <p className="text-sm font-bold text-white/70">SchoolRun support</p>
          <p className="mt-1 text-sm font-extrabold">
            Help is always close by.
          </p>
          <button className="mt-4 min-h-11 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground">
            Contact support
          </button>
        </div>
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
    <section className="tomorrow-card relative mb-7 overflow-hidden rounded-3xl bg-[#173d25] p-6 text-white shadow-[0_14px_40px_rgba(23,61,37,.18)] sm:p-8">
      <Image
        src="/schoolrun-hero.png"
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
        <div className="flex min-w-[240px] items-center gap-3 rounded-2xl bg-white p-3 text-[#25331f] shadow-xl">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#ffe38a] text-base font-bold text-[#173d25]">
            {accountRole === 'driver' ? 'AM' : 'JO'}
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
                : 'Toyota Prius • 08-D-2145'}
            </p>
          </div>
          <ChevronRight className="size-4 text-[#83917a]" />
        </div>
      </div>
    </section>
  );
}

function ParentDashboard({
  trips,
  price,
  onBook,
}: {
  trips: Trip[];
  price: number;
  onBook: (trip: Trip) => void;
}) {
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(
    new Date(2026, 8, 18),
  );
  const [direction, setDirection] = useState<Direction>('both');
  const [children, setChildren] = useState(2);
  const [school, setSchool] = useState('St. Brigid’s Primary');
  const [address, setAddress] = useState('14 Willow Park');
  const [eircode, setEircode] = useState('D06 W2H4');
  const total = price * children * (direction === 'both' ? 2 : 1);
  const myTrips = trips.filter((trip) => trip.parent === 'Aoife Murphy');

  const book = () =>
    onBook({
      id: Date.now(),
      date: 'Friday',
      shortDate: selectedDate ? `${selectedDate.getDate()} Sep` : '18 Sep',
      time: '07:45',
      returnTime: direction === 'both' ? '14:35' : undefined,
      school,
      parent: 'Aoife Murphy',
      children: children === 1 ? ['Finn'] : ['Finn', 'Niamh'],
      address,
      eircode,
      direction,
      status: 'awaiting',
      driver: 'Awaiting confirmation',
      total,
      paid: 0,
    });

  return (
    <>
      <PageTitle
        eyebrow="Parent dashboard"
        title="Good afternoon, Aoife"
        subtitle="Plan the school week in a few easy taps."
        side={
          <select
            value={school}
            onChange={(e) => setSchool(e.target.value)}
            className="h-10 rounded-xl border border-[#eadfbd] bg-white px-3 text-xs font-bold outline-none"
          >
            <option>St. Brigid’s Primary</option>
            <option>Gaelscoil na Mara</option>
            <option>Oakwood Community School</option>
          </select>
        }
      />
      <TomorrowCard accountRole="parent" trip={myTrips[0]} />
      <div className="grid gap-5 xl:grid-cols-[minmax(360px,1.05fr)_minmax(330px,.95fr)]">
        <Card>
          <CardHeading
            title="Choose a day"
            subtitle="Tap a date to book a school run."
            badge="September"
          />
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={setSelectedDate}
            className="mx-auto w-full p-0 [--cell-size:clamp(38px,7vw,52px)]"
            classNames={{
              root: 'w-full',
              month: 'w-full',
              month_grid: 'w-full',
              today: 'bg-[#e9f5d8] text-[#2f6d3a] font-extrabold',
              selected:
                'rounded-xl bg-primary text-[#2e2a20] shadow-[0_4px_0_#d7a500]',
            }}
          />
          <div className="mt-5 flex flex-wrap gap-4 border-t border-border pt-4 text-sm font-bold text-muted-foreground">
            <Legend color="#6aad55" label="Confirmed" />
            <Legend color="#f0b927" label="Awaiting driver" />
            <Legend color="#e56853" label="Unavailable" />
          </div>
        </Card>
        <Card>
          <p className="text-sm font-bold uppercase tracking-[.12em] text-primary">
            New booking
          </p>
          <h2 className="mt-1 font-heading text-2xl font-bold">
            Friday, 18 September
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Who’s travelling and where are they going?
          </p>
          <fieldset className="mt-5">
            <legend className="mb-2 text-sm font-bold">Trip direction</legend>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(directionStyle) as Direction[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setDirection(value)}
                  aria-pressed={direction === value}
                  className={`min-h-16 rounded-xl border-2 px-3 py-2 text-sm font-bold transition ${direction === value ? directionStyle[value].className + ' shadow-sm' : 'border-border bg-white text-muted-foreground hover:bg-muted'}`}
                >
                  {directionStyle[value].short}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Field label="Children">
              <select
                value={children}
                onChange={(e) => setChildren(Number(e.target.value))}
                className="form-control"
              >
                <option value="1">1 child</option>
                <option value="2">2 children</option>
              </select>
            </Field>
            <Field label="Pickup time">
              <input
                type="time"
                defaultValue="07:45"
                className="form-control"
              />
            </Field>
          </div>
          <div className="mt-4 grid grid-cols-[1fr_120px] gap-3">
            <Field label="Pickup address">
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="form-control"
              />
            </Field>
            <Field label="Eircode">
              <input
                value={eircode}
                onChange={(e) => setEircode(e.target.value.toUpperCase())}
                className="form-control"
              />
            </Field>
          </div>
          <div className="mt-5 flex items-center justify-between rounded-xl bg-[#fff7d8] p-3">
            <div>
              <p className="text-sm font-bold text-[#6d5815]">
                Estimated total
              </p>
              <p className="text-xs text-[#7a735f]">
                {children} {children === 1 ? 'child' : 'children'} ×{' '}
                {direction === 'both' ? 2 : 1}{' '}
                {direction === 'both' ? 'trips' : 'trip'} × {euro.format(price)}
              </p>
            </div>
            <strong className="text-2xl font-bold tabular-nums">
              {euro.format(total)}
            </strong>
          </div>
          <PrimaryButton onClick={book}>
            Request this school run <ChevronRight className="size-4" />
          </PrimaryButton>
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
  updateTrip,
}: {
  trips: Trip[];
  updateTrip: (id: number, patch: Partial<Trip>, message: string) => void;
}) {
  const active = trips.filter(
    (trip) => trip.driver === 'Jamie O’Connor' && trip.status !== 'completed',
  );
  const due = active.reduce((sum, trip) => sum + trip.total - trip.paid, 0);
  return (
    <>
      <PageTitle
        eyebrow="Driver dashboard"
        title="Ready for the road, Jamie?"
        subtitle="Your route, requests and collections in one place."
        side={
          <span className="flex items-center gap-2 rounded-xl bg-[#e3f3d7] px-3 py-2 text-xs font-extrabold text-[#2f6d3a]">
            <i className="size-2 rounded-full bg-[#4f9b49]" /> Available today
          </span>
        }
      />
      <TomorrowCard accountRole="driver" trip={active[0]} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Today’s legs" value="4" icon={Route} tone="yellow" />
        <Stat
          label="Pending requests"
          value={String(active.filter((t) => t.status === 'awaiting').length)}
          icon={Bell}
          tone="orange"
        />
        <Stat
          label="Completed this week"
          value="12"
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
          subtitle="New requests also appear as simulated WhatsApp alerts."
          badge={`${active.length} active`}
        />
        <div className="space-y-3">
          {active.map((trip) => (
            <div
              key={trip.id}
              className="rounded-2xl border border-[#eee4cd] bg-[#fffcf5] p-4"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
                <div className="flex min-w-[92px] items-center gap-3 lg:block">
                  <p className="text-lg font-black">{trip.time}</p>
                  <p className="text-xs font-bold text-muted-foreground">
                    {trip.shortDate}
                  </p>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>{trip.children.join(' & ')}</strong>
                    <Status status={trip.status} />
                    <DirectionBadge direction={trip.direction} />
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <MapPin className="size-3.5" />
                    {trip.address}, {trip.eircode} → {trip.school}
                  </p>
                  <p className="mt-1 text-xs font-bold text-[#56644e]">
                    Parent: {trip.parent} · {trip.children.length}{' '}
                    {trip.children.length === 1 ? 'child' : 'children'} ·{' '}
                    {euro.format(trip.total)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {trip.status === 'awaiting' && (
                    <>
                      <button
                        onClick={() =>
                          updateTrip(
                            trip.id,
                            { status: 'accepted' },
                            'Trip accepted. Aoife has been notified.',
                          )
                        }
                        className="action-btn bg-[#2f6d3a] text-white"
                      >
                        <Check className="size-4" />
                        Accept
                      </button>
                      <button
                        onClick={() =>
                          updateTrip(
                            trip.id,
                            { status: 'declined' },
                            'Trip declined. The parent has been notified.',
                          )
                        }
                        className="action-btn border border-[#e6a79e] bg-white text-[#a94335]"
                      >
                        <X className="size-4" />
                        Decline
                      </button>
                    </>
                  )}
                  <button
                    onClick={() =>
                      updateTrip(
                        trip.id,
                        { status: 'transferred', driver: 'Luca Rossi' },
                        'Trip transferred to Luca Rossi.',
                      )
                    }
                    className="action-btn border border-[#ded5bd] bg-white"
                  >
                    <ArrowRightLeft className="size-4" />
                    Transfer
                  </button>
                  {trip.paid < trip.total && (
                    <button
                      onClick={() =>
                        updateTrip(
                          trip.id,
                          { paid: trip.total },
                          `Payment of ${euro.format(trip.total - trip.paid)} marked received.`,
                        )
                      }
                      className="action-btn border border-[#bed7b2] bg-[#f4fbef] text-[#2f6d3a]"
                    >
                      <CircleEuro className="size-4" />
                      Paid
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeading
            title="Today’s route"
            subtitle="Optimised pickup order"
          />
          <div className="route-line mt-5 space-y-5">
            {active.slice(0, 3).map((trip, i) => (
              <div key={trip.id} className="relative flex gap-3">
                <span className="relative z-10 grid size-8 shrink-0 place-items-center rounded-full bg-[#fff0b0] text-xs font-black ring-4 ring-white">
                  {i + 1}
                </span>
                <div>
                  <p className="text-sm font-black">
                    {trip.time} · {trip.children.join(' & ')}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {trip.address} → {trip.school}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeading
            title="Collection summary"
            subtitle="Payments recorded this month"
          />
          <div className="mt-4 space-y-3">
            {active.slice(0, 3).map((trip) => (
              <div
                key={trip.id}
                className="flex items-center justify-between rounded-xl bg-[#faf7ec] p-3"
              >
                <div>
                  <p className="text-sm font-black">{trip.parent}</p>
                  <p className="text-xs text-muted-foreground">
                    Paid {euro.format(trip.paid)} of {euro.format(trip.total)}
                  </p>
                </div>
                <strong
                  className={
                    trip.total === trip.paid
                      ? 'text-[#3c7a3f]'
                      : 'text-[#b25b28]'
                  }
                >
                  {euro.format(trip.total - trip.paid)} due
                </strong>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}

function AdminDashboard({
  trips,
  price,
  setPrice,
  updateTrip,
  notify,
}: {
  trips: Trip[];
  price: number;
  setPrice: (n: number) => void;
  updateTrip: (id: number, patch: Partial<Trip>, message: string) => void;
  notify: (message: string) => void;
}) {
  const [accountType, setAccountType] = useState<'parent' | 'driver'>('parent');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [accountCount, setAccountCount] = useState(42);
  const unpaid = trips.reduce((sum, t) => sum + t.total - t.paid, 0);
  const addAccount = () => {
    if (!name || !email)
      return notify('Add a name and email address to create the account.');
    setAccountCount((n) => n + 1);
    setName('');
    setEmail('');
    notify(
      `${accountType === 'driver' ? 'Driver' : 'Parent'} account created and invitation sent.`,
    );
  };
  return (
    <>
      <PageTitle
        eyebrow="Admin control centre"
        title="Everything is running smoothly."
        subtitle="Manage every school, family, driver and euro from here."
        side={
          <button className="action-btn border border-[#dfd4b8] bg-white">
            <Settings className="size-4" />
            System settings
          </button>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-5">
        <Stat
          label="Trips this week"
          value={String(trips.length + 84)}
          icon={CarFront}
          tone="yellow"
        />
        <Stat label="Active drivers" value="12" icon={Users} tone="green" />
        <Stat
          label="Parent accounts"
          value={String(accountCount)}
          icon={ShieldCheck}
          tone="blue"
        />
        <Stat
          label="Awaiting driver"
          value={String(trips.filter((t) => t.status === 'awaiting').length)}
          icon={Clock3}
          tone="orange"
        />
        <Stat
          label="Outstanding"
          value={euro.format(unpaid + 385)}
          icon={WalletCards}
          tone="red"
        />
      </div>
      {trips.some((t) => t.status === 'declined') && (
        <div className="mb-5 flex flex-col justify-between gap-3 rounded-2xl border border-[#f0b2a9] bg-[#fff1ed] p-4 sm:flex-row sm:items-center">
          <div className="flex gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#fbd5ce] text-[#b44434]">
              <AlertTriangle className="size-5" />
            </span>
            <div>
              <p className="text-sm font-black">Trip needs attention</p>
              <p className="text-xs text-[#805c55]">
                A driver declined and no replacement is currently assigned.
              </p>
            </div>
          </div>
          <button className="action-btn bg-[#b94d3c] text-white">
            Reassign now
          </button>
        </div>
      )}
      <div className="grid gap-5 xl:grid-cols-[1.45fr_.85fr]">
        <Card>
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <CardHeading
              title="Trip operations"
              subtitle="All schools and statuses"
            />
            <div className="flex gap-2">
              <button className="action-btn border border-[#dfd5bc] bg-white">
                <Search className="size-4" />
                Search
              </button>
              <button className="action-btn bg-[#2f6d3a] text-white">
                <Plus className="size-4" />
                New trip
              </button>
            </div>
          </div>
          <div className="mt-4 overflow-x-auto">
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
                {trips.map((trip) => (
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
                        aria-label="Trip actions"
                        onClick={() =>
                          updateTrip(
                            trip.id,
                            { driver: 'Luca Rossi', status: 'transferred' },
                            'Trip manually reassigned to Luca Rossi.',
                          )
                        }
                        className="grid size-11 place-items-center rounded-xl transition-colors hover:bg-muted"
                      >
                        <MoreHorizontal className="size-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <div className="space-y-5">
          <Card>
            <CardHeading
              title="Create an account"
              subtitle="Admins add parents and drivers."
            />
            <div className="mt-4 grid grid-cols-2 gap-2">
              {(['parent', 'driver'] as const).map((type) => (
                <button
                  key={type}
                  onClick={() => setAccountType(type)}
                  aria-pressed={accountType === type}
                  className={`min-h-11 rounded-xl border px-3 py-2 text-sm font-bold capitalize transition-colors ${accountType === type ? 'border-[#79a26d] bg-[#e8f4dc] text-[#2f6d3a]' : 'border-border bg-white hover:bg-muted'}`}
                >
                  {type}
                </button>
              ))}
            </div>
            <div className="mt-4 space-y-3">
              <Field label="Full name">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Nora Doyle"
                  className="form-control"
                />
              </Field>
              <Field label="Email address">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.ie"
                  className="form-control"
                />
              </Field>
              <Field
                label={
                  accountType === 'driver'
                    ? 'Assigned school'
                    : 'Primary school'
                }
              >
                <select className="form-control">
                  <option>St. Brigid’s Primary</option>
                  <option>Gaelscoil na Mara</option>
                  <option>Oakwood Community School</option>
                </select>
              </Field>
            </div>
            <PrimaryButton onClick={addAccount}>
              <UserRoundPlus className="size-4" />
              Create {accountType} account
            </PrimaryButton>
          </Card>
          <Card>
            <CardHeading
              title="Pricing"
              subtitle="Default price per child, per one-way trip."
            />
            <div className="mt-4 flex items-end gap-3">
              <Field label="Default fare">
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 font-black">
                    €
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="0.5"
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="form-control pl-7"
                  />
                </div>
              </Field>
              <button
                onClick={() =>
                  notify(`Default fare updated to ${euro.format(price)}.`)
                }
                className="mb-px h-11 rounded-xl bg-[#2f6d3a] px-4 text-xs font-extrabold text-white"
              >
                Save price
              </button>
            </div>
            <p className="mt-3 rounded-xl bg-[#fff7d8] p-3 text-xs text-[#766a48]">
              Two children travelling both ways:{' '}
              <strong className="text-foreground">
                {euro.format(price * 4)}
              </strong>
            </p>
          </Card>
        </div>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeading title="Schools" subtitle="3 active locations" />
          <div className="mt-4 space-y-3">
            {[
              'St. Brigid’s Primary',
              'Gaelscoil na Mara',
              'Oakwood Community School',
            ].map((school, i) => (
              <div
                key={school}
                className="flex items-center justify-between rounded-xl bg-[#faf7ec] p-3"
              >
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-xl bg-[#e4f1d5]">
                    <School className="size-4 text-[#2f6d3a]" />
                  </span>
                  <div>
                    <p className="text-sm font-black">{school}</p>
                    <p className="text-xs text-muted-foreground">
                      {i === 1 ? '08:30–15:00' : '08:45–14:35'} · Europe/Dublin
                    </p>
                  </div>
                </div>
                <ChevronRight className="size-4 text-muted-foreground" />
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeading
            title="Recent audit activity"
            subtitle="A traceable record of every important change."
          />
          <div className="mt-4 space-y-4">
            {[
              [
                'Payment received',
                'Jamie marked €10.00 received from Aoife Murphy',
                '8 min ago',
              ],
              [
                'Driver transfer',
                'Trip #1042 transferred from Jamie to Luca',
                '42 min ago',
              ],
              [
                'Pricing updated',
                'Admin changed Gaelscoil na Mara fare to €6.00',
                'Yesterday',
              ],
            ].map(([title, body, time]) => (
              <div key={title} className="flex gap-3">
                <span className="mt-1 size-2 shrink-0 rounded-full bg-[#70a855]" />
                <div className="flex-1">
                  <p className="text-sm font-black">{title}</p>
                  <p className="text-xs text-muted-foreground">{body}</p>
                </div>
                <span className="text-sm font-bold text-muted-foreground">
                  {time}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}

function NotificationPanel({
  role,
  onClose,
}: {
  role: Role;
  onClose: () => void;
}) {
  const content =
    role === 'driver'
      ? [
          [
            'New trip request',
            'Rían Kelly · Mon 14 Sep at 08:10',
            'WhatsApp simulated',
          ],
          [
            'Payment reminder',
            '€20.00 is still due from David Byrne',
            '25 min ago',
          ],
          ['Route updated', 'Tomorrow’s pickup order has changed', '1 hr ago'],
        ]
      : role === 'admin'
        ? [
            [
              'Driver unavailable',
              'Jamie declined trip #1048',
              'Needs attention',
            ],
            [
              'New account active',
              'Parent invite accepted by Siobhán Kelly',
              '18 min ago',
            ],
            [
              'Payment received',
              '€10.00 recorded by Jamie O’Connor',
              '42 min ago',
            ],
          ]
        : [
            [
              'Driver confirmed',
              'Jamie O’Connor accepted tomorrow’s trip',
              'Just now',
            ],
            [
              'Payment received',
              'Your €10.00 payment has been recorded',
              '18 min ago',
            ],
            [
              'Trip transferred',
              'Tuesday’s driver is now Luca Rossi',
              'Yesterday',
            ],
          ];
  return (
    <>
      <button
        aria-label="Close notifications"
        onClick={onClose}
        className="fixed inset-0 z-50 bg-black/20 backdrop-blur-[2px]"
      />
      <aside className="fixed inset-y-0 right-0 z-[60] w-full max-w-md overflow-y-auto bg-background p-6 shadow-2xl sm:p-8">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-[.12em] text-primary">
              Inbox
            </p>
            <h2 className="mt-1 text-2xl font-bold">Notifications</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="grid size-9 place-items-center rounded-xl border border-[#e5dac0] bg-white"
          >
            <X className="size-4" />
          </button>
        </div>
        <button className="mt-4 text-xs font-extrabold text-[#2f6d3a]">
          Mark all as read
        </button>
        <div className="mt-5 space-y-3">
          {content.map(([title, body, time], i) => (
            <article
              key={title}
              className={`rounded-2xl border p-4 ${i === 0 ? 'border-[#c8ddaF] bg-[#f2f9e9]' : 'border-[#eadfbd] bg-white'}`}
            >
              <div className="flex gap-3">
                <span
                  className={`grid size-10 shrink-0 place-items-center rounded-xl ${i === 0 ? 'bg-[#dcefc9] text-[#2f6d3a]' : 'bg-[#f6efdc] text-[#796e51]'}`}
                >
                  {title.includes('trip') ||
                  title.includes('Driver') ||
                  title.includes('Route') ? (
                    <CarFront className="size-4" />
                  ) : (
                    <CircleEuro className="size-4" />
                  )}
                </span>
                <div>
                  <p className="text-base font-bold">{title}</p>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    {body}
                  </p>
                  <p className="mt-2 flex items-center gap-1 text-sm font-bold text-primary">
                    {time === 'WhatsApp simulated' && (
                      <MessageCircle className="size-3" />
                    )}
                    {time}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
        <div className="mt-6 rounded-2xl bg-[#2f6d3a] p-4 text-white">
          <div className="flex items-center gap-2">
            <MessageCircle className="size-4 text-[#cde7b8]" />
            <p className="text-base font-bold">WhatsApp-ready</p>
          </div>
          <p className="mt-1 text-xs leading-5 text-[#d9ead0]">
            Alerts are simulated in this release. The notification adapter is
            ready to connect to WhatsApp Business later.
          </p>
        </div>
      </aside>
    </>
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
    <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div>
        <p className="text-sm font-bold uppercase tracking-[.12em] text-primary">
          {eyebrow}
        </p>
        <h1 className="mt-1 font-heading text-3xl font-bold tracking-tight sm:text-4xl">
          {title}
        </h1>
        <p className="mt-2 text-base text-muted-foreground">{subtitle}</p>
      </div>
      {side}
    </div>
  );
}
function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-border bg-white p-5 shadow-[0_10px_30px_rgba(35,51,38,.07)] sm:p-6 ${className}`}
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
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="font-heading text-xl font-bold">{title}</h2>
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
}: {
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-base font-bold text-primary-foreground shadow-sm transition-colors hover:bg-[#1b4929] active:bg-[#143b21]"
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
function TripMini({ trip }: { trip: Trip }) {
  return (
    <article className="rounded-2xl border border-[#eee4cd] bg-[#fffcf5] p-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-black">
            {trip.shortDate} · {trip.time}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{trip.school}</p>
        </div>
        <Status status={trip.status} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <DirectionBadge direction={trip.direction} />
        <span className="inline-flex min-h-7 items-center rounded-full bg-muted px-2.5 text-xs font-bold">
          {trip.children.join(' & ')}
        </span>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-[#eee6d4] pt-3">
        <div>
          <p className="text-sm text-muted-foreground">Driver</p>
          <p className="mt-1 text-sm font-bold">{trip.driver}</p>
        </div>
        <div className="text-right">
          <p className="text-sm text-muted-foreground">Balance</p>
          <p className="mt-1 text-sm font-bold tabular-nums">
            {euro.format(trip.total - trip.paid)}
          </p>
        </div>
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
      <p className="text-xl font-bold tabular-nums sm:text-2xl">{value}</p>
      <p className="text-sm text-muted-foreground">{label}</p>
    </article>
  );
}
