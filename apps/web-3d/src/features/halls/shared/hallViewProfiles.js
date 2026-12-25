export const hallViewProfiles = {
  mainGallery: {
    fov: 58,
    near: 0.16,
    far: 80,
    eyeHeight: 1.62,
    bodyRadius: 0.36,
    walkSpeed: 2.05,
    acceleration: 10,
    damping: 12,
    lookSensitivity: 0.0019,
    dragLookSensitivity: 0.0025,
    pitchMin: -0.62,
    pitchMax: 0.42,
    interactionRadius: 2.4,
    guideDistance: 4.2,
    defaultYaw: 0,
    defaultPitch: -0.04,
    guidePitchMin: -0.16,
    guidePitchMax: 0.16,
    wallGuideDistance: 4.2,
    wallInteractionDistance: 3.0,
    spawn: {
      position: [0, 1.62, 10.4],
      yaw: 0,
      pitch: -0.04
    }
  },
  wallGallery: {
    fov: 54,
    near: 0.1,
    far: 110,
    eyeHeight: 1.58,
    bodyRadius: 0.34,
    walkSpeed: 2.05,
    acceleration: 10,
    damping: 12,
    lookSensitivity: 0.0019,
    dragLookSensitivity: 0.0025,
    pitchMin: -0.62,
    pitchMax: 0.42,
    interactionRadius: 2.35,
    guideDistance: 4.25,
    defaultYaw: 0,
    defaultPitch: -0.06,
    guidePitchMin: -0.16,
    guidePitchMax: 0.18,
    wallGuideDistance: 4.25,
    wallInteractionDistance: 3.0,
    spawn: {
      position: [0, 1.58, 11.2],
      yaw: 0,
      pitch: -0.06
    }
  },
  characterGallery: {
    fov: 72,
    near: 0.1,
    far: 125,
    eyeHeight: 1.62,
    bodyRadius: 0.36,
    walkSpeed: 2.25,
    acceleration: 10,
    damping: 12,
    lookSensitivity: 0.0018,
    dragLookSensitivity: 0.00235,
    pitchMin: -0.62,
    pitchMax: 0.42,
    interactionRadius: 2.45,
    guideDistance: 4.45,
    defaultYaw: 0,
    defaultPitch: -0.025,
    guidePitchMin: -0.18,
    guidePitchMax: 0.18,
    wallGuideDistance: 4.45,
    wallInteractionDistance: 3.1,
    spawn: {
      position: [0, 1.62, 15.6],
      yaw: 0,
      pitch: -0.025
    }
  },
  craftGallery: {
    fov: 68,
    near: 0.1,
    far: 115,
    eyeHeight: 1.62,
    bodyRadius: 0.36,
    walkSpeed: 2.15,
    acceleration: 10,
    damping: 12,
    lookSensitivity: 0.00185,
    dragLookSensitivity: 0.0024,
    pitchMin: -0.62,
    pitchMax: 0.42,
    interactionRadius: 2.25,
    guideDistance: 4.35,
    defaultYaw: 0,
    defaultPitch: -0.04,
    guidePitchMin: -0.18,
    guidePitchMax: 0.18,
    wallGuideDistance: 4.35,
    wallInteractionDistance: 2.5,
    spawn: {
      position: [0, 1.62, 12.4],
      yaw: 0,
      pitch: -0.04
    }
  },
  immersiveTheater: {
    fov: 50,
    near: 0.1,
    far: 95,
    eyeHeight: 1.58,
    bodyRadius: 0.36,
    walkSpeed: 2.2,
    acceleration: 9,
    damping: 11,
    lookSensitivity: 0.0019,
    dragLookSensitivity: 0.0025,
    pitchMin: -0.62,
    pitchMax: 0.4,
    interactionRadius: 2.6,
    guideDistance: 4.4,
    defaultYaw: 0,
    defaultPitch: -0.07,
    guidePitchMin: -0.16,
    guidePitchMax: 0.16,
    wallGuideDistance: 4.4,
    wallInteractionDistance: 3.0,
    spawn: {
      position: [0, 1.58, 11.2],
      yaw: 0,
      pitch: -0.07
    }
  },
  projectionRoom: {
    fov: 48,
    near: 0.1,
    far: 90,
    eyeHeight: 1.42,
    bodyRadius: 0.32,
    walkSpeed: 1.85,
    acceleration: 10,
    damping: 13,
    lookSensitivity: 0.0018,
    dragLookSensitivity: 0.0024,
    pitchMin: -0.58,
    pitchMax: 0.36,
    interactionRadius: 2.2,
    guideDistance: 3.6,
    defaultYaw: 0,
    defaultPitch: -0.08,
    guidePitchMin: -0.16,
    guidePitchMax: 0.14,
    wallGuideDistance: 3.6,
    wallInteractionDistance: 2.6,
    spawn: {
      position: [0, 1.42, 6.2],
      yaw: 0,
      pitch: -0.08
    }
  }
}

export function getHallViewProfile(profile = 'wallGallery') {
  if (typeof profile === 'string') {
    return cloneProfile(hallViewProfiles[profile] || hallViewProfiles.wallGallery)
  }

  if (profile && typeof profile === 'object') {
    const baseName = profile.baseProfile || profile.extends || 'wallGallery'
    const base = hallViewProfiles[baseName] || hallViewProfiles.wallGallery
    return cloneProfile({
      ...base,
      ...profile,
      spawn: {
        ...base.spawn,
        ...profile.spawn
      }
    })
  }

  return cloneProfile(hallViewProfiles.wallGallery)
}

function cloneProfile(profile) {
  return {
    ...profile,
    spawn: {
      ...profile.spawn,
      position: Array.isArray(profile.spawn?.position)
        ? [...profile.spawn.position]
        : [0, profile.eyeHeight || 1.58, 0]
    }
  }
}
