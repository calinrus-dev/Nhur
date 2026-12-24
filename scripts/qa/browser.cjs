/* global __dirname */
// Requires optional Playwright and Chromium on the QA host.
const { chromium } = require('playwright');
const path = require('node:path');
const assert = require('node:assert/strict');
const { mkdir, writeFile } = require('node:fs/promises');
const { startFixture } = require('./local-fixture.cjs');

const repository = path.resolve(__dirname, '../..');
const output = path.resolve(process.env.NHUR_QA_OUTPUT || path.join(repository, 'artifacts/qa/results'));
const web = path.resolve(process.argv[2] || path.join(repository, 'artifacts/qa/web'));
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const label = (page, name) => page.getByLabel(name, { exact: true });
const text = (page, name) => page.getByText(name, { exact: true }).filter({ visible: true }).first();
const tab = (page, name) => page.getByRole('tab', { name, exact: true });
const shot = (page, name) => page.screenshot({ path: path.join(output, name + '.png') });

function rpc(page, name, type) {
  return page.waitForResponse(res => res.request().method() === 'POST' && res.url().endsWith('/rpc/' + name)
    && res.ok() && (!type || res.request().postDataJSON()?.operation?.type === type), { timeout: 40000 });
}

async function login(browser, fixture, name, evidence, pages) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 840 }, locale: 'es-ES', reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (![fixture.origin, fixture.api].includes(url.origin) && !['blob:', 'data:'].includes(url.protocol)) {
      evidence.errors.push('External request blocked: ' + url.hostname);
      return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  pages.push(page);
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => evidence.errors.push(name + ': ' + error.message));
  page.on('response', res => {
    const url = new URL(res.url());
    if (url.origin !== fixture.api || res.request().method() === 'OPTIONS') return;
    const call = { account: name, endpoint: url.pathname, status: res.status() };
    if (url.pathname.endsWith('nhur_apply_operation')) call.operation = res.request().postDataJSON()?.operation?.type;
    evidence.calls.push(call);
  });
  await page.goto(fixture.origin);
  // Static inputs exist before hydration. Wait for the enabled client form.
  await btn(page, 'Entrar').click({ trial: true });
  await label(page, 'Correo electrónico').fill(name + '@local.invalid');
  await label(page, 'Contraseña').fill(fixture.password);
  await Promise.all([rpc(page, 'nhur_snapshot'), btn(page, 'Entrar').click()]);
  await page.waitForURL('**/global');
  return page;
}

async function createSpace(page, origin, name, privateSpace = false) {
  await page.goto(origin + '/spaces');
  await btn(page, 'Crear Entorno').click();
  await label(page, 'Nombre del Entorno').fill(name);
  await label(page, 'Descripción').fill('Cuaderno de dibujo y práctica compartida.');
  if (privateSpace) await btn(page, 'Privado').click();
  await Promise.all([rpc(page, 'nhur_apply_operation', 'create_space'), btn(page, 'Crear Entorno').last().click()]);
  await page.waitForURL(/\/space\?/);
  return page.url();
}

async function joinPublic(page, origin, name) {
  await page.goto(origin + '/spaces');
  await page.getByRole('link', { name: 'Explorar ' + name }).click();
  await Promise.all([rpc(page, 'nhur_apply_operation', 'join'), btn(page, 'Unirme al Entorno').click()]);
}

async function publish(page, spaceUrl, title) {
  await page.goto(spaceUrl);
  await page.getByRole('link', { name: 'Crear Entrada', exact: true }).click();
  await label(page, 'Título de la Entrada').fill(title);
  await label(page, 'Texto del bloque 1').fill('Muestra de acuarela publicada desde la interfaz.');
  await btn(page, 'Publicar').click();
  await Promise.all([rpc(page, 'nhur_apply_operation', 'entry'), btn(page, 'Publicar Entrada').click()]);
  await page.waitForURL(/\/entry\?/);
  await text(page, title).waitFor();
  return page.url();
}

