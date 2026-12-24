#!/usr/bin/env python3
"""Run Nhur's migrations against temporary, real PostgreSQL, Supabase Auth and PostgREST.

Requires Python 3.11+, initdb/pg_ctl/psql, gotrue (or auth), postgrest and
the official migrations directory matching the Auth binary. Set
NHUR_QA_AUTH_MIGRATIONS or pass --auth-migrations. Set PATH and the system's
library search path for an extracted PostgreSQL distribution if necessary.
No Docker daemon, hosted account, SMTP, npm packages or global configuration.
"""
import argparse
import contextlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import socket
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
import uuid

from loopback_gateway import Gateway, PUBLIC_ORIGIN

ROOT = Path(__file__).resolve().parents[2]
LOOPBACK = "127.0.0.1"
OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def binary(*names):
    for name in names:
        if path := shutil.which(name):
            return path
    raise RuntimeError(f"Missing executable on PATH: {names[0]}")


def ports():
    with contextlib.ExitStack() as stack:
        sockets = [stack.enter_context(socket.socket()) for _ in range(3)]
        for sock in sockets:
            sock.bind((LOOPBACK, 0))
        return [sock.getsockname()[1] for sock in sockets]


def request(url, payload=None, token=None, *, method=None, allow=()):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    body = None if payload is None else json.dumps(payload).encode()
    query = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with OPENER.open(query, timeout=6) as response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as error:
        raw = error.read()
        if error.code in allow:
            return error.code, None
        try:
            info = json.loads(raw)
            detail = info.get("code", info.get("error_code", info.get("error", "")))
        except (ValueError, AttributeError):
            detail = ""
        raise RuntimeError(f"{query.method if method else 'HTTP'} {query.selector.split('?')[0]} failed ({error.code}, {detail})") from None


