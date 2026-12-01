export { hasLeadingZeroBits, MAX_DIFFICULTY, parseDifficulty } from "./bits.js";

export type ChallengePayload =
  | { required: false }
  | {
      required: true;
      salt: string;
      difficulty: number;
      expires_at: number;
      signature: string;
    };

export interface ChallengeSolution {
  salt: string;
  difficulty: number;
  expires_at: number;
  signature: string;
  nonce: number | string;
}

export interface CreateChallengeOptions {
  secret: string | undefined;
  difficulty: string | number | undefined | null;
  ttlMs?: number;
  now?: number;
  domain?: string;
}

export interface VerifyChallengeOptions {
  secret: string | undefined;
  requiredDifficulty: string | number | undefined | null;
  solution: unknown;
  consumeSalt?: (salt: string, expiresAt: number) => Promise<boolean> | boolean;
  maxFutureTtlMs?: number;
  now?: number;
  domain?: string;
}

export declare function createChallenge(
  options: CreateChallengeOptions,
): Promise<ChallengePayload>;

export declare function verifyChallenge(
  options: VerifyChallengeOptions,
): Promise<boolean>;
