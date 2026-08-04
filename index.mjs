#!/usr/bin/env node
/**
 * create-shipkit — scaffolds a ShipKit project.
 *
 *   npx github:moasq/create-shipkit my-app
 *
 * ZERO dependencies, on purpose: npx installs this package before running it, so every
 * dependency here is time the user spends staring at a terminal. Downloading and
 * unpacking a tarball is ~80 lines of Node, and Node is the one runtime we can assume
 * (see ShipKit's platform-notes: no curl, no tar, no shell — Windows has none of them).
 */
import { createGunzip } from "node:zlib";
import { mkdirSync, writeFileSync, existsSync, readdirSync, copyFileSync, chmodSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { Buffer } from "node:buffer";

const REPO = "moasq/shipkit";
const BRANCH = "main";

const c = {
  dim: (s) => `[2m${s}[0m`,
  bold: (s) => `[1m${s}[0m`,
  teal: (s) => `[36m${s}[0m`,
  red: (s) => `[31m${s}[0m`,
};

const args = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const skipInstall = process.argv.includes("--no-install");
const target = args[0];

if (!target) {
  console.log(`
${c.bold("create-shipkit")}

  npx github:moasq/create-shipkit ${c.teal("my-app")}

Creates a folder, downloads ShipKit into it, and installs everything.
`);
  process.exit(1);
}

const dir = resolve(process.cwd(), target);
if (existsSync(dir) && readdirSync(dir).length > 0) {
  console.error(c.red(`\n  ${target} already exists and is not empty. Pick another name.\n`));
  process.exit(1);
}

/* ---------- download ---------- */

console.log(`\n  ${c.bold("Creating " + target)}\n`);

/**
 * Prefer the latest RELEASE over main: buyers get a tested snapshot, not whatever
 * landed five minutes ago. `--ref <tag|branch>` overrides; main is the fallback when
 * no release exists or the API is unreachable.
 */
const refFlagIndex = process.argv.indexOf("--ref");
let ref = refFlagIndex > -1 ? process.argv[refFlagIndex + 1] : null;
if (!ref) {
  try {
    const release = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { accept: "application/vnd.github+json" },
    });
    if (release.ok) ref = (await release.json()).tag_name;
  } catch {
    /* offline API is not fatal — fall back to main */
  }
}
ref = ref ?? BRANCH;

process.stdout.write(`  ${c.dim(`downloading ShipKit (${ref})…`)}`);

const url = `https://codeload.github.com/${REPO}/tar.gz/${ref}`;
const res = await fetch(url);
if (!res.ok) {
  console.error(c.red(`\n  Download failed (${res.status}). Check your connection, or clone ${REPO} manually.\n`));
  process.exit(1);
}

const gz = Buffer.from(await res.arrayBuffer());

/** Inflate in memory — no temp files to clean up, no shell. */
const tar = await new Promise((ok, fail) => {
  const chunks = [];
  const gunzip = createGunzip();
  gunzip.on("data", (d) => chunks.push(d));
  gunzip.on("end", () => ok(Buffer.concat(chunks)));
  gunzip.on("error", fail);
  gunzip.end(gz);
});

/* ---------- unpack ---------- */

/**
 * Minimal tar reader. The format is fixed 512-byte blocks: name at 0, mode at 100,
 * size at 124 (octal), type at 156, prefix at 345. That is all a GitHub source tarball
 * uses, so a full tar implementation would be dead weight.
 */
let offset = 0;
let written = 0;

while (offset + 512 <= tar.length) {
  const header = tar.subarray(offset, offset + 512);
  const name = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
  if (!name) break; // two zero blocks mark the end

  const sizeField = header.subarray(124, 136).toString("utf8").replace(/\0.*$/, "").trim();
  const size = parseInt(sizeField, 8) || 0;
  const type = String.fromCharCode(header[156]);
  const prefix = header.subarray(345, 500).toString("utf8").replace(/\0.*$/, "");
  const mode = parseInt(header.subarray(100, 108).toString("utf8").replace(/\0.*$/, "").trim(), 8) || 0o644;

  const full = prefix ? `${prefix}/${name}` : name;
  offset += 512;
  const body = tar.subarray(offset, offset + size);
  offset += Math.ceil(size / 512) * 512;

  // Strip the "shipkit-main/" wrapper GitHub adds.
  const rel = full.split("/").slice(1).join("/");
  if (!rel) continue;
  if (rel.startsWith(".git/") || rel === ".git") continue;
  // Path traversal guard: a crafted tarball must not write outside the target dir.
  const out = resolve(dir, rel);
  if (!out.startsWith(dir)) continue;

  if (type === "5") {
    mkdirSync(out, { recursive: true });
  } else if (type === "0" || type === "\0") {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, body);
    if (mode & 0o111) chmodSync(out, 0o755); // keep scripts executable
    written++;
  }
  // Other entry types (pax headers, links) are not used by GitHub source tarballs.
}

console.log(`\r  ${c.dim("downloaded")} ${c.dim(written + " files")}      `);

/* ---------- prepare ---------- */

const envExample = join(dir, ".env.example");
const envLocal = join(dir, ".env.local");
if (existsSync(envExample) && !existsSync(envLocal)) {
  copyFileSync(envExample, envLocal);
  console.log(`  ${c.dim("created .env.local")}`);
}

/* ---------- install ---------- */

let installed = false;
if (!skipInstall) {
  // pnpm is what the repo pins. On Windows the binary is pnpm.cmd, which is why this
  // goes through a shell rather than spawning "pnpm" directly.
  process.stdout.write(`  ${c.dim("installing dependencies (a minute or so)…")}`);
  const run = spawnSync("pnpm install", { cwd: dir, shell: true, stdio: "pipe" });
  installed = run.status === 0;
  console.log(
    installed
      ? `\r  ${c.dim("dependencies installed")}                        `
      : `\r  ${c.dim("skipped install — run it yourself below")}        `,
  );
}

/* ---------- what now ---------- */

console.log(`
  ${c.bold("Done.")} Next:

    ${c.teal(`cd ${target}`)}${installed ? "" : `\n    ${c.teal("pnpm install")}   ${c.dim("(needs pnpm: corepack enable)")}`}
    ${c.teal("pnpm dev")}          ${c.dim("→ http://localhost:3000")}

  Then open the folder in Claude Code, Cursor or Codex and say:

    ${c.dim('"read AGENTS.md, then run the setup-health skill"')}

  Two commands worth knowing:

    ${c.teal("pnpm health")}       ${c.dim("is anything wrong?")}
    ${c.teal("pnpm onboard")}      ${c.dim("what do I connect next?")}
`);
