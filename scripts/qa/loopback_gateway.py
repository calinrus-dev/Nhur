"""Same-origin gateway for the disposable Nhur QA services. Standard library only."""
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import mimetypes
from pathlib import Path
import shutil
from urllib.parse import unquote, urlsplit

HOST = "127.0.0.1"
PORT = 4186
PUBLIC_ORIGIN = f"http://{HOST}:{PORT}"
PUBLIC_KEY = "sb_publishable_nhur_loopback"
MAX_BODY = 1024 * 1024


class Gateway(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, root, auth_port, rest_port, port=PORT):
        self.root = Path(root).resolve() if root else None
        self.upstreams = {"/auth/v1": auth_port, "/rest/v1": rest_port}
        super().__init__((HOST, port), Handler)
        self.authority = f"{HOST}:{self.server_port}"


class Handler(BaseHTTPRequestHandler):
    server_version = "NhurQA"
    sys_version = ""

    def log_message(self, *args):
        # A request path, body or Authorization header may contain a credential.
        pass

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def dispatch(self):
        if self.headers.get("Host") != self.server.authority:
            return self.send_error(403)
        parts = urlsplit(self.path)
        if parts.scheme or parts.netloc or parts.fragment or not parts.path.startswith("/"):
            return self.send_error(400)
        for prefix, port in self.server.upstreams.items():
            if parts.path == prefix or parts.path.startswith(prefix + "/"):
                origin = self.headers.get("Origin")
                if (origin and origin != "http://" + self.server.authority) or self.headers.get("Sec-Fetch-Site") == "cross-site":
                    return self.send_error(403)
                suffix = parts.path[len(prefix):] or "/"
                target = suffix + ("?" + parts.query if parts.query else "")
                return self.proxy(port, prefix, target)
        if self.command not in ("GET", "HEAD") or self.server.root is None:
            return self.send_error(404)
        return self.asset(parts.path)

    def proxy(self, port, prefix, target):
        if self.headers.get("Transfer-Encoding"):
            return self.send_error(411)
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return self.send_error(400)
        if not 0 <= size <= MAX_BODY:
            return self.send_error(413)
        headers = {}
        for key in ("Content-Type", "Accept", "Authorization", "Prefer", "Range", "Range-Unit",
                    "Accept-Profile", "Content-Profile", "X-Client-Info", "X-Supabase-Api-Version"):
            if value := self.headers.get(key):
                headers[key] = value
        # The client SDK sends its publishable key as a bearer before sign-in.
        # PostgREST takes the anonymous role for requests without a user JWT.
        if headers.get("Authorization") == "Bearer " + PUBLIC_KEY:
            del headers["Authorization"]
        headers.update({"X-Forwarded-Host": self.server.authority, "X-Forwarded-Proto": "http"})
        conn = http.client.HTTPConnection(HOST, port, timeout=15)
        try:
            with_body = size > 0 or self.command in ("POST", "PUT", "PATCH")
            conn.request(self.command, target, body=self.rfile.read(size) if with_body else None, headers=headers)
            response = conn.getresponse()
            self.send_response(response.status)
            for key in ("Content-Type", "Content-Length", "Content-Range", "Content-Location", "Preference-Applied",
                        "WWW-Authenticate", "Retry-After", "ETag"):
                if value := response.getheader(key):
                    self.send_header(key, value)
            if redirect := response.getheader("Location"):
                internal = f"http://{HOST}:{port}/"
                if redirect.startswith(internal):
                    redirect = prefix + "/" + redirect[len(internal):]
                self.send_header("Location", redirect)
            self.end_headers()
            if self.command != "HEAD":
                shutil.copyfileobj(response, self.wfile)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except (OSError, http.client.HTTPException, ValueError):
            if not self.wfile.closed:
                self.send_error(502)
        finally:
            conn.close()

    def asset(self, url_path):
        root = self.server.root
        name = unquote(url_path).lstrip("/")
        if "\x00" in name or "\\" in name or any(part.startswith(".") for part in Path(name).parts):
            return self.send_error(404)
        path = root / name
        for candidate in (path, path / "index.html", Path(str(path) + ".html")):
            candidate = candidate.resolve()
            if root not in candidate.parents or not candidate.is_file():
                continue
            with candidate.open("rb") as source:
                self.send_response(200)
                self.send_header("Content-Type", mimetypes.guess_type(candidate)[0] or "application/octet-stream")
                self.send_header("Content-Length", str(candidate.stat().st_size))
                self.end_headers()
                if self.command != "HEAD":
                    shutil.copyfileobj(source, self.wfile)
            return
        self.send_error(404)

    do_GET = do_HEAD = do_POST = do_PUT = do_PATCH = do_DELETE = do_OPTIONS = dispatch