async function reportFlow(fixture, alice, bob) {
  const name = 'Taller de acuarela', title = 'Estudio del cielo';
  const spaceUrl = await createSpace(alice, fixture.origin, name);
  await joinPublic(bob, fixture.origin, name);
  await shot(bob, '01-miembro');
  const entryUrl = await publish(bob, spaceUrl, title);
  await shot(bob, '02-publicada');
  await alice.goto(entryUrl);
  await btn(alice, 'Reportar Entrada').click();
  await label(alice, 'Motivo del reporte').fill('Solicito revisar la muestra.');
  await Promise.all([rpc(alice, 'nhur_apply_operation', 'report'), btn(alice, 'Guardar reporte').click()]);
  await alice.goto(fixture.origin + '/settings');
  await tab(alice, 'Privacidad').click();
  await btn(alice, 'Revisar reporte').click();
  await label(alice, 'Motivo de la decisión').fill('La muestra se retira tras su revisión.');
  await shot(alice, '03-revision');
  await Promise.all([rpc(alice, 'nhur_review_report'), btn(alice, 'Ocultar Entrada y cerrar reporte').click()]);
  await text(alice, 'Entrada oculta y reporte cerrado.').waitFor();
  await text(alice, 'La muestra se retira tras su revisión.').waitFor();
  await shot(alice, '04-historial');
  await Promise.all([rpc(bob, 'nhur_snapshot'), bob.reload()]);
  await text(bob, 'Entrada no disponible.').waitFor();
  assert.equal(await text(bob, title).count(), 0);
  await shot(bob, '05-retirada');
  await bob.goto(fixture.origin + '/settings');
  const [noGrant] = await Promise.all([rpc(bob, 'nhur_report_queue'), tab(bob, 'Privacidad').click()]);
  assert.equal(await noGrant.json(), null);
  await btn(bob, 'Actualizar cola').waitFor({ state: 'hidden' });
}

async function redeemPrivateInvitation(fixture, alice, bob) {
  const name = 'Cuaderno privado';
  const spaceUrl = await createSpace(alice, fixture.origin, name, true);
  await tab(alice, 'Gestión').click();
  await Promise.all([rpc(alice, 'nhur_issue_invitation'), btn(alice, 'Generar código').click()]);
  const code = await alice.getByText(/^[0-9a-f]{64}$/).innerText();
  await Promise.all([rpc(bob, 'nhur_snapshot'), bob.goto(fixture.origin + '/spaces')]);
  assert.equal(await bob.getByRole('link', { name: 'Explorar ' + name }).count(), 0);
  await btn(bob, 'Usar invitación').click();
  await label(bob, 'Código de invitación').fill(code);
  await Promise.all([rpc(bob, 'nhur_redeem_invitation'), btn(bob, 'Canjear invitación').click()]);
  await btn(bob, 'Abrir Entorno').click();
  await bob.waitForURL(spaceUrl);
  await bob.getByRole('link', { name: 'Crear Entrada' }).waitFor();
  await shot(bob, '06-entorno-privado');
}

async function directConversation(fixture, alice, bob) {
  await bob.goto(fixture.origin + '/settings');
  await tab(bob, 'Privacidad').click();
  await Promise.all([rpc(bob, 'nhur_apply_operation', 'direct_policy'), btn(bob, 'Miembros de mis Entornos').click()]);
  const line = 'Tengo lista la acuarela.', reply = 'La veo, gracias.';
  await alice.goto(fixture.origin + '/chats?view=Directos');
  await alice.getByRole('button', { name: /Conversación privada/ }).click();
  await label(alice, 'Mensaje').fill(line);
  await Promise.all([rpc(alice, 'nhur_apply_operation', 'direct_message'), btn(alice, 'Enviar mensaje').click()]);
  await bob.goto(fixture.origin + '/chats?view=Directos');
  await bob.getByRole('button', { name: /Conversación privada/ }).click();
  await text(bob, line).waitFor();
  await label(bob, 'Mensaje').fill(reply);
  await Promise.all([rpc(bob, 'nhur_apply_operation', 'direct_message'), btn(bob, 'Enviar mensaje').click()]);
  await Promise.all([rpc(alice, 'nhur_snapshot'), alice.reload()]);
  await text(alice, reply).waitFor();
  await shot(alice, '07-directo');
}

