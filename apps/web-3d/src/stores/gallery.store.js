import { defineStore } from 'pinia'

export const useGalleryStore = defineStore('gallery', {
  state: () => ({
    zones: [],
    currentZone: null,
    focusedExhibit: null,
    selectedExhibit: null,
    wallMaterials: [],
    wallMaterialsStatus: 'idle',
    wallMaterialsError: ''
  }),
  actions: {
    setZones(zones) {
      this.zones = Array.isArray(zones) ? zones.filter((zone) => zone?.id || zone?.zoneId) : []
      if (this.currentZone) this.setCurrentZone(this.currentZone)
    },
    setCurrentZone(zone) {
      if (!zone) {
        this.currentZone = null
        return
      }
      const id = zone.id || zone.zoneId
      const metadata = this.zones.find((item) => (item.id || item.zoneId) === id) || {}
      this.currentZone = {
        ...zone,
        ...metadata,
        id,
        zoneId: id
      }
    },
    setFocusedExhibit(section) {
      this.focusedExhibit = section
    },
    selectExhibit(section) {
      this.selectedExhibit = section
    },
    clearSelectedExhibit() {
      this.selectedExhibit = null
    },
    clearInteractionState() {
      this.currentZone = null
      this.focusedExhibit = null
      this.selectedExhibit = null
    },
    setWallMaterialsLoading() {
      this.wallMaterialsStatus = 'loading'
      this.wallMaterialsError = ''
    },
    setWallMaterialsLoaded(materials) {
      this.wallMaterials = Array.isArray(materials) ? materials : []
      this.wallMaterialsStatus = 'loaded'
      this.wallMaterialsError = ''
    },
    setWallMaterialsFailed(error) {
      this.wallMaterialsStatus = 'error'
      this.wallMaterialsError = error?.message || String(error || '')
    }
  }
})