def wait_http(url, process):
    for _ in range(100):
        if process.poll() is not None:
            break
        try:
            if request(url)[0] == 200:
                return
        except (OSError, RuntimeError):
            pass
        time.sleep(0.15)
    raise RuntimeError(f"Service did not become ready at {url}")


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def check_accounts(auth, rest):
    def rpc(name, token, data=None, **kwargs):
        return request(rest + "/rpc/" + name, {} if data is None else data, token, **kwargs)

    users = []
    for label in ("owner", "member"):
        creds = {"email": f"{label}-{uuid.uuid4().hex[:12]}@example.test", "password": secrets.token_urlsafe(30)}
        request(auth + "/signup", creds)
        _, session = request(auth + "/token?grant_type=password", creds)
        require(session.get("access_token") and session.get("refresh_token"), "Missing Auth session")
        users.append((session["user"]["id"], session["access_token"]))
    (owner, a), (member, b) = users
    require(owner != member, "Auth did not allocate two users")
    require(rpc("nhur_snapshot", None, allow=(401, 403))[0] in (401, 403), "Anonymous RPC was accepted")
    print("PASS real sign-up and password login for two users, anonymous RPC denied", flush=True)

    def push(token, operation, key=None):
        rpc("nhur_apply_operation", token, {"operation_id": key or str(uuid.uuid4()), "operation": operation})

    sid, general = str(uuid.uuid4()), str(uuid.uuid4())
    create = {"type": "create_space", "generalChannelId": general, "space": {
        "id": sid, "name": "QA privado", "category": "Arte", "art": "pixel", "rules": [], "visibility": "private",
        "description": "Transient integration fixture"}}
    operation_id = str(uuid.uuid4())
    push(a, create, operation_id)
    push(a, create, operation_id)
    require(not rpc("nhur_snapshot", b)[1]["spaces"], "Private space unexpectedly visible before invitation")
    _, issued = rpc("nhur_issue_invitation", a, {"space_key": sid, "lifetime_hours": 1, "use_limit": 1})
    for _ in range(2):
        require(rpc("nhur_redeem_invitation", b, {"invite_code": issued["code"]})[1] == sid, "Redemption failed")
    require(rpc("nhur_snapshot", b)[1]["memberships"] == [sid], "Membership did not converge")
    require(rpc("nhur_list_invitations", a, {"space_key": sid})[1] == [], "Invitation capacity was not consumed")
    print("PASS private creation, retry, one-use invitation and replay across real JWTs", flush=True)

    channel = {"id": str(uuid.uuid4()), "spaceId": sid, "name": "Taller", "description": ""}
    deny = {"type": "create_channel", "channel": channel}
    require(rpc("nhur_apply_operation", b, {"operation_id": str(uuid.uuid4()), "operation": deny}, allow=(403,))[0] == 403,
            "Non-owner created a channel")
    push(a, deny)
    msg = {"id": str(uuid.uuid4()), "body": "Hola", "channelId": channel["id"], "authorId": member}
    push(b, {"type": "message", "message": msg})
    require(any(m["id"] == msg["id"] for m in rpc("nhur_snapshot", a)[1]["messages"]), "Other user's message missing")
    print("PASS owner-only channel creation and a message exchanged via PostgREST", flush=True)

    def direct(peer, body):
        return {"type": "direct_message", "peerId": peer, "messageId": str(uuid.uuid4()), "body": body}
    dm = direct(member, "Directo de prueba")
    require(rpc("nhur_apply_operation", a, {"operation_id": str(uuid.uuid4()), "operation": dm}, allow=(403,))[0] == 403,
            "Direct message accepted before recipient consent")
    require(not rpc("nhur_snapshot", b)[1]["directContacts"], "An invitation-only DM arrived without consent")
    push(b, {"type": "direct_policy", "policy": "shared"})
    dm_key = str(uuid.uuid4())
    push(a, dm, dm_key)
    push(a, dm, dm_key)
    direct_id = "dmmsg:" + dm["messageId"]
    received = [m for m in rpc("nhur_snapshot", b)[1]["messages"] if m["id"] == direct_id]
    require(len(received) == 1 and received[0]["body"] == dm["body"] and received[0]["channelId"] == "dm:" + owner,
            "The receiver did not get exactly one DM in the correct thread")
    reply = direct(owner, "Respuesta privada")
    push(b, reply)
    require(any(m["id"] == "dmmsg:" + reply["messageId"] for m in rpc("nhur_snapshot", a)[1]["messages"]),
            "Reply to the established direct conversation did not arrive")
    push(b, {"type": "block", "userId": owner})
    blocked = direct(member, "Intento bloqueado")
    require(rpc("nhur_apply_operation", a, {"operation_id": str(uuid.uuid4()), "operation": blocked},
                allow=(403,))[0] == 403, "Blocked peer could still send DMs")
    require(not any(m["id"] == direct_id for m in rpc("nhur_snapshot", b)[1]["messages"]), "Blocked DM still visible")
    push(b, {"type": "unblock", "userId": owner})
    print("PASS consent, idempotent DM delivery, reply and two-way block enforcement over HTTP", flush=True)

    entry_id, report_id = str(uuid.uuid4()), str(uuid.uuid4())
    entry = {"id": entry_id, "spaceId": sid, "authorId": member, "title": "Entrada de revisión", "body": "Contenido"}
    push(b, {"type": "entry", "entry": entry})
    push(a, {"type": "report", "report": {"id": report_id, "entryId": entry_id, "reason": "Revisar contenido"}})
    require(rpc("nhur_report_queue", b)[1] is None, "A regular member could see the moderation queue")
    queue = rpc("nhur_report_queue", a)[1]
    require([r["id"] for r in queue["open"]] == [report_id], "Owner did not receive the report")
    decision = {"report_key": report_id, "decision": "hide", "review_note": "Retirada tras revisar el contenido"}
    require(rpc("nhur_review_report", b, decision, allow=(403,))[0] == 403, "A regular member could resolve reports")
    rpc("nhur_review_report", a, decision)
    rpc("nhur_review_report", a, decision)
    closed = rpc("nhur_report_queue", a)[1]
    require(not closed["open"] and len(closed["history"]) == 1 and closed["history"][0]["outcome"] == "hide",
            "Moderation retry did not leave a single decision")
    require(not any(e["id"] == entry_id for e in rpc("nhur_snapshot", b)[1]["entries"]), "Hidden Entry remained visible")
    print("PASS owner-only review, duplicate decision and hidden content in author snapshot", flush=True)

    # The preceding Entry is the first of this author's eight writes per minute.
    for _ in range(7):
        push(b, {"type": "entry", "entry": {**entry, "id": str(uuid.uuid4())}})
    excessive = {"type": "entry", "entry": {**entry, "id": str(uuid.uuid4())}}
    require(rpc("nhur_apply_operation", b, {"operation_id": str(uuid.uuid4()), "operation": excessive},
                allow=(429,))[0] == 429, "PostgREST did not surface the Entry write limit as HTTP 429")
    print("PASS database write limit returned HTTP 429", flush=True)

    args = {"expected_account": owner, "confirmed": True}
    require(rpc("nhur_delete_account", b, args, allow=(403,))[0] == 403, "Cross-account deletion allowed")
    rpc("nhur_delete_account", a, {**args, "confirmed": False})
    rpc("nhur_delete_account", a, args)
    remaining = rpc("nhur_snapshot", b)[1]
    require(remaining["memberships"] == [sid] and any(m["id"] == msg["id"] for m in remaining["messages"]),
            "Third-party data missing after account deletion")
    require(not remaining["directContacts"] and not any(m["id"].startswith("dmmsg:") for m in remaining["messages"]),
            "A private conversation with a deleted participant survived")
    deleted_status = request(auth + "/user", token=a, allow=(401, 403, 404))[0]
    require(deleted_status != 200, "Auth still returned deleted user")
    print("PASS recent-login deletion through Auth's real sessions, other account and content retained", flush=True)


