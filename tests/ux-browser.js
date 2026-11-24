// Run with playwright-cli run-code --filename tests/ux-browser.js against a local server.
/* eslint-disable no-unused-expressions -- Playwright CLI evaluates this function. */
async (page) => {
  page.setDefaultTimeout(6000);
  await page.unrouteAll();
  const base = 'http://127.0.0.1:3138/';
  let mode = 'profile-down';
  let role = 'parent';
  let tripsDown = false;
  let verificationDown = true;
  const fees = { fees: [], payments: [] };
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/profile') {
      if (mode === 'profile-down') return route.fulfill({ status: 503, body: 'Unavailable' });
      if (mode === 'signed-out') return route.fulfill({ status: 401, json: { status: 'signed_out' } });
      return route.fulfill({ json: { id: 42, role, status: 'approved', fullName: 'Test User' } });
    }
    if (path === '/api/auth/login') return route.abort();
    if (path === '/api/signup/verify') {
      if (verificationDown) return route.fulfill({ status: 502, body: 'Unavailable' });
      return route.fulfill({ status: 201, json: { status: 'pending', emailVerified: true } });
    }
    if (path === '/api/trips' && tripsDown) return route.fulfill({ status: 503, json: {} });
    const responses = {
      '/api/catalog': { schools: [], drivers: [], children: [] },
      '/api/fees': fees,
      '/api/auth/setup-admin': { available: false },
      '/api/signup': { verificationRequired: true, email: 'test@example.com', resendAfterSeconds: 60 },
    };
    return route.fulfill({ json: responses[path] ?? [] });
  });

  async function profileRecovery() {
    await page.goto(base);
    await page.getByRole('main').getByRole('alert').waitFor({ timeout: 4000 });
    mode = 'signed-out';
    await page.getByRole('button', { name: 'Try again' }).click();
    await page.getByRole('button', { name: 'Log in securely' }).waitFor();
  }

  async function loginRecovery() {
    mode = 'signed-out';
    await page.goto(base);
    const email = page.getByLabel('Email address');
    await email.fill('test@example.com');
    await page.getByLabel('Password', { exact: true }).fill('example-password');
    await page.getByRole('button', { name: 'Log in securely' }).click();
    await page.getByRole('main').getByRole('alert').waitFor({ timeout: 4000 });
    if (!(await page.getByRole('button', { name: 'Log in securely' }).isEnabled()))
      throw new Error('Login remained disabled after a request failure');
    if ((await email.inputValue()) !== 'test@example.com')
      throw new Error('Login lost the entered email');
  }

  async function dashboardRecovery() {
    mode = 'approved';
    tripsDown = true;
    await page.goto(base + '?section=parent-children');
    await page.getByRole('main').getByRole('alert').waitFor({ timeout: 4000 });
    tripsDown = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await page.getByRole('heading', { name: 'Kids details', exact: true }).waitFor({ timeout: 5000 });
  }

  async function signupRecovery() {
    mode = 'signed-out';
    await page.setViewportSize({ width: 375, height: 760 });
    await page.goto(base);
    await page.getByRole('button', { name: 'Sign up', exact: true }).click();
    await page.getByLabel('Full name').fill('Test User');
    await page.getByLabel('Mobile number').fill('0870000000');
    await page.getByLabel('Email address').fill('test@example.com');
    await page.getByLabel('Password', { exact: true }).fill('example-password123');
    await page.getByLabel('Confirm password', { exact: true }).fill('example-password123');
    await page.getByRole('button', { name: 'Email verification', exact: true }).click();
    const code = page.getByLabel('Verification code');
    await code.fill('123456');
    const verify = page.getByRole('button', { name: 'Verify email and create account' });
    await verify.click();
    await page.getByRole('main').getByRole('alert').waitFor();
    if ((await code.inputValue()) !== '123456') throw new Error('Verification lost the entered code');
    verificationDown = false;
    await verify.click();
    await page.getByRole('heading', { name: 'Approval pending' }).waitFor();
  }

  async function responsiveNavigation() {
    mode = 'approved';
    tripsDown = false;
    for (const [width, height, accountRole, section] of [
      [375, 760, 'parent', 'parent-booking'],
      [768, 900, 'driver', 'driver-trips'],
      [1440, 900, 'admin', 'admin-dashboard'],
    ]) {
      role = accountRole;
      await page.setViewportSize({ width, height });
      await page.goto(base + '?section=' + section);
      await page.locator('#dashboard-content').waitFor();
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
        throw new Error('Horizontal overflow at ' + width + 'px');
      if (width < 1024) {
        const menu = page.getByRole('button', { name: 'Open menu', exact: true });
        await menu.click();
        const close = page.getByRole('button', { name: 'Close menu', exact: true });
        await close.waitFor();
        if (!(await close.evaluate((button) => button === document.activeElement)))
          throw new Error('Mobile menu did not move focus inside');
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        if (!(await close.evaluate((button) => button === document.activeElement)))
          throw new Error('Tab did not wrap inside the mobile menu');
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Close menu', exact: true }).waitFor({ state: 'hidden', timeout: 4000 });
        if (!(await menu.evaluate((button) => button === document.activeElement)))
          throw new Error('Mobile menu did not restore keyboard focus');
      }
    }
  }

  const failures = [];
  for (const check of [profileRecovery, loginRecovery, dashboardRecovery, signupRecovery, responsiveNavigation]) {
    try {
      await check();
      console.log('PASS ' + check.name);
    } catch (error) {
      failures.push(check.name + ' (' + page.url() + '): ' + error.message);
    }
  }
  if (failures.length) throw new Error(failures.join('\n'));
  return '5 browser scenarios passed';
}
