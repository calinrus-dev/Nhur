// Exercise an isolated local Nhur + GoTrue + PostgREST instance.
// This creates a disposable test account in that instance.
const { chromium } = require('playwright');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const origin = 'http://127.0.0.1:4186';
const button = (p, name) => p.getByRole('button', { name, exact: true });
const input = (p, name) => p.getByLabel(name, { exact: true });
const reply = (p, path) => p.waitForResponse(r =>
  r.url().split('?')[0] === origin + path && r.request().method() === 'POST', { timeout: 30000 });

async function localBrowserContext(browser) {
  const context = await browser.newContext({
    viewport: { width: 1120, height: 860 }, locale: 'es-ES', reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin || ['data:', 'blob:'].includes(url.protocol)
      ? route.continue() : route.abort();
  });
  return context;
}

async function registerAndLogin(page, displayName) {
  const email = 'nhur-qa-' + randomUUID() + '@example.com';
  const password = 'A4!' + randomUUID();
  await page.goto(origin);
  // Static HTML precedes hydration. Wait for the interactive login form.
  await button(page, 'Entrar').click({ trial: true });
  assert.equal(new URL(page.url()).search, '');
  await button(page, 'Crear cuenta').click();
  await input(page, 'Correo electrónico').fill(email);
  await input(page, 'Contraseña').fill(password);
  const [signup] = await Promise.all([reply(page, '/auth/v1/signup'), button(page, 'Crear cuenta').click()]);
  assert.ok(signup.ok(), 'Signup returned HTTP ' + signup.status());
  // This is the account-provider remount regression. Signing up opens onboarding.
  await page.waitForURL('**/onboarding');
  await input(page, 'Tu nombre visible').fill(displayName);
  await button(page, 'Continuar').click();
  await button(page, 'Continuar').click();
  const write = page.waitForResponse(r => new URL(r.url()).pathname === '/rest/v1/rpc/nhur_apply_operation'
    && r.request().method() === 'POST' && r.request().postDataJSON()?.operation?.type === 'profile' && r.ok());
  await Promise.all([write, button(page, 'Entrar en Nhur').click()]);
  await page.waitForURL('**/global');

  await page.goto(origin + '/settings');
  await page.getByRole('tab', { name: 'Cuenta', exact: true }).click();
  await button(page, 'Cerrar sesión').click();
  await page.waitForURL(origin + '/');
  await page.reload();
  await button(page, 'Entrar').click({ trial: true });
  assert.equal(new URL(page.url()).search, '');
  await input(page, 'Correo electrónico').fill(email);
  await input(page, 'Contraseña').fill(password);
  const [token] = await Promise.all([reply(page, '/auth/v1/token'), button(page, 'Entrar').click()]);
  assert.ok(token.ok(), 'Login returned HTTP ' + token.status());
  await page.waitForURL('**/global');
}

module.exports = { origin, localBrowserContext, registerAndLogin };

if (require.main === module) {
  (async () => {
    const browser = await chromium.launch({ headless: true });
    try {
      const context = await localBrowserContext(browser);
      const page = await context.newPage();
      await registerAndLogin(page, 'Nhur QA');
      console.log('GoTrue signup, onboarding, clean landing and existing-account login passed.');
    } finally {
      await browser.close();
    }
  })().catch(error => {
    // Never include account information, tokens or form input in the test log.
    console.error('Registration regression failed (' + error.name + ').');
    process.exitCode = 1;
  });
}
