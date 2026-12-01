import { hasLeadingZeroBits } from "./bits.js";

/**
 * Find a non-negative integer nonce such that SHA-256(`${salt}:${nonce}`)
 * begins with at least `difficulty` leading zero bits.
 */
export async function solveChallenge(salt, difficulty, options = {}) {
  const encoder = new TextEncoder();
  const batchSize =
    typeof options.batchSize === "number" && options.batchSize >= 1
      ? Math.floor(options.batchSize)
      : 64;

  for (let base = 0; ; base += batchSize) {
    const jobs = [];
    for (let i = 0; i < batchSize; i++) {
      jobs.push(crypto.subtle.digest("SHA-256", encoder.encode(`${salt}:${base + i}`)));
    }
    const digests = await Promise.all(jobs);
    for (let i = 0; i < batchSize; i++) {
      if (hasLeadingZeroBits(new Uint8Array(digests[i]), difficulty)) {
        return base + i;
      }
    }
  }
}

/**
 * Fetch a challenge from `challengeUrl` and solve it when `required` is true.
 * Returns null if the endpoint is disabled, returns a non-OK response, or
 * WebCrypto is unavailable.
 */
export async function fetchAndSolveChallenge(challengeUrl, options = {}) {
  if (typeof crypto === "undefined" || !crypto.subtle) return null;
  const fetchImpl = options.fetchImpl ?? fetch;
  const res = await fetchImpl(challengeUrl, {
    method: "GET",
    headers: { Accept: "application/json", ...(options.headers ?? {}) },
    credentials: options.credentials ?? "omit",
    mode: options.mode ?? "cors",
  });
  if (!res.ok) return null;

  const chal = await res.json().catch(() => null);
  if (!chal || chal.required !== true) return null;

  const nonce = await solveChallenge(chal.salt, chal.difficulty, {
    batchSize: options.batchSize,
  });
  return {
    salt: chal.salt,
    difficulty: chal.difficulty,
    expires_at: chal.expires_at,
    signature: chal.signature,
    nonce,
  };
}

export { hasLeadingZeroBits };
