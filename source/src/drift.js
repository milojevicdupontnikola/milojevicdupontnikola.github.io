// Idle camera drift: after `idleS` seconds without input the camera orbits the
// look-at point by sin(t * speed) * amplitude about the vertical axis, t
// counted from the start of the drift (so it always leaves the home pose
// smoothly), with its weight easing in over `easeInS`. Input eases it back to
// zero over `easeOutS`. Disabled (a mode open, an animation, reduced motion)
// means zero at once, and the idle wait restarts when it is enabled again.
export const DRIFT = { idleS: 4, easeInS: 2, easeOutS: 0.6, amplitudeDeg: 3, speed: 0.1 }

const AMPLITUDE = DRIFT.amplitudeDeg * Math.PI / 180
const smooth = p => p * p * (3 - 2 * p)

export function createDrift() {
  let enabledSince = null // when the drift last became allowed (s)
  let driftStart = null // when the current drift began (s)
  let releaseAt = null // when the ease-back began (s)
  let releaseFrom = 0 // weight at that moment
  let weight = 0

  function reset() {
    enabledSince = null
    driftStart = null
    releaseAt = null
    releaseFrom = 0
    weight = 0
  }

  // Angle in radians at time `now` (s), given the time of the last input.
  function update(now, lastActivity, enabled) {
    if (!enabled) { reset(); return 0 }
    if (enabledSince === null) enabledSince = now
    const idleFrom = Math.max(lastActivity, enabledSince)
    const idle = now - idleFrom
    if (idle >= DRIFT.idleS) {
      if (driftStart === null || releaseAt !== null) driftStart = idleFrom + DRIFT.idleS
      releaseAt = null
      weight = smooth(Math.min(1, (idle - DRIFT.idleS) / DRIFT.easeInS))
    } else if (driftStart !== null) {
      if (releaseAt === null) { releaseAt = now; releaseFrom = weight }
      const p = (now - releaseAt) / DRIFT.easeOutS
      if (p >= 1) {
        driftStart = null
        releaseAt = null
        weight = 0
        return 0
      }
      weight = releaseFrom * (1 - smooth(p))
    } else {
      return 0
    }
    return weight * Math.sin((now - driftStart) * DRIFT.speed) * AMPLITUDE
  }

  return {
    update,
    reset,
    get weight() { return weight },
  }
}
