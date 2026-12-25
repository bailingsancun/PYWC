import { getHallViewProfile, hallViewProfiles } from './hallViewProfiles.js'

export const hallPlayerProfiles = Object.fromEntries(
  Object.keys(hallViewProfiles).map((name) => [name, getHallViewProfile(name)])
)

export function getHallPlayerProfile(profile = 'wallGallery') {
  return getHallViewProfile(profile)
}
