export type DoctorProfileSummary = {
  fullName: string
  phone: string
  qualification: string
  experience: string
  registrationNumber: string
  specialization: string
  availability: string
}

export type DoctorProfileShareCode = {
  code: string
  expiresAt: number
  profile: DoctorProfileSummary
}

export type DoctorPatientGrant = {
  id: string
  patientName: string
  doctorName: string
  doctorCode: string
  status: 'Active' | 'Revoked'
}

export type DoctorHospitalLink = {
  hospitalId: string
  hospitalName: string
}

export const doctorProfileShareCodeKey = 'medifile-doctor-profile-share-code'
export const doctorPatientGrantsKey = 'medifile-doctor-patient-grants'
export const doctorHospitalLinksKey = 'medifile-doctor-hospital-links'

function isDoctorProfileShareCode(value: unknown): value is DoctorProfileShareCode {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<DoctorProfileShareCode>
  const profile = candidate.profile
  return typeof candidate.code === 'string'
    && typeof candidate.expiresAt === 'number'
    && Boolean(profile)
    && typeof profile?.fullName === 'string'
    && typeof profile.phone === 'string'
    && typeof profile.qualification === 'string'
    && typeof profile.experience === 'string'
    && typeof profile.registrationNumber === 'string'
    && typeof profile.specialization === 'string'
    && typeof profile.availability === 'string'
}

export function readDoctorProfileShareCode() {
  const saved = localStorage.getItem(doctorProfileShareCodeKey)
  if (!saved) return null
  try {
    const parsed: unknown = JSON.parse(saved)
    return isDoctorProfileShareCode(parsed) && parsed.expiresAt > Date.now() ? parsed : null
  } catch {
    return null
  }
}

export function findDoctorProfileShareCode(code: string) {
  const saved = readDoctorProfileShareCode()
  return saved?.code === normalizeShareCode(code) ? saved : null
}

export function normalizeShareCode(value: string) {
  const trimmed = value.trim()
  try {
    const url = new URL(trimmed)
    const parts = url.pathname.split('/').filter(Boolean)
    return parts[0] === 'share' ? parts[2] ?? trimmed : trimmed
  } catch {
    const match = trimmed.match(/(?:DOC-[A-Z0-9]+)/i)
    return match?.[0] ?? trimmed
  }
}

export function createDoctorProfileShareCode(profile: DoctorProfileSummary) {
  const bytes = new Uint8Array(8)
  window.crypto.getRandomValues(bytes)
  const record: DoctorProfileShareCode = {
    code: `DOC-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase()}`,
    expiresAt: Date.now() + 5 * 60 * 1000,
    profile,
  }
  localStorage.setItem(doctorProfileShareCodeKey, JSON.stringify(record))
  return record
}

export function revokeDoctorProfileShareCode() {
  localStorage.removeItem(doctorProfileShareCodeKey)
}
