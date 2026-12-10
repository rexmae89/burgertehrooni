#!/usr/bin/env python3
"""Deploy tehrooni-burger Worker + assets via Cloudflare API using the
custom.cloudflare-api credential surrogate (no token value in this file)."""
import base64, hashlib, json, mimetypes, os, subprocess, sys, urllib.request, uuid

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

ACCOUNT = "ff6613a3b426f887ae560a2b9f0e732d"
SCRIPT = "tehrooni-burger"
D1_ID = "b1ae6a9e-9b8f-4e9b-bb6b-617c00bf3c04"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(os.path.dirname(ROOT), "dist")
API = "https://api.cloudflare.com/client/v4"
SALT = os.environ.get("ASSET_SALT", "v3")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused")


opener = urllib.request.build_opener(NoRedirect())


def api(method, path, body=None, content_type="application/json", bearer=None):
    data = body if isinstance(body, (bytes, type(None))) else json.dumps(body).encode()
    req = urllib.request.Request(API + path, data=data, method=method)
    if content_type:
        req.add_header("Content-Type", content_type)
    if bearer:
        req.add_header("Authorization", f"Bearer {bearer}")
    else:
        add_surrogate_to_request(req, "custom.cloudflare-api", allowed_hosts=["api.cloudflare.com"])
    try:
        with opener.open(req, timeout=120) as resp:
            return resp.status, read_json_response(resp)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}")


def multipart(parts):
    """parts: list of (name, filename_or_None, content_type, bytes)"""
    boundary = "----tb" + uuid.uuid4().hex
    out = b""
    for name, filename, ctype, data in parts:
        out += f"--{boundary}\r\n".encode()
        disp = f'Content-Disposition: form-data; name="{name}"'
        if filename:
            disp += f'; filename="{filename}"'
        out += (disp + "\r\n").encode()
        out += f"Content-Type: {ctype}\r\n\r\n".encode()
        out += data + b"\r\n"
    out += f"--{boundary}--\r\n".encode()
    return out, f"multipart/form-data; boundary={boundary}"


# 1. manifest
manifest, by_hash = {}, {}
for dirpath, _, names in os.walk(DIST):
    for name in names:
        full = os.path.join(dirpath, name)
        rel = "/" + os.path.relpath(full, DIST).replace(os.sep, "/")
        buf = open(full, "rb").read()
        h = hashlib.sha256(buf + SALT.encode()).hexdigest()[:32]
        manifest[rel] = {"hash": h, "size": len(buf)}
        by_hash[h] = (rel, buf)
print(f"manifest: {len(manifest)} files", flush=True)

# 2. upload session
status, sess = api("POST", f"/accounts/{ACCOUNT}/workers/scripts/{SCRIPT}/assets-upload-session",
                   {"manifest": manifest})
assert sess.get("success"), (status, sess)
jwt = sess["result"]["jwt"]
buckets = sess["result"].get("buckets") or []
print(f"buckets: {len(buckets)}", flush=True)

# 3. upload buckets
completion = jwt
for i, bucket in enumerate(buckets):
    parts = []
    for h in bucket:
        rel, buf = by_hash[h]
        ctype = mimetypes.guess_type(rel)[0] or "application/octet-stream"
        parts.append((h, h, ctype, base64.b64encode(buf)))
    body, ctype = multipart(parts)
    status, res = api("POST", f"/accounts/{ACCOUNT}/workers/assets/upload?base64=true",
                      body, ctype, bearer=jwt)
    assert status in (200, 201, 202) and res.get("success"), (status, res)
    if res["result"].get("jwt"):
        completion = res["result"]["jwt"]
    print(f"bucket {i+1}/{len(buckets)} uploaded", flush=True)

# 4. bundle + upload worker
subprocess.run([os.path.join(ROOT, "node_modules/.bin/esbuild"), "src/index.js",
                "--bundle", "--format=esm", "--platform=neutral", "--external:node:*",
                "--outfile=/tmp/tehrooni-worker-bundled.js"],
               cwd=ROOT, check=True, capture_output=True)
code = open("/tmp/tehrooni-worker-bundled.js", "rb").read()
metadata = {
    "main_module": "index.js",
    "compatibility_date": "2025-09-27",
    "compatibility_flags": ["nodejs_compat"],
    "bindings": [
        {"type": "d1", "name": "DB", "database_id": D1_ID},
        {"type": "assets", "name": "ASSETS"},
    ],
    "assets": {"jwt": completion, "config": {
        "html_handling": "auto-trailing-slash",
        "not_found_handling": "single-page-application",
        "run_worker_first": ["/api/*", "/uploads/*"],
    }},
    "observability": {"enabled": True},
}
body, ctype = multipart([
    ("metadata", None, "application/json", json.dumps(metadata).encode()),
    ("index.js", "index.js", "application/javascript+module", code),
])
status, res = api("PUT", f"/accounts/{ACCOUNT}/workers/scripts/{SCRIPT}", body, ctype)
assert res.get("success"), (status, res)
print("deployed:", res["result"]["id"], res["result"].get("modified_on"), flush=True)

# 5. drop staging table from earlier attempt
status, res = api("POST", f"/accounts/{ACCOUNT}/d1/database/{D1_ID}/query",
                  {"sql": "DROP TABLE IF EXISTS asset_stage;"})
print("stage table dropped:", res.get("success"), flush=True)
