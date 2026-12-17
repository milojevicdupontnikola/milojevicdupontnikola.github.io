const KEY = 'introSeen'

export function shouldSkipIntro({ storage, reducedMotion }) {
  if (reducedMotion) return true
  try { return storage.getItem(KEY) === '1' } catch { return false }
}

export function markIntroSeen(storage) {
  try { storage.setItem(KEY, '1') } catch { /* storage unavailable */ }
}

export function clearIntroSeen(storage) {
  try { storage.removeItem(KEY) } catch { /* storage unavailable */ }
}
