#!/usr/bin/env node
/* Deploy tehrooni-burger Worker + static assets through the Muse
   Cloudflare connector (wrangler is not authenticated on this VM).
   Usage: node scripts/deploy-via-connector.mjs
   Requires: fresh ../dist build. D1 database must already exist. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const distDir = path.resolve(root, "../dist");
const SCRIPT = "tehrooni-burger";
const D1_ID = "b1ae6a9e-9b8f-4e9b-bb6b-617c00bf3c04";

const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".webm": "video/webm", ".mp4": "video/mp4", ".json": "application/json",
  ".woff2": "font/woff2", ".txt": "text/plain", ".xml": "application/xml",
};

function cfExecute(code) {
  const out = execFileSync(
    "/opt/hatch/bin/cloudflare",
    ["execute", "--arguments-json", JSON.stringify({ code })],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
  );
  const parsed = JSON.parse(out);
  const text = parsed.content?.[0]?.text ?? "";
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(text.slice(0, 3000));
  }
}

// 1. Build asset manifest
const files = [];
(function walk(dir, prefix = "") {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) walk(full, rel);
    else files.push({ rel, full });
  }
})(distDir);

const manifest = {};
const byHash = {};
// ASSET_SALT forces re-upload when Cloudflare already has (bad) content
// stored under the plain content hash.
const salt = process.env.ASSET_SALT || "";
for (const f of files) {
  const buf = fs.readFileSync(f.full);
  const hash = crypto.createHash("sha256").update(buf).update(salt).digest("hex").slice(0, 32);
  manifest[f.rel] = { hash, size: buf.length };
  byHash[hash] = { ...f, buf };
}
console.log(`manifest: ${files.length} files`);

// Stage asset bytes in a temp D1 table: connector execute code can only
// reach api.cloudflare.com, and argv limits prevent embedding megabytes.
function d1Query(sql) {
  return cfExecute(
    `async () => { const r=await cloudflare.request({method:"POST",` +
      `path:\`/accounts/\${accountId}/d1/database/${D1_ID}/query\`,body:{sql:${JSON.stringify(sql)}}});` +
      ` const arr=Array.isArray(r.result)?r.result:[r.result];` +
      ` return {statements:arr.length,allSuccess:arr.every(x=>x.success)}; }`
  );
}
d1Query("DROP TABLE IF EXISTS asset_stage; CREATE TABLE asset_stage(hash TEXT, idx INTEGER, b64 TEXT, PRIMARY KEY(hash,idx));");
{
  const rows = [];
  for (const [hash, f] of Object.entries(byHash)) {
    const b64 = f.buf.toString("base64");
    for (let i = 0, idx = 0; i < b64.length; i += 60000, idx++)
      rows.push(`INSERT INTO asset_stage VALUES('${hash}',${idx},'${b64.slice(i, i + 60000)}');`);
  }
  let batch = [], size = 0, done = 0;
  const flush = () => { if (batch.length) { d1Query(batch.join("\n")); done += batch.length; batch = []; size = 0; console.log(`staged ${done}/${rows.length} chunks`); } };
  for (const row of rows) {
    if (size + row.length > 90000) flush();
    batch.push(row); size += row.length;
  }
  flush();
}

// 2. Create upload session
const session = cfExecute(
  `async () => { const r = await cloudflare.request({method:"POST",` +
    `path:\`/accounts/\${accountId}/workers/scripts/${SCRIPT}/assets-upload-session\`,` +
    `body:{manifest:${JSON.stringify(manifest)}}});` +
    ` return {jwt:r.result.jwt, buckets:r.result.buckets, accountId}; }`
);
const accountId = session.accountId;
let completionJwt = session.jwt;
console.log(`session: ${session.buckets?.length ?? 0} buckets to upload`);

// 3. Upload buckets (direct fetch with the upload-session JWT)
for (const [i, bucket] of (session.buckets || []).entries()) {
  const parts = bucket.map((hash) => {
    const f = byHash[hash];
    if (!f) throw new Error(`unknown hash ${hash}`);
    return {
      hash,
      type: MIME[path.extname(f.rel).toLowerCase()] || "application/octet-stream",
    };
  });
  console.log(`bucket ${i + 1}/${session.buckets.length}: ${parts.length} files`);
  const res = cfExecute(
    `async () => { const parts=${JSON.stringify(parts)}; const form=new FormData();` +
      ` for (const p of parts) { const r=await cloudflare.request({method:"POST",` +
      `path:\`/accounts/\${accountId}/d1/database/${D1_ID}/query\`,` +
      `body:{sql:"SELECT b64 FROM asset_stage WHERE hash='"+p.hash+"' ORDER BY idx"}});` +
      ` const b64=r.result[0].results.map(x=>x.b64).join("");` +
      ` form.append(p.hash, new Blob([b64],{type:p.type}), p.hash); }` +
      ` const r=await fetch("https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/assets/upload?base64=true",` +
      `{method:"POST",headers:{Authorization:"Bearer ${session.jwt}"},body:form});` +
      ` const j=await r.json().catch(()=>({}));` +
      ` return {status:r.status, jwt:j.result?.jwt||null, errors:j.errors||[]}; }`
  );
  if (![200,201,202].includes(res.status))
    throw new Error(`asset upload failed: ${res.status} ${JSON.stringify(res.errors)}`);
  if (res.jwt) completionJwt = res.jwt;
}

// 4. Upload worker script with bindings + assets (bundle menuData import)
execFileSync(
  path.join(root, "node_modules/.bin/esbuild"),
  ["src/index.js", "--bundle", "--format=esm", "--platform=neutral",
   "--external:node:*", "--outfile=/tmp/tehrooni-worker-bundled.js"],
  { cwd: root, stdio: "inherit" }
);
const code = fs.readFileSync("/tmp/tehrooni-worker-bundled.js", "utf8");
const metadata = {
  main_module: "index.js",
  compatibility_date: "2025-09-27",
  compatibility_flags: ["nodejs_compat"],
  bindings: [
    { type: "d1", name: "DB", database_id: D1_ID },
    { type: "assets", name: "ASSETS" },
  ],
  assets: {
    jwt: completionJwt,
    config: {
      html_handling: "auto-trailing-slash",
      not_found_handling: "single-page-application",
      run_worker_first: ["/api/*", "/uploads/*"],
    },
  },
  observability: { enabled: true },
};
const deployed = cfExecute(
  `async () => { const form=new FormData();` +
    ` form.append("metadata", new Blob([${JSON.stringify(JSON.stringify(metadata))}],{type:"application/json"}));` +
    ` form.append("index.js", new Blob([${JSON.stringify(code)}],{type:"application/javascript+module"}), "index.js");` +
    ` const r=await cloudflare.request({method:"PUT",` +
    `path:\`/accounts/\${accountId}/workers/scripts/${SCRIPT}\`,body:form});` +
    ` return {id:r.result.id, modified:r.result.modified_on}; }`
);
console.log(`deployed: ${JSON.stringify(deployed)}`);
d1Query("DROP TABLE IF EXISTS asset_stage;");

// 5. Enable workers.dev subdomain for the script
const sub = cfExecute(
  `async () => { const acc=await cloudflare.request({method:"GET",path:\`/accounts/\${accountId}/workers/subdomain\`});` +
    ` const r=await cloudflare.request({method:"POST",path:\`/accounts/\${accountId}/workers/scripts/${SCRIPT}/subdomain\`,body:{enabled:true}});` +
    ` return {subdomain:acc.result.subdomain, enabled:r.result.enabled}; }`
);
console.log(`url: https://${SCRIPT}.${sub.subdomain}.workers.dev (enabled=${sub.enabled})`);