async function eraseAccount(fixture, carol, bob) {
  const name = 'Archivo de la cuenta desechable';
  const spaceUrl = await createSpace(carol, fixture.origin, name);
  const ownUrl = await publish(carol, spaceUrl, 'Obra de la cuenta desechable');
  await joinPublic(bob, fixture.origin, name);
  const survivingTitle = 'Obra de otro miembro';
  const survivingUrl = await publish(bob, spaceUrl, survivingTitle);
  await carol.goto(fixture.origin + '/settings');
  await tab(carol, 'Cuenta').click();
  await btn(carol, 'Eliminar mi cuenta').click();
  assert.ok(await btn(carol, 'Eliminar definitivamente').isDisabled());
  await label(carol, 'Escribe ELIMINAR para confirmar').fill('ELIMINAR');
  await btn(carol, 'Eliminar definitivamente').click();
  await carol.waitForURL(fixture.origin + '/');
  await btn(carol, 'Entrar').waitFor();
  const id = fixture.users.get('carol@local.invalid').id;
  assert.equal((await fixture.db.query('select id from auth.users where id=$1', [id])).rows.length, 0);
  assert.equal((await fixture.db.query('select id from nhur_private.entries where author_id=$1', [id])).rows.length, 0);
  const spaceId = new URL(spaceUrl).searchParams.get('space');
  assert.equal((await fixture.db.query('select owner_id from nhur_private.spaces where id=$1', [spaceId])).rows[0].owner_id, null);
  await Promise.all([rpc(bob, 'nhur_snapshot'), bob.goto(ownUrl)]);
  await text(bob, 'Entrada no disponible.').waitFor();
  await bob.goto(survivingUrl);
  await text(bob, survivingTitle).waitFor();
  await shot(bob, '08-contenido-conservado');
}

async function main() {
  await mkdir(output, { recursive: true });
  const fixture = await startFixture(web);
  let browser;
  const pages = [], evidence = { passed: false, checks: [], calls: [], errors: [] };
  try {
    browser = await chromium.launch({ headless: true });
    const alice = await login(browser, fixture, 'alice', evidence, pages);
    const bob = await login(browser, fixture, 'bob', evidence, pages);
    await reportFlow(fixture, alice, bob);
    evidence.checks.push('Public membership, publishing, reporting, scoped review, hidden Entry');
    await redeemPrivateInvitation(fixture, alice, bob);
    evidence.checks.push('Private Entorno concealed until a valid invitation is redeemed');
    await directConversation(fixture, alice, bob);
    evidence.checks.push('Consent to a shared-space contact, send a private text, recipient reads and replies');
    const carol = await login(browser, fixture, 'carol', evidence, pages);
    const [thirdParty] = await Promise.all([
      rpc(carol, 'nhur_snapshot'), carol.goto(fixture.origin + '/chats?view=Directos'),
    ]);
    const isolated = await thirdParty.json();
    assert.deepEqual(isolated.messages.filter(message => message.channelId.startsWith('dm:')), []);
    assert.deepEqual(isolated.directContacts, []);
    await eraseAccount(fixture, carol, bob);
    evidence.checks.push('Account deletion, owned data removed, other member publication retained');
    assert.deepEqual(evidence.errors, []);
    assert.ok(evidence.calls.every(c => c.status < 400), 'Unexpected failed adapter request');
    evidence.passed = true;
    console.log('QA passed: ' + evidence.checks.join('. '));
  } catch (error) {
    for (const [i, page] of pages.entries()) {
      await shot(page, 'failure-' + i).catch(() => {});
      console.error(new URL(page.url()).pathname, (await page.locator('body').innerText()).slice(-950));
    }
    throw error;
  } finally {
    await browser?.close();
    await fixture.close();
    await writeFile(path.join(output, 'result.json'), JSON.stringify(evidence, null, 2));
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
