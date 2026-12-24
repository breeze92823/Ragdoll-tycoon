// This player's Bloxity look as the server relays it to the others. Only item ids and numbers:
// every client builds the URLs itself from the Bloxity CDN.
import { getEquippedAvatar, getProportions, getSkinTextureUrl, getWalkId } from '../bloxity.js'

const MAX = 3000 // the server's limit

export const walkId = () => getWalkId()

export function avatarJson() {
  // Guests may wear a look too (the portal gives them one); '' = the default character.
  const equipped = getEquippedAvatar()
  if (!equipped) return ''
  for (const skin of [getSkinTextureUrl(), null]) {
    try {
      const json = JSON.stringify({ equipped, proportions: getProportions(), skin })
      if (json.length <= MAX) return json
    } catch {
      return ''
    }
  }
  return ''
}
