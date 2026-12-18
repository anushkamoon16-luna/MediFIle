import { supabase } from '@/lib/supabase'

export type ShareType = 'patient' | 'doctor'

export type ResolvedPatientShare = {
  type: 'patient'
  profileId: string
  fullName: string
  familyMemberId: string | null
}

export type ResolvedDoctorShare = {
  type: 'doctor'
  profileId: string
  fullName: string
  qualification: string
  registrationNumber: string
  specialization: string
  experienceYears: number
  availability: string
  phone: string | null
}

export type ResolvedShare = ResolvedPatientShare | ResolvedDoctorShare

type ShareToken = { token: string; expiresAt: number }
const pendingShareTokenCreations = new Map<string, Promise<ShareToken>>()

export function extractShareToken(value: string, expectedType: ShareType) {
  const raw = value.trim()
  let token = raw
  try {
    const url = new URL(raw)
    const parts = url.pathname.split('/').filter(Boolean)
    if (parts[0] !== 'share' || parts[1] !== expectedType) throw new Error('This QR code is for a different share type.')
    token = parts[2] ?? ''
  } catch (cause) {
    if (cause instanceof Error && cause.message.includes('different share type')) throw cause
  }
  if (!/^[0-9a-f]{64}$/.test(token)) throw new Error('Enter or scan a valid, unexpired MediFile link.')
  return token
}

function createRawToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function createShareTokenOnce(key: string, create: () => Promise<ShareToken>) {
  const pending = pendingShareTokenCreations.get(key)
  if (pending) return pending

  const creation = create().finally(() => {
    if (pendingShareTokenCreations.get(key) === creation) pendingShareTokenCreations.delete(key)
  })
  pendingShareTokenCreations.set(key, creation)
  return creation
}

async function hashToken(token: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function createShareToken(type: ShareType) {
  return createShareTokenOnce(type, async () => {
    const token = createRawToken()
    const tokenHash = await hashToken(token)
    const { data, error } = await supabase.rpc('create_share_token', {
      token_hash: tokenHash,
      token_type: type,
      lifetime_minutes: 5,
    })
    if (error) throw error
    return { token, expiresAt: new Date(data).getTime() }
  })
}

export async function createFamilyMemberShareToken(familyMemberId: string) {
  return createShareTokenOnce(`family:${familyMemberId}`, async () => {
    const token = createRawToken()
    const { data, error } = await supabase.rpc('create_family_member_share_token', {
      token_hash: await hashToken(token),
      family_member: familyMemberId,
      lifetime_minutes: 5,
    })
    if (error) throw error
    return { token, expiresAt: new Date(data).getTime() }
  })
}

export async function revokeShareToken(token: string) {
  const { error } = await supabase.rpc('revoke_share_token', { token_hash: await hashToken(token) })
  if (error) throw error
}

export async function resolveShare(token: string, type: ShareType): Promise<ResolvedShare> {
  const normalizedToken = extractShareToken(token, type)
  const { data, error } = await supabase.functions.invoke('resolve-qr', {
    body: { token: normalizedToken, type },
  })
  if (error) throw error
  if (!data || data.type !== type) throw new Error('The share link is invalid or expired.')
  return data as ResolvedShare
}

export async function grantDoctorAccess(token: string, hours = 24, familyMemberId?: string) {
  const tokenHash = await hashToken(extractShareToken(token, 'doctor'))
  if (familyMemberId) {
    const { error } = await supabase.rpc('grant_doctor_family_access', {
      token_hash: tokenHash,
      family_member: familyMemberId,
      lifetime_hours: hours,
    })
    if (error) throw error
    return
  }
  const { error } = await supabase.rpc('grant_doctor_access', {
    token_hash: tokenHash,
    lifetime_hours: hours,
  })
  if (error) throw error
}

export async function listPatientAccessRequests() {
  const { data, error } = await supabase
    .from('access_requests')
    .select('id,purpose,categories,requested_duration_hours,status,created_at,family_member_id,family_members(full_name),hospitals(name)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function listDoctorPermissions() {
  const { data, error } = await supabase.rpc('list_doctor_permissions')
  if (error) throw error
  return data
}

export async function listHospitalPermissions() {
  const { data, error } = await supabase
    .from('access_permissions')
    .select('id,hospital_id,family_member_id,categories,expires_at,status,family_members(full_name),hospitals(name)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function approveAccessRequest(requestId: string, hours: number, categories: string[]) {
  const { error } = await supabase.rpc('respond_access_request', {
    request_id: requestId,
    approve: true,
    hours,
    categories,
  })
  if (error) throw error
}

export async function rejectAccessRequest(requestId: string) {
  const { error } = await supabase.rpc('respond_access_request', {
    request_id: requestId,
    approve: false,
    hours: 1,
  })
  if (error) throw error
}

export async function revokeHospitalPermission(permissionId: string) {
  const { error } = await supabase.rpc('revoke_access', { permission_id: permissionId })
  if (error) throw error
}

export async function revokeDoctorPermission(permissionId: string) {
  const { error } = await supabase.rpc('revoke_doctor_access', { permission_id: permissionId })
  if (error) throw error
}

export async function linkDoctorToHospital(shareCode: string, hospitalId: string) {
  const tokenHash = await hashToken(extractShareToken(shareCode, 'doctor'))
  const { error } = await supabase.rpc('link_doctor_to_hospital', {
    token_hash: tokenHash,
    hospital: hospitalId,
  })
  if (error) throw error
}
