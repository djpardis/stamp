import { hasLeadingZeroBits, MAX_DIFFICULTY, parseDifficulty } from "./bits.js";

const DEFAULT_TTL_MS = 5 * 60 * 1000;
const DEFAULT_MAX_FUTURE_TTL_MS = 10 * 60 * 1000;
const DEFAULT_DOMAIN = "stamp-pow-v1";
const SALT_RE = /^[a-f0-9]{16,64}$/;
const NONCE_RE = /^\d{1,16}$/;

function bufferToHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomSaltHex(bytes = 16) {
  const u = new Uint8Array(bytes);
  crypto.getRandomValues(u);
  return bufferToHex(u.buffer);
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function importSigningKey(secret, domain) {
  const trimmed = typeof secret === "string" ? secret.trim() : "";
  if (!trimmed) return null;
  const keyMaterial = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${domain}:${trimmed}`),
  );
  return crypto.subtle.importKey(
    "raw",
    keyMaterial,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

async function signPayload(key, salt, difficulty, expiresAt) {
  const message = new TextEncoder().encode(`v1|${salt}|${difficulty}|${expiresAt}`);
  const sig = await crypto.subtle.sign("HMAC", key, message);
  return bufferToHex(sig);
}

function parseSolution(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const salt = typeof raw.salt === "string" ? raw.salt : "";
  const difficulty = typeof raw.difficulty === "number" ? raw.difficulty : NaN;
  const expiresAt = typeof raw.expires_at === "number" ? raw.expires_at : NaN;
  const signature = typeof raw.signature === "string" ? raw.signature : "";
  const nonce =
    typeof raw.nonce === "number" && Number.isSafeInteger(raw.nonce) && raw.nonce >= 0
      ? String(raw.nonce)
      : typeof raw.nonce === "string"
        ? raw.nonce.trim()
        : "";

  if (!SALT_RE.test(salt)) return null;
  if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > MAX_DIFFICULTY) return null;
  if (!Number.isFinite(expiresAt)) return null;
  if (!signature || signature.length !== 64) return null;
  if (!NONCE_RE.test(nonce)) return null;

  return { salt, difficulty, expiresAt, signature, nonce };
}

export async function createChallenge(options) {
  const difficulty = parseDifficulty(options?.difficulty);
  if (difficulty <= 0) {
    return { required: false };
  }

  const domain = options?.domain || DEFAULT_DOMAIN;
  const key = await importSigningKey(options?.secret, domain);
  if (!key) {
    throw new Error("stamp: secret is required when difficulty > 0");
  }

  const now = options?.now ?? Date.now();
  const ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;
  const salt = randomSaltHex(16);
  const expiresAt = now + ttlMs;
  const signature = await signPayload(key, salt, difficulty, expiresAt);

  return {
    required: true,
    salt,
    difficulty,
    expires_at: expiresAt,
    signature,
  };
}

export async function verifyChallenge(options) {
  const requiredDifficulty = parseDifficulty(options?.requiredDifficulty);
  if (requiredDifficulty <= 0) return true;

  const parsed = parseSolution(options?.solution);
  if (!parsed) return false;
  if (parsed.difficulty < requiredDifficulty) return false;

  const now = options?.now ?? Date.now();
  const maxFutureTtlMs = options?.maxFutureTtlMs ?? DEFAULT_MAX_FUTURE_TTL_MS;
  if (parsed.expiresAt <= now || parsed.expiresAt > now + maxFutureTtlMs) return false;

  const domain = options?.domain || DEFAULT_DOMAIN;
  const key = await importSigningKey(options?.secret, domain);
  if (!key) return false;

  const expectedSig = await signPayload(key, parsed.salt, parsed.difficulty, parsed.expiresAt);
  if (!timingSafeEqual(parsed.signature, expectedSig)) return false;

  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${parsed.salt}:${parsed.nonce}`),
  );
  if (!hasLeadingZeroBits(new Uint8Array(digest), parsed.difficulty)) {
    return false;
  }

  if (typeof options?.consumeSalt === "function") {
    return (await options.consumeSalt(parsed.salt, parsed.expiresAt)) === true;
  }

  return true;
}

export { hasLeadingZeroBits, MAX_DIFFICULTY, parseDifficulty };
