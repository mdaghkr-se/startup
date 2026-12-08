export interface RegionConfig { id: string; name: string; demandMult: number; rentMult: number; location: number }

export const regions: RegionConfig[] = [
  { id: 'center', name: 'Trung tâm', demandMult: 1.6, rentMult: 2.0, location: 85 },
  { id: 'office', name: 'Văn phòng, trường học', demandMult: 1.2, rentMult: 1.3, location: 70 },
  { id: 'residential', name: 'Khu dân cư', demandMult: 1.0, rentMult: 1.0, location: 55 },
  { id: 'suburb', name: 'Ngoại thành', demandMult: 0.6, rentMult: 0.6, location: 35 },
]
export const startRegion = 'residential'
