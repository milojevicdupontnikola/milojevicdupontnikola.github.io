// Id of the candidate nearest to the tap, or null if none within maxDist (inclusive).
export function nearestTarget(tap, candidates, maxDist = 40) {
  let best = null
  let bestDist = Infinity
  for (const c of candidates) {
    const d = Math.hypot(c.x - tap.x, c.y - tap.y)
    if (d <= maxDist && d < bestDist) { best = c.id; bestDist = d }
  }
  return best
}
