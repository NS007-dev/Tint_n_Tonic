/** Small deterministic PRNG (FNV-1a seed + xorshift) so sparkle positions don't jump between renders. */
export function seededRandom(seedStr: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seedStr.length; i++) h = Math.imul(h ^ seedStr.charCodeAt(i), 16777619)
  return () => {
    h ^= h << 13
    h ^= h >>> 17
    h ^= h << 5
    return ((h >>> 0) % 10000) / 10000
  }
}
