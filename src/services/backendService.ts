import { supabase } from '@/lib/supabase'

export type AccessCategory =
  | 'blood_test'
  | 'prescription'
  | 'xray'
  | 'mri'
  | 'ct_scan'
  | 'ultrasound'
  | 'discharge_summary'
  | 'vaccination'
  | 'medical_certificate'
  | 'other'

export async function checkUsernameAvailable(username: string) {
  const { data, error } = await supabase.rpc('check_username_available', { candidate: username })
  if (error) throw error
  return data as boolean
}

export async function createAccessRequest(input: {
  patientProfileId: string
  purpose: string
  categories: AccessCategory[]
  durationHours: number
  hospitalId?: string
  familyMemberId?: string | null
}) {
  const { data, error } = input.hospitalId
    ? await supabase.rpc('create_hospital_access_request', {
      patient: input.patientProfileId,
      purpose: input.purpose,
      categories: input.categories,
      hours: input.durationHours,
      hospital: input.hospitalId,
      family_member: input.familyMemberId ?? null,
    })
    : await supabase.rpc('create_access_request', {
      patient: input.patientProfileId,
      purpose: input.purpose,
      categories: input.categories,
      hours: input.durationHours,
      family_member_id: input.familyMemberId ?? null,
    })
  if (error) throw error
  return data
}

export async function respondAccessRequest(input: {
  requestId: string
  approve: boolean
  durationHours: number
  categories?: AccessCategory[]
  recordIds?: string[]
}) {
  const { data, error } = await supabase.rpc('respond_access_request', {
    request_id: input.requestId,
    approve: input.approve,
    hours: input.durationHours,
    categories: input.categories ?? null,
    record_ids: input.recordIds ?? null,
  })
  if (error) throw error
  return data
}

export async function getRecordSignedUrl(recordId: string) {
  const { data, error } = await supabase.functions.invoke('get-record-url', {
    body: { record_id: recordId },
  })
  if (error) throw error
  return data as { signedUrl: string }
}
