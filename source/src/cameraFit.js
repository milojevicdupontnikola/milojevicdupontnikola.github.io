const BASE = [0, 280, 540]
const BASE_DIST = Math.hypot(280, 540)
const BASE_ELEV = Math.atan2(280, 540)
const PORTRAIT_ELEV = (55 * Math.PI) / 180
const TAN_HALF_VFOV = Math.tan((22.5 * Math.PI) / 180)

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const lerp = (a, b, t) => a + (b - a) * t

// Home camera pose: desktop pose on wide screens; on portrait screens pull back
// to fit `fitHalfWidth` horizontally and tilt toward a 55 degree elevation.
export function homeCamera({ aspect, fitHalfWidth }) {
  const dist = Math.max(BASE_DIST, fitHalfWidth / (TAN_HALF_VFOV * aspect))
  const elev = aspect >= 1
    ? BASE_ELEV
    : lerp(BASE_ELEV, PORTRAIT_ELEV, clamp((1 - aspect) / 0.5, 0, 1))
  if (dist === BASE_DIST && elev === BASE_ELEV) {
    return { position: [...BASE], lookAt: [0, 0, 0] }
  }
  return { position: [0, dist * Math.sin(elev), dist * Math.cos(elev)], lookAt: [0, 0, 0] }
}

// Fit a projected screen extent into a target region, both given as viewport
// fractions ({ left, right, top, bottom }, y down). `scale` is the factor for
// the camera distance (the extent shrinks roughly as 1/distance) and dx/dy the
// shift, in viewport fractions, that moves the extent's centre onto the
// region's centre (positive = move the image left/up).
export function fitExtent(extent, region) {
  const scale = Math.max(
    (extent.right - extent.left) / (region.right - region.left),
    (extent.bottom - extent.top) / (region.bottom - region.top),
  )
  return {
    scale,
    dx: (extent.left + extent.right) / 2 - (region.left + region.right) / 2,
    dy: (extent.top + extent.bottom) / 2 - (region.top + region.bottom) / 2,
  }
}
