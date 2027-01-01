import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Synthetic Auth responses exercise the real browser client, cookies and pages.
// These are regression gates; they do not assert hosted Auth or email availability.
const base = process.env.TEST_BASE_URL || 'http://localhost:3109';
const browser = await chromium.launch({ headless: true });
const uid = '96000000-0000-0000-0000-000000000001';
const user = { id: uid, aud: 'authenticated', role: 'authenticated', email: 'synthetic@example.invalid', app_metadata: {}, user_metadata: { role: 'patient' }, created_at: new Date().toISOString() };
const jwt = [{ alg: 'HS256', typ: 'JWT' }, { sub: uid, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }, 'synthetic'].map((v, i) => i === 2 ? v : Buffer.from(JSON.stringify(v)).toString('base64url')).join('.');
const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Expose-Headers': 'X-Supabase-Api-Version', 'X-Supabase-Api-Version': '2024-01-01' };

async function fixture(viewport, state = {}) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let logins = 0, claims = 0;
  await page.route('https://synthetic.example.invalid/**', async route => {
    const request = route.request(), url = new URL(request.url());
    let status = 200, body = null;
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (url.pathname.endsWith('/token')) {
      logins++;
      assert.equal(request.postDataJSON().email, user.email);
      if (state.authError) { status = 400; body = { code: state.authError, msg: 'Synthetic rejection' }; }
      else body = { access_token: jwt, refresh_token: 'synthetic-refresh', expires_in: 3600, token_type: 'bearer', user };
    } else if (url.pathname.endsWith('/user')) body = user;
    else if (url.pathname.endsWith('/profiles')) {
      if (state.profileError) { status = 403; body = { code: '42501', message: 'PRIVATE_PROVIDER_DETAIL' }; }
      else body = { id: uid, role: state.clinician ? 'clinician' : 'patient', full_name: 'Synthetic' };
    } else if (url.pathname.endsWith('/rpc/claim_patient_invite')) {
      claims++;
      status = 400;
      body = { code: 'P0001', message: state.claimError || 'Invitation expired' };
    } else if (url.pathname.endsWith('/patients')) body = { id: '96000000-0000-0000-0000-000000000002', patient_profile_id: uid, display_name: 'Synthetic Patient' };
    else body = url.searchParams.get('limit') === '1' ? null : [];
    await route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return { context, page, errors, counts: () => ({ logins, claims }) };
}

async function submit(page) {
  await page.getByLabel('Email', { exact: true }).fill('SYNTHETIC@EXAMPLE.INVALID');
  await page.getByLabel('Password', { exact: true }).fill('SyntheticPassword!2027');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
}

try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    // Checkpoint 1: a new pilot account can finish setup and later use /login.
    const onboardingState = { authError: 'invalid_credentials' };
    const onboarding = await fixture(viewport, onboardingState);
    let signups = 0;
    await onboarding.page.route('**/api/patient-invitations/pilot-signup', async route => {
      signups++;
      assert.equal(route.request().postDataJSON().token, 'a'.repeat(64));
      onboardingState.authError = undefined;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ created: true }) });
    });
    await onboarding.page.goto(base + '/join#token=' + 'a'.repeat(64) + '&mode=pilot');
    await onboarding.page.getByLabel('Patient email').fill(user.email);
    await onboarding.page.getByLabel('Password', { exact: true }).fill('SyntheticPassword!2027');
    await onboarding.page.getByRole('button', { name: 'Continue', exact: true }).click();
    await onboarding.page.getByRole('heading', { name: 'Hi, Synthetic' }).waitFor();
    assert.equal(signups, 1);
    await onboarding.page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await onboarding.page.waitForURL('**/login');
    await submit(onboarding.page);
    await onboarding.page.getByRole('heading', { name: 'Hi, Synthetic' }).waitFor();
    assert.deepEqual(onboarding.errors, []);
    await onboarding.context.close();

    // Checkpoint 2: independent devices, persistent cookie session and logout.
    const sessions = [];
    for (let device = 0; device < 2; device++) {
      const f = await fixture(viewport);
      sessions.push(f);
      await f.page.goto(base + '/login?check=manual');
      await submit(f.page);
      await f.page.getByRole('heading', { name: 'Hi, Synthetic' }).waitFor();
      await f.page.reload();
      await f.page.getByRole('heading', { name: 'Hi, Synthetic' }).waitFor();
      await f.page.goto(base + '/login');
      await f.page.waitForURL('**/patient');
      assert.equal(f.counts().logins, 1, 'resume and refresh must not request another password login');
      assert.deepEqual(f.errors, []);
    }
    for (const f of sessions) {
      await f.page.getByRole('button', { name: 'Sign out', exact: true }).click();
      await f.page.waitForURL('**/login');
      await f.context.close();
    }

    for (const code of ['invalid_credentials', 'email_not_confirmed']) {
      const state = { authError: code }, f = await fixture(viewport, state);
      await f.page.goto(base + '/login?check=manual');
      await submit(f.page);
      await f.page.getByRole('alert').filter({ hasText: code }).waitFor();
      assert.equal(new URL(f.page.url()).pathname, '/login');
      assert(await f.page.getByRole('button', { name: 'Log in', exact: true }).isEnabled());
      assert.deepEqual(f.errors, []);
      await f.context.close();
    }

    // A database outage after accepted credentials must allow a safe retry.
    const state = { profileError: true }, f = await fixture(viewport, state);
    await f.page.goto(base + '/login?check=manual');
    await submit(f.page);
    await f.page.getByRole('alert').filter({ hasText: 'account access could not be checked' }).waitFor();
    assert(!(await f.page.locator('body').innerText()).includes('PRIVATE_PROVIDER_DETAIL'));
    assert(await f.page.getByRole('button', { name: 'Log in', exact: true }).isEnabled());
    state.profileError = false;
    await f.page.getByRole('button', { name: 'Log in', exact: true }).click();
    await f.page.getByRole('heading', { name: 'Hi, Synthetic' }).waitFor();
    assert.deepEqual(f.errors, []);
    await f.context.close();

    // Old invitation state cannot block a returning patient's normal login.
    const stale = await fixture(viewport);
    await stale.context.addInitScript(() => localStorage.setItem('moveFreePatientInvite', 'synthetic-stale-invite'));
    await stale.page.goto(base + '/login?check=manual');
    await submit(stale.page);
    await stale.page.getByRole('heading', { name: 'Hi, Synthetic' }).waitFor();
    assert.equal(stale.counts().claims, 1);
    assert.equal(await stale.page.evaluate(() => localStorage.getItem('moveFreePatientInvite')), null);
    assert.deepEqual(stale.errors, []);
    await stale.context.close();

    // Optional invitation storage must not stop cookie-backed authentication.
    const blocked = await fixture(viewport);
    await blocked.context.addInitScript(() => {
      Storage.prototype.getItem = () => { throw new DOMException('Blocked', 'SecurityError'); };
      Storage.prototype.removeItem = () => { throw new DOMException('Blocked', 'SecurityError'); };
    });
    await blocked.page.goto(base + '/login?check=manual');
    await submit(blocked.page);
    await blocked.page.getByRole('heading', { name: 'Hi, Synthetic' }).waitFor();
    assert.deepEqual(blocked.errors, []);
    await blocked.context.close();
  }
  console.log('PASS: mobile/desktop new pilot setup then normal login; returning-patient login, two independent browsers, refresh, resume, logout, rejected credentials, account lookup retry, stale invitations and blocked optional storage. Hosted Auth mocked.');
} finally {
  await browser.close();
}
