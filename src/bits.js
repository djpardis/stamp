export const MAX_DIFFICULTY = 22;

/**
 * Parse a difficulty value (leading zero bits) from an env string or number.
 * Returns 0 when unset, empty, invalid, or <= 0. Clamps positive integers to max.
 */
export function parseDifficulty(raw, max = MAX_DIFFICULTY) {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    return Math.min(Math.floor(raw), max);
  }
  if (typeof raw !== "string") return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(parsed, max);
}

/**
 * Return true when bytes begin with at least `bits` leading zero bits.
 */
export function hasLeadingZeroBits(bytes, bits) {
  if (bits <= 0) return true;
  let remaining = bits;
  for (let i = 0; i < bytes.length && remaining > 0; i++) {
    if (remaining >= 8) {
      if (bytes[i] !== 0) return false;
      remaining -= 8;
    } else {
      return (bytes[i] >> (8 - remaining)) === 0;
    }
  }
  return remaining <= 0;
}
