# stamp

[![CI](https://github.com/djpardis/stamp/actions/workflows/ci.yml/badge.svg)](https://github.com/djpardis/stamp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

<p align="center">
  <img src="assets/hero.jpg" alt="Dining corner with a wooden table, glassware, and a red and white geometric painting on the wall" width="560">
</p>

`stamp` is a zero-dependency SHA-256 proof-of-work challenge library for forms
and public APIs. It runs on WebCrypto in browsers, Cloudflare Workers, Deno,
Bun, and Node 22 or newer, with no visible widget, third-party script, or
tracking cookie.

## How it works

1. The client sends a `GET` request to your challenge endpoint when a user
   submits a form.
2. The server generates a 128-bit random `salt`, attaches an expiration
   timestamp and required `difficulty` (number of leading zero bits), and signs
   the payload with HMAC-SHA256 using a domain-separated key derived from your
   secret.
3. The client searches for an integer `nonce` such that
   `SHA-256("${salt}:${nonce}")` starts with at least `difficulty` zero bits,
   then includes the signed challenge and `nonce` with the form submission.
4. The server checks the expiration window, verifies the HMAC signature in
   constant time, checks one SHA-256 hash, and optionally records the `salt` in
   your store through `consumeSalt` so each challenge can only be spent once.

At difficulty `14`, a browser solves a challenge in roughly 20 to 80 ms
(an average of 16,384 SHA-256 hashes), while server verification takes a single
HMAC and a single SHA-256 call.

## Why use a self-hosted challenge

Managed widgets such as Cloudflare Turnstile and hCaptcha provide behavioral
signals and risk scoring that a pure proof-of-work check does not. Existing
self-hosted tools such as ALTCHA and Cap offer widgets, WebAssembly solvers,
and full challenge servers.

`stamp` targets a smaller scope. It ships only the stateless signing,
verification, and pure WebCrypto solver in plain ESM with TypeScript
declarations, so static sites and Workers can embed invisible bot friction
without loading external scripts, rendering a widget, or adding build steps.
Pair it with strict `Origin` checks, honeypot fields, and rate limits for
layered protection.

## Install

Install a tagged release directly from GitHub over HTTPS (no registry login or SSH key required):

```bash
npm install https://github.com/djpardis/stamp/archive/refs/tags/v0.1.1.tar.gz
```

## Server usage

```ts
import { createChallenge, verifyChallenge } from "@djpardis/stamp/server";

// GET /challenge
const challenge = await createChallenge({
  secret: env.STAMP_SECRET,
  difficulty: 14,
});
// Returns { required: true, salt, difficulty, expires_at, signature }
// or { required: false } when difficulty is 0.

// POST /submit
const ok = await verifyChallenge({
  secret: env.STAMP_SECRET,
  requiredDifficulty: 14,
  solution: body.challenge,
  // Optional single-use replay guard backed by D1, SQLite, Redis, or KV.
  consumeSalt: async (salt, expiresAt) => {
    const res = await db
      .prepare(
        "INSERT OR IGNORE INTO stamp_nonces (salt, expires_at) VALUES (?, ?)",
      )
      .bind(salt, expiresAt)
      .run();
    return (res.meta.changes ?? 0) > 0;
  },
});
```

## Client usage

```ts
import { fetchAndSolveChallenge } from "@djpardis/stamp/client";

const challenge = await fetchAndSolveChallenge(
  "https://api.example.com/challenge",
);
// Include `challenge` in your JSON POST body or hidden form field.
```

For static pages without a bundler, you can inline the 20-line WebCrypto loop
directly against the same `GET` endpoint because the protocol is plain JSON and
`SHA-256("${salt}:${nonce}")`.

## API reference

### `parseDifficulty(raw, max = 22)`

Parses an integer difficulty from a string or number. Returns `0` when unset,
invalid, or non-positive, and clamps positive values to `max`.

### `createChallenge(options)`

- `secret`: signing secret string. Required when `difficulty > 0`.
- `difficulty`: number of leading zero bits (`0` to `22`). When `0`, returns
  `{ required: false }`.
- `ttlMs`: challenge lifetime in milliseconds. Defaults to `300000` (5 minutes).
- `now`: current Unix time in milliseconds. Defaults to `Date.now()`.
- `domain`: domain separation string mixed into the derived HMAC key. Defaults
  to `"stamp-pow-v1"`.

### `verifyChallenge(options)`

- `secret`: signing secret string.
- `requiredDifficulty`: minimum leading zero bits accepted. When `0`, returns
  `true` immediately.
- `solution`: untrusted client object with `salt`, `difficulty`, `expires_at`,
  `signature`, and `nonce`.
- `consumeSalt(salt, expiresAt)`: optional async or sync callback that atomically
  records a used salt and returns `true` only on first use.
- `maxFutureTtlMs`: maximum allowed distance from `now` to `expires_at`.
  Defaults to `600000` (10 minutes).
- `now`: current Unix time in milliseconds. Defaults to `Date.now()`.
- `domain`: domain separation string. Must match `createChallenge`.

### `solveChallenge(salt, difficulty, options)`

Searches for the first non-negative integer `nonce` satisfying the target
leading zero bits. `options.batchSize` controls concurrent `crypto.subtle`
digest calls per iteration and defaults to `64`.

### `fetchAndSolveChallenge(challengeUrl, options)`

Fetches a challenge payload from `challengeUrl`, solves it when `required` is
`true`, and returns the solved object or `null` when disabled or unavailable.

## Development

```bash
npm ci
npm run typecheck
npm test
```

## License

MIT. See [LICENSE](LICENSE).
