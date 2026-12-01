import {
  createChallenge,
  fetchAndSolveChallenge,
  hasLeadingZeroBits,
  MAX_DIFFICULTY,
  parseDifficulty,
  solveChallenge,
  verifyChallenge,
} from "../src/index.js";
import type { ChallengePayload, ChallengeSolution } from "../src/index.js";

async function checkTypes(): Promise<void> {
  const diff: number = parseDifficulty("14", MAX_DIFFICULTY);
  const okBits: boolean = hasLeadingZeroBits(new Uint8Array(32), diff);
  const ch: ChallengePayload = await createChallenge({
    secret: "secret",
    difficulty: diff,
  });
  if (ch.required) {
    const nonce: number = await solveChallenge(ch.salt, ch.difficulty);
    const solution: ChallengeSolution = { ...ch, nonce };
    const verified: boolean = await verifyChallenge({
      secret: "secret",
      requiredDifficulty: diff,
      solution,
      consumeSalt: async (_salt: string, _expiresAt: number) => true,
    });
    void verified;
  }
  const fetched: ChallengeSolution | null = await fetchAndSolveChallenge(
    "https://example.invalid/challenge",
  );
  void okBits;
  void fetched;
}

void checkTypes;
