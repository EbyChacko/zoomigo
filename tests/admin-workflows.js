/* eslint-disable no-unused-expressions -- Playwright CLI evaluates this function. */
async (page) => {
  const base = 'http://127.0.0.1:3138';
  await page.unrouteAll();
  page.setDefaultTimeout(5000);
  const day = new Date();
  day.setDate(day.getDate() + 1);
  const serviceDate = new Intl.DateTimeFormat('en-CA').format(day);
  const trip = {
    id: 85,
    serviceDate,
    direction: 'school',
    children: ['Test Child'],
    childIds: [2],
    parent: 'Test Family',
    parentId: 3,
    school: 'Test School',
    time: '08:00',
    status: 'unattended',
    schoolStatus: 'unattended',
    driver: 'Test Driver',
    schoolDriver: 'Test Driver',
    schoolDriverId: 4,
    address: 'Test Road',
    total: 5,
    paid: 0,
  };
  const assignedTrip = {
    ...trip,
    id: 86,
    children: ['Assigned Child'],
    schoolMine: true,
    status: 'awaiting',
    schoolStatus: 'awaiting',
    schoolDriverId: 42,
  };
  const fee = {
    id: 2,
    tripId: 85,
    parentId: 3,
    driverId: 4,
    parentName: 'Test Family',
    driverName: 'Test Driver',
    childName: 'Test Child',
    direction: 'school',
    amount: 5,
    paid: 0,
    balance: 5,
    status: 'due',
    serviceDate,
  };
  let failRender = false;
  await page.route('**/api/**', async (route) => {
    const { pathname, search } = new URL(route.request().url());
    const responses = {
      '/api/profile': {
        role: 'admin',
        status: 'approved',
        id: 42,
        fullName: 'Test Admin',
      },
      '/api/trips': failRender
        ? { unexpected: 'response' }
        : [trip, assignedTrip],
      '/api/catalog': {
        schools: [{ id: 1, name: 'Test School', price: 5 }],
        children: [],
        drivers: [],
      },
      '/api/admin/signups': [],
      '/api/fees': search
        ? { fees: [], payments: [] }
        : { fees: [fee], payments: [] },
      '/api/notifications': [
        {
          id: 12,
          trip_id: 86,
          title: 'To-school trip approval needed',
          body: 'Please review this booking.',
          status: 'delivered',
          created_at: Date.now(),
          targetSection: 'driver-trips',
        },
      ],
    };
    return route.fulfill({
      json:
        route.request().method() === 'PATCH'
          ? { ok: true, unread: 0 }
          : (responses[pathname] ?? []),
    });
  });
  const cases = [
    async function mobileCalendar() {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(base + '/?section=admin-dashboard');
      await page.getByRole('heading', { name: 'Choose a date' }).waitFor();
      if (await page.getByText('Signup approvals', { exact: true }).count())
        throw new Error('Empty signups section is visible');
      await page.locator('.booking-dot').first().getByRole('button').click();
      const dialog = page.getByRole('dialog');
      await dialog.getByText('Test Child', { exact: true }).waitFor();
      const card = dialog.getByRole('article').filter({ hasText: 'Test Child' });
      await card.locator('header').getByText('Test Child', { exact: true }).waitFor();
      await card.locator('header').getByText('Test Family', { exact: true }).waitFor();
      if (await card.getByRole('button', { name: /completed|cancel to school/i }).count())
        throw new Error('Unattended card has extra status actions');
      await card.getByRole('button', { name: /confirm to school/i }).click();
      await page.getByRole('dialog', { name: /confirm unattended trip/i }).waitFor();
      await page.getByRole('button', { name: 'Go back' }).click();
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.locator('.booking-dot').first().getByRole('button').click();
      const item = page.getByRole('button', { name: /view trip for test child/i });
      await item.waitFor();
      if (await dialog.count())
        throw new Error('Desktop showed a mobile modal');
      await item.click();
      await page.getByRole('dialog').getByText('Test Child', { exact: true }).waitFor();
    },
    async function driverMobileCalendar() {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(base + '/?section=driver-trips');
      await page.locator('.booking-dot').first().getByRole('button').click();
      const dayDialog = page.getByRole('dialog', { name: /bookings on/i });
      await dayDialog.getByText('Assigned Child', { exact: true }).waitFor();
      if (await dayDialog.getByText('Test Child', { exact: true }).count())
        throw new Error('Driver popup showed an unassigned child');
      await dayDialog.getByRole('button', { name: 'View trip details' }).click();
      await page.getByRole('dialog', { name: 'Assigned Child' })
        .getByRole('button', { name: 'Confirm trip' }).waitFor();
    },
    async function notificationDeepLink() {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(base + '/?section=admin-dashboard');
      await page.getByRole('button', { name: /open notifications/i }).click();
      await page.getByRole('button', { name: /trip approval needed/i }).click();
      await page
        .getByRole('dialog', { name: 'Assigned Child' })
        .getByRole('button', { name: 'Confirm trip' })
        .waitFor();
      if (!page.url().includes('section=driver-trips'))
        throw new Error('Driver dashboard deep link missing');
    },
    async function schoolsDisclosure() {
      await page.goto(base + '/?section=admin-schools');
      await page.getByRole('heading', { name: 'Test School' }).waitFor();
      if (await page.getByLabel('School name *').count())
        throw new Error('School form is visible before opening');
      await page
        .getByRole('button', { name: 'Add a school', exact: true })
        .click();
      await page.getByLabel('School name *').waitFor();
      await page.getByRole('button', { name: 'Close form' }).click();
      await page.getByRole('button', { name: 'Edit school' }).click();
      if (
        (await page.getByLabel('School name *').inputValue()) !== 'Test School'
      )
        throw new Error('Edit form lost the school name');
    },
    async function balanceDrilldown() {
      await page.goto(base + '/?section=fees-payments');
      await page
        .getByRole('button', { name: /Test Family.*Test Driver/i })
        .click();
      await page
        .getByRole('tab', { name: 'Owed to me', selected: true })
        .waitFor();
      await page
        .getByText('Showing trips and payments for Test Family', {
          exact: true,
        })
        .waitFor();
      if ((await page.getByLabel('Parent and driver').inputValue()) !== '3:4')
        throw new Error('Wrong receipt account');
    },
    async function missingPage() {
      await page.goto(base + '/missing-zoomigo-page');
      await page.getByRole('heading', { name: 'Page not found' }).waitFor();
      await page.getByRole('link', { name: 'Go to Zoomigo home' }).click();
      await page.waitForURL(base + '/');
    },
    async function errorRecovery() {
      failRender = true;
      await page.goto(base + '/?section=admin-dashboard');
      await page
        .getByRole('heading', { name: 'Something went wrong' })
        .waitFor();
      await page.getByRole('link', { name: 'Go to Zoomigo home' }).waitFor();
      failRender = false;
      await page.getByRole('button', { name: 'Try again' }).click();
      await page.getByRole('heading', { name: 'Booking calendar' }).waitFor();
    },
  ];
  const errors = [];
  for (const scenario of cases) {
    try {
      await scenario();
    } catch (error) {
      errors.push(scenario.name + ': ' + error.message);
    }
  }
  if (errors.length) throw new Error(errors.join('\n'));
  return '7 admin and driver workflow scenarios passed';
}
