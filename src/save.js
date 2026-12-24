// Progress and settings in localStorage. Storage can be unavailable; then nothing is kept.
import { DEFAULT_SETTINGS } from './config.js'

const KEY = 'ragdoll-tycoon:save'
const SET = 'ragdoll-tycoon:settings'
const read = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k))
  } catch {
    return null
  }
}
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v))
  } catch {
    // Private mode or full storage: play on without saving.
  }
}
export const loadSave = () => read(KEY)
export const storeSave = (v) => write(KEY, v)
export const clearSave = () => {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing stored.
  }
}
export const loadSettings = () => ({ ...DEFAULT_SETTINGS, ...read(SET) })
export const storeSettings = (v) => write(SET, v)
