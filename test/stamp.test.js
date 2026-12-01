import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createChallenge,
  fetchAndSolveChallenge,
  hasLeadingZeroBits,
  MAX_DIFFICULTY,
  parseDifficulty,
  solveChallenge,
  verifyChallenge,
} from "../src/index.js";

const SECRET = "test-stamp-secret-32-chars-minimum";

describe("parseDifficulty", () => {
  it("returns 0 for unset, non-positive, or invalid inputs", () => {
    assert.equal(parseDifficulty(undefined), 0);
    assert.equal(parseDifficulty(null), 0);
    assert.equal(parseDifficulty(""), 0);
    assert.equal(parseDifficulty("0"), 0);
    assert.equal(parseDifficulty("-4"), 0);
    assert.equal(parseDifficulty("abc"), 0);
    assert.equal(parseDifficulty(0), 0);
    assert.equal(parseDifficulty(-1), 0);
    assert.equal(parseDifficulty(NaN), 0);
  });

  it("parses valid values and clamps to MAX_DIFFICULTY", () => {
    assert.equal(parseDifficulty("14"), 14);
    assert.equal(parseDifficulty(14), 14);
    assert.equal(parseDifficulty(14.9), 14);
    assert.equal(parseDifficulty("99"), MAX_DIFFICULTY);
    assert.equal(parseDifficulty(99), MAX_DIFFICULTY);
    assert.equal(parseDifficulty("18", 16), 16);
  });
});

describe("hasLeadingZeroBits", () => {
  it("checks exact byte boundaries and partial bytes", () => {
    assert.equal(hasLeadingZeroBits(new Uint8Array([0x00, 0x0f]), 12), true);
    assert.equal(hasLeadingZeroBits(new Uint8Array([0x00, 0x10]), 12), false);
    assert.equal(hasLeadingZeroBits(new Uint8Array([0x00, 0x00, 0x80]), 16), true);
    assert.equal(hasLeadingZeroBits(new Uint8Array([0x00, 0x00, 0x80]), 17), false);
    assert.equal(hasLeadingZeroBits(new Uint8Array([0x00, 0x00, 0x7f]), 17), true);
    assert.equal(hasLeadingZeroBits(new Uint8Array([0xff]), 0), true);
  });
});

