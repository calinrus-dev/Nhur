/* global __dirname */
const http = require('node:http');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { readFile, readdir, stat } = require('node:fs/promises');
const { PGlite } = require('@electric-sql/pglite');

const host = '127.0.0.1';
const origin = 'http://' + host + ':4191';
const api = 'http://' + host + ':4190';
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon',
};

// Only these application contracts can be reached through the loopback adapter.
const rpcArguments = {
  nhur_snapshot: [],
  nhur_apply_operation: ['operation_id', 'operation'],
  nhur_report_queue: ['space_key'],
  nhur_review_report: ['report_key', 'decision', 'review_note'],
  nhur_delete_account: ['expected_account', 'confirmed'],
  nhur_issue_invitation: ['space_key', 'lifetime_hours', 'use_limit'],
  nhur_list_invitations: ['space_key'],
  nhur_revoke_invitation: ['space_key', 'invitation_id'],
  nhur_redeem_invitation: ['invite_code'],
};

async function readBody(req) {
  let value = '';
  for await (const chunk of req) {
    value += chunk;
    if (value.length > 100000) throw new Error('Payload too large');
  }
  return value ? JSON.parse(value) : {};
}

async function serveStatic(webRoot, req, res) {
  try {
    const pathname = decodeURIComponent(new URL(req.url, origin).pathname);
    let target = path.resolve(webRoot, '.' + pathname);
    if (path.relative(webRoot, target).startsWith('..')) return res.writeHead(403).end();
    try {
      if ((await stat(target)).isDirectory()) target = path.join(target, 'index.html');
    } catch {
      target += '.html';
    }
    const content = await readFile(target);
    return res.writeHead(200, {
      'content-type': mime[path.extname(target)] || 'application/octet-stream',
      'cache-control': 'no-store',
    }).end(content);
  } catch {
    return res.writeHead(404).end();
  }
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
}

async function startFixture(webRoot) {
  const db = new PGlite();
  const users = new Map(), sessions = new Map(), servers = [];
  const password = randomUUID();
  const close = async () => {
    await Promise.all(servers.filter(server => server.listening).map(server =>
      new Promise(resolve => { server.close(resolve); server.closeAllConnections(); })));
    await db.close();
  };
  try {
    await readFile(path.join(webRoot, 'index.html'), 'utf8');
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key);
      create table auth.sessions(id uuid primary key, user_id uuid references auth.users(id) on delete cascade, not_after timestamptz);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select nullif(current_setting('request.jwt.claims',true),'')::jsonb $$;
      grant usage on schema auth to anon,authenticated;`);
    const migrations = path.resolve(__dirname, '../../supabase/migrations');
    for (const file of (await readdir(migrations)).filter(f => f.endsWith('.sql')).sort())
      await db.exec(await readFile(path.join(migrations, file), 'utf8'));
    for (const name of ['alice', 'bob', 'carol']) {
      const user = { id: randomUUID(), email: name + '@local.invalid', aud: 'authenticated', role: 'authenticated',
        created_at: new Date().toISOString(), user_metadata: {}, app_metadata: { provider: 'email', providers: ['email'] } };
      users.set(user.email, user);
      await db.query('insert into auth.users(id) values ($1)', [user.id]);
    }

    const adapter = http.createServer(async (req, res) => {
      const send = (status, data) => {
        res.writeHead(status, {
          'content-type': 'application/json', 'access-control-allow-origin': origin,
          'access-control-allow-headers': 'authorization,apikey,content-type,accept,prefer,x-client-info,x-supabase-api-version,accept-profile,content-profile',
          'access-control-allow-methods': 'GET,POST,OPTIONS', 'cache-control': 'no-store', vary: 'Origin',
        }).end(data === undefined ? undefined : JSON.stringify(data));
      };
      try {
        if (req.headers.origin && req.headers.origin !== origin) return send(403, {});
        if (req.method === 'OPTIONS') return send(204);
        const url = new URL(req.url, api), body = await readBody(req);
        if (req.method === 'POST' && url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
          const user = users.get(body.email);
          if (!user || body.password !== password || !(await db.query('select id from auth.users where id=$1', [user.id])).rows.length)
            return send(400, { error: 'invalid_grant', message: 'Credenciales inválidas' });
          const accessToken = randomUUID(), sessionId = randomUUID();
          const claims = { sub: user.id, session_id: sessionId, amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }] };
          await db.query('insert into auth.sessions(id,user_id) values($1,$2)', [sessionId, user.id]);
          sessions.set(accessToken, { user, claims });
          return send(200, { user, access_token: accessToken, token_type: 'bearer', refresh_token: randomUUID(), expires_in: 3600 });
        }
        const token = (req.headers.authorization || '').slice(7);
        const session = sessions.get(token);
        if (req.method === 'POST' && url.pathname === '/auth/v1/logout') {
          if (session) {
            sessions.delete(token);
            await db.query('delete from auth.sessions where id=$1', [session.claims.session_id]);
          }
          return send(204);
        }
        if (!session || !(await db.query('select id from auth.sessions where id=$1', [session.claims.session_id])).rows.length)
          return send(401, { message: 'Authentication required' });
        if (url.pathname === '/auth/v1/user') return send(200, session.user);
        const name = url.pathname.split('/').at(-1);
        if (req.method !== 'POST' || url.pathname !== '/rest/v1/rpc/' + name || !Object.hasOwn(rpcArguments, name))
          return send(404, {});
        const params = rpcArguments[name];
        const sql = 'select public.' + name + '(' + params.map((_, i) => '$' + (i + 1)).join(',') + ') as result';
        const result = await db.transaction(async tx => {
          await tx.exec('set local role authenticated');
          await tx.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
            [session.user.id, JSON.stringify(session.claims)]);
          return (await tx.query(sql, params.map(key => body[key]))).rows[0].result;
        });
        return result === undefined || result === '' ? send(204) : send(200, result);
      } catch (error) {
        return send(400, { code: error.code || 'LOCAL', message: error.message });
      }
    });
    const web = http.createServer((req, res) => serveStatic(webRoot, req, res));
    servers.push(adapter, web);
    await listen(adapter, 4190);
    await listen(web, 4191);
    return { origin, api, password, users, db, close };
  } catch (error) {
    await close();
    throw error;
  }
}

module.exports = { startFixture };
