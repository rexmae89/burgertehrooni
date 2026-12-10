#!/usr/bin/env python3
"""Run SQL against tehrooni-burger D1 via custom.cloudflare-api surrogate."""
import json, sys, urllib.request
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

ACCOUNT = "ff6613a3b426f887ae560a2b9f0e732d"
D1_ID = "b1ae6a9e-9b8f-4e9b-bb6b-617c00bf3c04"

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused")

sql = sys.argv[1]
req = urllib.request.Request(
    f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/d1/database/{D1_ID}/query",
    data=json.dumps({"sql": sql}).encode(), method="POST")
req.add_header("Content-Type", "application/json")
add_surrogate_to_request(req, "custom.cloudflare-api", allowed_hosts=["api.cloudflare.com"])
opener = urllib.request.build_opener(NoRedirect())
try:
    with opener.open(req, timeout=120) as resp:
        data = read_json_response(resp)
except urllib.error.HTTPError as e:
    data = json.loads(e.read().decode() or "{}")
print(json.dumps(data.get("result", data), ensure_ascii=False))
