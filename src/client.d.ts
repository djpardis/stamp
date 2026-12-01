import type { ChallengeSolution } from "./server.js";

export { hasLeadingZeroBits } from "./bits.js";

export interface SolveChallengeOptions {
  batchSize?: number;
}

export interface FetchAndSolveOptions extends SolveChallengeOptions {
  fetchImpl?: typeof fetch;
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
  mode?: RequestMode;
}

export declare function solveChallenge(
  salt: string,
  difficulty: number,
  options?: SolveChallengeOptions,
): Promise<number>;

export declare function fetchAndSolveChallenge(
  challengeUrl: string,
  options?: FetchAndSolveOptions,
): Promise<ChallengeSolution | null>;