def run(temp, migrations, web_export=None):
    pg = {name: binary(name) for name in ("initdb", "pg_ctl", "psql")}
    auth_bin, rest_bin = binary("gotrue", "auth"), binary("postgrest")
    pg_port, auth_port, rest_port = ports()
    db_dir, socket_dir = temp / "database", temp / "socket"
    socket_dir.mkdir(mode=0o700)
    pw, auth_pw, rest_pw, jwt = [secrets.token_hex(32) for _ in range(4)]
    # Never propagate production connection strings, keys, Auth providers or SMTP settings.
    env = {key: os.environ[key] for key in ("PATH", "LD_LIBRARY_PATH", "DYLD_LIBRARY_PATH", "SystemRoot") if key in os.environ}
    env.update({"LC_ALL": "C", "TZ": "UTC", "PGCONNECT_TIMEOUT": "5"})
    passfile = temp / "initial-password"
    passfile.write_text(pw + "\n")
    passfile.chmod(0o600)
    logfiles = []

    def command(args, *, extra=None, sql=None):
        result = subprocess.run(args, cwd=temp, env={**env, **(extra or {})}, input=sql,
                                capture_output=True, text=True, timeout=50)
        if result.returncode:
            detail = result.stderr[-1600:]
            for value in (pw, auth_pw, rest_pw, jwt):
                detail = detail.replace(value, "<redacted>")
            raise RuntimeError(f"{Path(args[0]).name} failed: {detail}")

    def psql(sql=None, file=None):
        params = [pg["psql"], "-X", "-w", "-q", "-v", "ON_ERROR_STOP=1", "-d", "postgres",
                  "-h", str(socket_dir), "-p", str(pg_port), "-U", "postgres"]
        if file:
            params.extend(["-f", str(file)])
        command(params, extra={"PGPASSWORD": pw}, sql=sql)

    try:
        with contextlib.ExitStack() as stack:
            command([pg["initdb"], "-D", str(db_dir), "--username=postgres", "--auth=scram-sha-256",
                     "--pwfile=" + str(passfile), "--encoding=UTF8", "--locale=C"])
            passfile.unlink()
            with (db_dir / "postgresql.conf").open("a") as f:
                f.write(f"\nlisten_addresses='{LOOPBACK}'\nport={pg_port}\nunix_socket_directories='{str(socket_dir).replace(chr(39),chr(39)*2)}'\n")
            pglog = temp / "postgres.log"
            logfiles.append(pglog)
            command([pg["pg_ctl"], "-w", "-D", str(db_dir), "-l", str(pglog), "start"])
            stack.callback(command, [pg["pg_ctl"], "-w", "-D", str(db_dir), "-m", "fast", "stop"])
            psql(f"""
              create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
              create role authenticator login noinherit password '{rest_pw}';
              grant anon,authenticated to authenticator;
              create role supabase_auth_admin login password '{auth_pw}';
              create schema auth authorization supabase_auth_admin;
              grant usage on schema auth to authenticated,anon,service_role;
              alter role supabase_auth_admin set search_path=auth,public;
            """)
            auth_url, rest_url = [f"http://{LOOPBACK}:{port}" for port in (auth_port, rest_port)]
            auth_env = {
                "GOTRUE_API_HOST": LOOPBACK, "GOTRUE_API_PORT": str(auth_port),
                "API_EXTERNAL_URL": PUBLIC_ORIGIN + "/auth/v1" if web_export else auth_url,
                "GOTRUE_SITE_URL": PUBLIC_ORIGIN if web_export else auth_url, "GOTRUE_DB_DRIVER": "postgres", "GOTRUE_DB_NAMESPACE": "auth",
                "GOTRUE_DB_DATABASE_URL": f"postgres://supabase_auth_admin:{auth_pw}@{LOOPBACK}:{pg_port}/postgres?sslmode=disable",
                "GOTRUE_DB_MIGRATIONS_PATH": str(migrations), "GOTRUE_JWT_SECRET": jwt,
                "GOTRUE_JWT_AUD": "authenticated", "GOTRUE_JWT_DEFAULT_GROUP_NAME": "authenticated",
                "GOTRUE_EXTERNAL_EMAIL_ENABLED": "true", "GOTRUE_MAILER_AUTOCONFIRM": "true", "GOTRUE_LOG_LEVEL": "error",
            }

            def start(name, args, extra):
                logfile = temp / (name + ".log")
                logfiles.append(logfile)
                log = stack.enter_context(logfile.open("w"))
                proc = subprocess.Popen(args, env={**env, **extra}, cwd=temp, stdout=log, stderr=log)
                def stop():
                    if proc.poll() is None:
                        proc.send_signal(signal.SIGTERM)
                        try:
                            proc.wait(timeout=5)
                        except subprocess.TimeoutExpired:
                            proc.kill()
                            proc.wait(timeout=3)
                stack.callback(stop)
                return proc

            command([auth_bin, "migrate"], extra=auth_env)
            auth_proc = start("auth", [auth_bin, "serve"], auth_env)
            wait_http(auth_url + "/health", auth_proc)
            files = sorted((ROOT / "supabase/migrations").glob("*.sql"))
            for migration in files:
                psql(file=migration)
            rest_proc = start("postgrest", [rest_bin], {
                "PGRST_DB_URI": f"postgres://authenticator:{rest_pw}@{LOOPBACK}:{pg_port}/postgres?sslmode=disable",
                "PGRST_DB_SCHEMAS": "public", "PGRST_DB_ANON_ROLE": "anon", "PGRST_JWT_SECRET": jwt,
                "PGRST_SERVER_HOST": LOOPBACK, "PGRST_SERVER_PORT": str(rest_port),
                "PGRST_LOG_LEVEL": "error", "GHCRTS": "-N2",
            })
            wait_http(rest_url + "/", rest_proc)
            print(f"Applied all {len(files)} Nhur migrations through {files[-1].name}", flush=True)
            if web_export:
                with Gateway(web_export, auth_port, rest_port) as gateway:
                    print(f"Nhur local: {PUBLIC_ORIGIN} · base temporal vacía; Ctrl+C para cerrar.", flush=True)
                    gateway.serve_forever()
            else:
                # Verify the same route and forwarding code used for the manual web preview.
                with Gateway(None, auth_port, rest_port, port=0) as gateway:
                    thread = threading.Thread(target=gateway.serve_forever, daemon=True)
                    thread.start()
                    try:
                        origin = "http://" + gateway.authority
                        check_accounts(origin + "/auth/v1", origin + "/rest/v1")
                    finally:
                        gateway.shutdown()
                        thread.join(timeout=3)
    except Exception:
        for filename in logfiles:
            if filename.exists():
                lines = [line for line in filename.read_text(errors="replace").splitlines()
                         if re.search(r'fatal|error|panic', line, re.I)]
                if lines:
                    # Identify the service; avoid emitting request bodies, credentials or JWTs.
                    print(f"Diagnostic: {filename.name} recorded {len(lines)} error-level lines.", flush=True)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--auth-migrations", default=os.environ.get("NHUR_QA_AUTH_MIGRATIONS"))
    parser.add_argument("--tmp-dir", type=Path)
    parser.add_argument("--serve-web", type=Path, metavar="EXPORT", help="serve an Expo web export on 127.0.0.1:4186 with an empty, temporary real backend")
    args = parser.parse_args()
    if not args.auth_migrations or not (Path(args.auth_migrations) / "00_init_auth_schema.up.sql").is_file():
        parser.error("Pass --auth-migrations with the matching Supabase Auth SQL migration directory")
    if args.serve_web and not (args.serve_web / "index.html").is_file():
        parser.error("--serve-web requires an Expo export containing index.html")
    def interrupted(_signum, _frame):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, interrupted)
    try:
        with tempfile.TemporaryDirectory(prefix="nhur-qa-", dir=args.tmp_dir) as scratch:
            run(Path(scratch).resolve(), Path(args.auth_migrations).resolve(), args.serve_web)
    except KeyboardInterrupt:
        print("Procesos locales cerrados y base temporal retirada.", flush=True)