describe("createChallenge and verifyChallenge", () => {
  it("returns required: false when difficulty is 0", async () => {
    const ch = await createChallenge({ secret: SECRET, difficulty: 0 });
    assert.deepEqual(ch, { required: false });
  });

  it("throws when difficulty > 0 and secret is missing", async () => {
    await assert.rejects(
      () => createChallenge({ secret: "", difficulty: 8 }),
      /secret is required/,
    );
  });

  it("verifies a solved challenge and rejects replay via consumeSalt", async () => {
    const now = 1_700_000_000_000;
    const ch = await createChallenge({ secret: SECRET, difficulty: 8, now });
    assert.equal(ch.required, true);
    assert.match(ch.salt, /^[a-f0-9]{32}$/);
    assert.equal(ch.signature.length, 64);

    const nonce = await solveChallenge(ch.salt, ch.difficulty);
    const solution = { ...ch, nonce };

    const seen = new Set();
    const consumeSalt = (salt) => {
      if (seen.has(salt)) return false;
      seen.add(salt);
      return true;
    };

    assert.equal(
      await verifyChallenge({
        secret: SECRET,
        requiredDifficulty: 8,
        solution,
        consumeSalt,
        now: now + 1000,
      }),
      true,
    );

    assert.equal(
      await verifyChallenge({
        secret: SECRET,
        requiredDifficulty: 8,
        solution,
        consumeSalt,
        now: now + 2000,
      }),
      false,
    );
  });

  it("rejects tampered signature, wrong secret, wrong domain, lower difficulty, expired, and future timestamps", async () => {
    const now = 1_700_000_000_000;
    const ch = await createChallenge({ secret: SECRET, difficulty: 8, now });
    assert.equal(ch.required, true);
    const nonce = await solveChallenge(ch.salt, ch.difficulty);
    const solution = { ...ch, nonce };

    // Tampered signature
    const badSig = (ch.signature[0] === "0" ? "1" : "0") + ch.signature.slice(1);
    assert.equal(
      await verifyChallenge({
        secret: SECRET,
        requiredDifficulty: 8,
        solution: { ...solution, signature: badSig },
        now: now + 1000,
      }),
      false,
    );

    // Wrong secret
    assert.equal(
      await verifyChallenge({
        secret: "a-different-secret-value",
        requiredDifficulty: 8,
        solution,
        now: now + 1000,
      }),
      false,
    );

    // Wrong domain
    assert.equal(
      await verifyChallenge({
        secret: SECRET,
        requiredDifficulty: 8,
        solution,
        domain: "other-domain",
        now: now + 1000,
      }),
      false,
    );

    // Difficulty lower than required
    assert.equal(
      await verifyChallenge({
        secret: SECRET,
        requiredDifficulty: 10,
        solution,
        now: now + 1000,
      }),
      false,
    );

    // Expired
    assert.equal(
      await verifyChallenge({
        secret: SECRET,
        requiredDifficulty: 8,
        solution,
        now: ch.expires_at + 1,
      }),
      false,
    );

    // Far-future TTL rejected
    const farFuture = await createChallenge({
      secret: SECRET,
      difficulty: 8,
      now,
      ttlMs: 60 * 60 * 1000,
    });
    assert.equal(farFuture.required, true);
    const farNonce = await solveChallenge(farFuture.salt, farFuture.difficulty);
    assert.equal(
      await verifyChallenge({
        secret: SECRET,
        requiredDifficulty: 8,
        solution: { ...farFuture, nonce: farNonce },
        now,
      }),
      false,
    );
  });

  it("rejects malformed solutions and accepts string nonces", async () => {
    const now = 1_700_000_000_000;
    const ch = await createChallenge({ secret: SECRET, difficulty: 8, now });
    assert.equal(ch.required, true);
    const nonce = await solveChallenge(ch.salt, ch.difficulty);

    assert.equal(
      await verifyChallenge({
        secret: SECRET,
        requiredDifficulty: 8,
        solution: { ...ch, nonce: String(nonce) },
        now: now + 100,
      }),
      true,
    );

    for (const bad of [null, undefined, "str", [], {}, { ...ch, nonce: -1 }, { ...ch, nonce: "abc" }]) {
      assert.equal(
        await verifyChallenge({
          secret: SECRET,
          requiredDifficulty: 8,
          solution: bad,
          now: now + 100,
        }),
        false,
      );
    }
  });

  it("allows any solution when requiredDifficulty is 0", async () => {
    assert.equal(
      await verifyChallenge({
        secret: undefined,
        requiredDifficulty: 0,
        solution: null,
      }),
      true,
    );
  });
});

describe("fetchAndSolveChallenge", () => {
  it("fetches and solves a required challenge", async () => {
    const now = Date.now();
    const ch = await createChallenge({ secret: SECRET, difficulty: 8, now });
    const mockFetch = async () =>
      new Response(JSON.stringify(ch), {
        status: 200,
        headers: { "content-type": "application/json" },
      });

    const solution = await fetchAndSolveChallenge("https://example.invalid/challenge", {
      fetchImpl: mockFetch,
    });
    assert.ok(solution);
    assert.equal(
      await verifyChallenge({
        secret: SECRET,
        requiredDifficulty: 8,
        solution,
      }),
      true,
    );
  });

  it("returns null when endpoint returns 404 or required: false", async () => {
    assert.equal(
      await fetchAndSolveChallenge("https://example.invalid/challenge", {
        fetchImpl: async () => new Response("not found", { status: 404 }),
      }),
      null,
    );

    assert.equal(
      await fetchAndSolveChallenge("https://example.invalid/challenge", {
        fetchImpl: async () =>
          new Response(JSON.stringify({ required: false }), { status: 200 }),
      }),
      null,
    );
  });
});
