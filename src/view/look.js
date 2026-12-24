// Turns a Bloxity look { equipped, proportions, skin } into a dressed character: the avatar
// loader's slots, plus gloves, shoes and custom characters. Used for this player and for the
// others in a room. A look from another player is untrusted and is cleaned first.
import { MeshStandardMaterial, NearestFilter, SRGBColorSpace, TextureLoader } from 'three'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { loadBaseCharacter } from '../avatar/character.js'
import { isEquipped } from '../avatar/cdn.js'
import { applyProportions, attachEquippedAccessories } from '../avatar/loader.js'
import { sdk } from '../bloxity.js'
import { MATERIAL_PBR, PLAYER_DIMS, RIG_HEIGHT } from '../config.js'

const ID = /^[A-Za-z0-9_-]{1,40}$/
const CDN = 'https://static.bloxity.io/avatars'
// Slots the loader does not cover. Held items are left out: the hand holds the sword.
const EXTRA = /hand|glove|shoe|foot|feet/i

function bloxityUrl(url) {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && /(^|\.)bloxity\.io$/.test(u.hostname) ? u.href : null
  } catch {
    return null
  }
}

// The JSON another player's client sent, or null.
export function parseLook(json) {
  try {
    const raw = JSON.parse(json)
    const equipped = {}
    for (const [k, v] of Object.entries(raw.equipped ?? {})) if (/^[A-Za-z]{2,20}$/.test(k) && ID.test(String(v))) equipped[k] = v
    return { equipped, proportions: raw.proportions ?? null, skin: bloxityUrl(raw.skin) }
  } catch {
    return null
  }
}

export const walkKey = (id) => (typeof id === 'string' && ID.test(id) && isEquipped(id) ? id : '')

const objLoader = new OBJLoader()
const gltfLoader = new GLTFLoader()
const textureLoader = new TextureLoader()

function pixel(texture, flipY = true) {
  texture.flipY = flipY
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = NearestFilter
  return texture
}

// A custom character replaces the whole body (same bones, no skin or proportions on it).
async function loadCharacter(equipped) {
  let info
  try {
    info = sdk()?.avatar?.getCharacterFor?.(equipped)
  } catch {
    return null
  }
  const url = info && bloxityUrl(info.glbUrl)
  if (!url) return null
  try {
    const root = (await gltfLoader.loadAsync(url)).scene
    const map = bloxityUrl(info.textureUrl) && pixel(await textureLoader.loadAsync(info.textureUrl), false)
    root.nodes = {}
    root.traverse((o) => {
      if (o.name) root.nodes[o.name] = o
      if (!o.isMesh) return
      o.castShadow = true
      o.frustumCulled = false
      if (map) o.material = new MeshStandardMaterial({ map, ...MATERIAL_PBR.PLAYER })
    })
    if (!root.nodes.ArmR1 || !root.nodes.Neck1) return null
    root.scale.setScalar(PLAYER_DIMS.height / (info.rig?.height || RIG_HEIGHT))
    return root
  } catch (err) {
    console.warn('[look] custom character failed', err)
    return null
  }
}

async function attachExtras(root, equipped) {
  let slots
  try {
    slots = sdk()?.avatar?.getAccessorySlots?.()
  } catch {
    return
  }
  if (!Array.isArray(slots)) return
  await Promise.all(
    slots.map(async (slot) => {
      const id = equipped[slot.field]
      if (!EXTRA.test(`${slot.type} ${slot.field}`) || !isEquipped(id)) return
      try {
        const urls = sdk().avatar.getAccessoryUrls?.(slot.field, id)
        if (!urls?.mesh) return
        const full = (p) => bloxityUrl(p.startsWith('http') ? p : `${CDN}/${p.replace(/^\/?(avatars\/)?/, '')}`)
        const texture = urls.texture ? pixel(await textureLoader.loadAsync(full(urls.texture))) : null
        const material = new MeshStandardMaterial(texture ? { map: texture, ...MATERIAL_PBR.PLAYER } : { color: '#cccccc', ...MATERIAL_PBR.PLAYER })
        const sides = [[slot.bone, urls.mesh]]
        if (slot.mirrorBone) sides.push([slot.mirrorBone, slot.mirroredFile ? urls.mesh.replace(/[^/]+$/, slot.mirroredFile) : urls.mesh])
        for (const [bone, mesh] of sides) {
          const anchor = root.nodes[bone]
          if (!anchor) continue
          const object = await objLoader.loadAsync(full(mesh))
          object.traverse((o) => o.isMesh && ((o.material = material), (o.castShadow = true)))
          if (slot.origin) object.position.set(...slot.origin)
          anchor.add(object)
        }
      } catch (err) {
        console.warn('[look] accessory failed', slot.field, err)
      }
    }),
  )
}

// A new character wearing `look` (null = the default one).
export async function buildLook(look) {
  if (look?.equipped) {
    const custom = await loadCharacter(look.equipped)
    if (custom) return custom
  }
  const root = await loadBaseCharacter()
  if (look?.equipped) {
    await attachEquippedAccessories(root, look.equipped, { skinTextureUrl: look.skin })
    await attachExtras(root, look.equipped)
  }
  applyProportions(root, look?.proportions ?? null)
  return root
}
