import { supabase } from '@/lib/supabase'

async function requireCurrentUserId() {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  if (!data.user) throw new Error('Sign in before saving health information.')
  return data.user.id
}

export async function listMedicalRecords() {
  const { data, error } = await supabase.from('medical_records').select('id,owner_profile_id,family_member_id,category,title,description,provider_name,record_date,verification_status,file_path,mime_type,size_bytes').is('deleted_at', null).order('record_date', { ascending: false })
  if (error) throw error
  return data
}

export async function createMedicalRecord(input: {
  date: string
  type: string
  description: string
  provider: string
  familyMemberId?: string | null
  file?: File
}) {
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  if (!authData.user) throw new Error('Sign in before adding a medical record.')

  const recordId = crypto.randomUUID()
  let filePath: string | null = null
  try {
    if (input.file) {
      if (input.file.size === 0) throw new Error('Choose a file that is not empty.')
      if (input.file.size > 10 * 1024 * 1024) throw new Error('Medical record files must be 10 MB or smaller.')
      if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(input.file.type)) {
        throw new Error('Choose a PDF, JPEG, PNG, or WebP file.')
      }
      const extension = input.file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'bin'
      filePath = `${authData.user.id}/${recordId}/${crypto.randomUUID()}.${extension}`
      const { error: uploadError } = await supabase.storage.from('medical-records').upload(filePath, input.file, {
        contentType: input.file.type,
        upsert: false,
      })
      if (uploadError) throw uploadError
    }

    const category = input.type === 'Prescription'
      ? 'prescription'
      : input.type === 'Test report'
        ? 'blood_test'
        : input.type === 'Imaging report'
          ? 'xray'
          : 'other'
    const { error } = await supabase.from('medical_records').insert({
      id: recordId,
      owner_profile_id: authData.user.id,
      family_member_id: input.familyMemberId ?? null,
      category,
      title: input.description.trim(),
      description: input.description.trim(),
      provider_name: input.provider.trim(),
      record_date: input.date,
      file_path: filePath,
      mime_type: input.file?.type ?? null,
      size_bytes: input.file?.size ?? null,
      uploaded_by: authData.user.id,
    })
    if (error) throw error
  } catch (error) {
    if (filePath) {
      const { error: removeError } = await supabase.storage.from('medical-records').remove([filePath])
      if (removeError) console.error('Could not remove an unreferenced uploaded file.', removeError)
    }
    throw error
  }
}

export async function updateMedicalRecord(recordId: string, input: {
  date: string
  type: string
  description: string
  provider: string
  file?: File
}) {
  const { data: authData, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  if (!authData.user) throw new Error('Sign in before editing a medical record.')

  const category = input.type === 'Prescription'
    ? 'prescription'
    : input.type === 'Test report'
      ? 'blood_test'
      : input.type === 'Imaging report'
        ? 'xray'
        : 'other'
  let filePath: string | null = null
  try {
    if (input.file) {
      if (input.file.size === 0) throw new Error('Choose a file that is not empty.')
      if (input.file.size > 10 * 1024 * 1024) throw new Error('Medical record files must be 10 MB or smaller.')
      if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(input.file.type)) {
        throw new Error('Choose a PDF, JPEG, PNG, or WebP file.')
      }
      const extension = input.file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'bin'
      filePath = `${authData.user.id}/${recordId}/${crypto.randomUUID()}.${extension}`
      const { error: uploadError } = await supabase.storage.from('medical-records').upload(filePath, input.file, {
        contentType: input.file.type,
        upsert: false,
      })
      if (uploadError) throw uploadError
    }

    const { data, error } = await supabase.from('medical_records')
      .update({
        category,
        title: input.description.trim(),
        description: input.description.trim(),
        provider_name: input.provider.trim(),
        record_date: input.date,
        ...(filePath ? {
          file_path: filePath,
          mime_type: input.file?.type ?? null,
          size_bytes: input.file?.size ?? null,
        } : {}),
      })
      .eq('id', recordId)
      .is('deleted_at', null)
      .select('id')
      .maybeSingle()
    if (error) throw error
    if (!data) throw new Error('Medical record was not found or cannot be edited.')
  } catch (error) {
    if (filePath) {
      const { error: removeError } = await supabase.storage.from('medical-records').remove([filePath])
      if (removeError) console.error('Could not remove an unreferenced replacement file.', removeError)
    }
    throw error
  }
}

export async function deleteMedicalRecord(recordId: string) {
  const { error } = await supabase.from('medical_records')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', recordId)
    .is('deleted_at', null)
  if (error) throw error
}

export async function getRecordSignedUrl(recordId: string) {
  const { data, error } = await supabase.functions.invoke('get-record-url', {
    body: { record_id: recordId },
  })
  if (error) throw error
  return data as { signedUrl: string }
}

export async function listDoctorPatients() {
  const { data, error } = await supabase.rpc('list_doctor_patients')
  if (error) throw error
  return data as Array<{ patient_profile_id: string; full_name: string; expires_at: string; family_member_id: string | null }>
}

export type ClinicalSummary = {
  profile: { id: string; full_name: string; dob: string | null; phone: string | null; blood_group: string | null }
  history: Array<{ type: string; title: string; details: string | null; start_date: string | null; end_date: string | null }>
  symptoms: Array<{ recorded_at: string; symptom: string | null; severity: string | null; notes: string | null }>
  allergies: Array<{ name: string; reaction: string | null; severity: string | null }>
  allergies_summary: string
  medications: Array<{ name: string; dosage: string | null; frequency: string | null }>
  medications_summary: string
  conditions: Array<{ name: string; status: string | null; notes: string | null }>
  conditions_summary: string
}

export async function getDoctorPatientSummary(patientId: string, familyMemberId?: string | null) {
  const { data, error } = await supabase.rpc('get_doctor_patient_summary', {
    patient_id: patientId,
    family_member_id: familyMemberId ?? null,
  })
  if (error) throw error
  return data as ClinicalSummary
}

export async function createDoctorRecord(input: {
  patientId: string
  familyMemberId?: string | null
  category: 'prescription' | 'blood_test' | 'xray' | 'other'
  title: string
  description: string
  date: string
}) {
  const { error } = await supabase.rpc('create_doctor_record', {
    patient_id: input.patientId,
    category: input.category,
    title: input.title,
    description: input.description,
    record_date: input.date,
    family_member_id: input.familyMemberId ?? null,
  })
  if (error) throw error
}

export async function listMedications() {
  const { data, error } = await supabase.from('medications').select('*').order('created_at', { ascending: false })
  if (error) throw error
  const allDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return data.map((item) => ({
    ...item,
    daysOfWeek: item.days_of_week ?? allDays,
  }))
}

export async function createMedication(input: {
  name: string
  dosage: string
  quantity: string
  times: string[]
  frequency: string
  daysOfWeek: string[]
}) {
  const { data, error } = await supabase.from('medications')
    .insert({
      name: input.name,
      dosage: input.dosage,
      quantity: input.quantity,
      times: input.times,
      frequency: input.frequency,
      days_of_week: input.daysOfWeek,
      owner_profile_id: await requireCurrentUserId(),
      active: true,
    })
    .select('id,name,dosage,quantity,times,frequency,days_of_week,active')
    .single()
  if (error) throw error
  return { ...data, daysOfWeek: data.days_of_week ?? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] }
}

export async function updateMedication(id: string, input: {
  name: string
  dosage: string
  quantity: string
  times: string[]
  frequency: string
  daysOfWeek: string[]
}) {
  const { data, error } = await supabase.from('medications')
    .update({
      name: input.name,
      dosage: input.dosage,
      quantity: input.quantity,
      times: input.times,
      frequency: input.frequency,
      days_of_week: input.daysOfWeek,
    })
    .eq('id', id)
    .select('id,name,dosage,quantity,times,frequency,days_of_week,active')
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Error('Medication was not found or cannot be edited.')
  return { ...data, daysOfWeek: data.days_of_week ?? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] }
}

export async function updateMedicationActive(id: string, active: boolean) {
  const { error } = await supabase.from('medications').update({ active }).eq('id', id)
  if (error) throw error
}

export async function deleteMedication(id: string) {
  const { error } = await supabase.from('medications').delete().eq('id', id)
  if (error) throw error
}

export async function createAllergy(input: { name: string; reaction: string; severity: string }) {
  const userId = await requireCurrentUserId()
  const { data, error } = await supabase.from('allergies')
    .insert({ ...input, owner_profile_id: userId })
    .select('id,name,reaction,severity')
    .single()
  if (error) throw error
  return data
}

export async function deleteAllergy(id: string) {
  const { error } = await supabase.from('allergies').delete().eq('id', id)
  if (error) throw error
}

export async function listAllergies() {
  const { data, error } = await supabase.from('allergies')
    .select('id,name,reaction,severity')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createCondition(input: {
  name: string
  diagnosed: string
  status: string
  notes: string
}) {
  const userId = await requireCurrentUserId()
  const { data, error } = await supabase.from('conditions')
    .insert({
      owner_profile_id: userId,
      name: input.name,
      diagnosed: input.diagnosed || null,
      status: input.status,
      notes: input.notes,
    })
    .select('id,name,diagnosed,status,notes')
    .single()
  if (error) throw error
  return data
}

export async function updateCondition(id: string, input: {
  name: string
  diagnosed: string
  status: string
  notes: string
}) {
  const { data, error } = await supabase.from('conditions')
    .update({
      name: input.name,
      diagnosed: input.diagnosed || null,
      status: input.status,
      notes: input.notes,
    })
    .eq('id', id)
    .select('id,name,diagnosed,status,notes')
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Error('Condition was not found or cannot be edited.')
  return data
}

export async function deleteCondition(id: string) {
  const { error } = await supabase.from('conditions').delete().eq('id', id)
  if (error) throw error
}

export async function listConditions() {
  const { data, error } = await supabase.from('conditions')
    .select('id,name,diagnosed,status,notes')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function listFamilyMembers() {
  const { data, error } = await supabase.from('family_members')
    .select('id,full_name,dob,gender,relationship,health_status,allergies_summary,medications_summary,conditions_summary,medical_history_summary,symptoms_summary')
    .order('created_at', { ascending: true })
  if (error) throw error
  if (!data.length) return []

  const memberIds = data.map((member) => member.id)
  const { data: records, error: recordsError } = await supabase.from('medical_records')
    .select('family_member_id')
    .in('family_member_id', memberIds)
    .is('deleted_at', null)
  if (recordsError) throw recordsError
  const recordCounts = new Map<string, number>()
  for (const record of records) {
    if (record.family_member_id) {
      recordCounts.set(record.family_member_id, (recordCounts.get(record.family_member_id) ?? 0) + 1)
    }
  }
  return data.map((member) => ({
    ...member,
    records: recordCounts.get(member.id) ?? 0,
  }))
}

export async function saveFamilyMember(input: {
  id?: string
  name: string
  relation: string
  dateOfBirth: string
  gender: string
  healthStatus: string
  allergies: string
  medications: string
  conditions: string
  medicalHistory: string
  symptoms: string
}) {
  const gender = input.gender === 'Male' ? 'male'
    : input.gender === 'Female' ? 'female'
      : input.gender === 'Prefer not to say' ? 'prefer_not_to_say'
        : 'other'
  const values = {
    full_name: input.name,
    relationship: input.relation,
    dob: input.dateOfBirth,
    gender,
    health_status: input.healthStatus,
    allergies_summary: input.allergies,
    medications_summary: input.medications,
    conditions_summary: input.conditions,
    medical_history_summary: input.medicalHistory,
    symptoms_summary: input.symptoms,
  }
  const query = input.id
    ? supabase.from('family_members').update(values).eq('id', input.id)
    : supabase.from('family_members').insert({ ...values, guardian_id: await requireCurrentUserId() })
  const { data, error } = await query
    .select('id,full_name,dob,gender,relationship,health_status,allergies_summary,medications_summary,conditions_summary,medical_history_summary,symptoms_summary')
    .single()
  if (error) throw error
  return data
}

export async function deleteFamilyMember(id: string) {
  const { error } = await supabase.from('family_members').delete().eq('id', id)
  if (error) throw error
}

export async function listMedicalHistory() {
  const { data, error } = await supabase.from('medical_history')
    .select('id,type,title,details,start_date')
    .order('start_date', { ascending: false })
  if (error) throw error
  return data
}

export async function createMedicalHistory(input: {
  date: string
  title: string
  category: string
  details: string
}) {
  const { data, error } = await supabase.from('medical_history')
    .insert({
      owner_profile_id: await requireCurrentUserId(),
      start_date: input.date,
      title: input.title,
      type: input.category.trim().toLowerCase().replace(/\s+/g, '_'),
      details: input.details,
    })
    .select('id,type,title,details,start_date')
    .single()
  if (error) throw error
  return data
}

export async function updateMedicalHistory(id: string, input: {
  date: string
  title: string
  category: string
  details: string
}) {
  const { data, error } = await supabase.from('medical_history')
    .update({
      start_date: input.date,
      title: input.title,
      type: input.category.trim().toLowerCase().replace(/\s+/g, '_'),
      details: input.details,
    })
    .eq('id', id)
    .select('id,type,title,details,start_date')
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Error('Medical history entry was not found or cannot be edited.')
  return data
}

export async function deleteMedicalHistory(id: string) {
  const { error } = await supabase.from('medical_history').delete().eq('id', id)
  if (error) throw error
}

export async function listSymptomEntries() {
  const { data, error } = await supabase.from('symptom_entries')
    .select('id,recorded_at,symptom,severity,activity,duration_minutes,water_ml,notes,file_path,file_name,mime_type,size_bytes')
    .order('recorded_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createSymptomEntry(input: {
  date: string
  symptom: string
  severity: string
  activity: string
  duration: string
  water: string
  notes: string
  file?: File
}) {
  const ownerId = await requireCurrentUserId()
  const entryId = crypto.randomUUID()
  let filePath: string | null = null
  try {
    if (input.file) {
      if (input.file.size > 10 * 1024 * 1024) throw new Error('Symptom attachments must be 10 MB or smaller.')
      if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(input.file.type)) {
        throw new Error('Choose a PDF, JPEG, PNG, or WebP attachment.')
      }
      const extension = input.file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'bin'
      filePath = `${ownerId}/${entryId}/${crypto.randomUUID()}.${extension}`
      const { error: uploadError } = await supabase.storage.from('medical-records').upload(filePath, input.file, {
        contentType: input.file.type,
        upsert: false,
      })
      if (uploadError) throw uploadError
    }

    const { data, error } = await supabase.from('symptom_entries')
      .insert({
        id: entryId,
        owner_profile_id: ownerId,
        recorded_at: input.date,
        symptom: input.symptom,
        severity: input.severity,
        activity: input.activity,
        duration_minutes: input.duration ? Number(input.duration) : null,
        water_ml: input.water ? Number(input.water) : null,
        notes: input.notes,
        file_path: filePath,
        file_name: input.file?.name ?? null,
        mime_type: input.file?.type ?? null,
        size_bytes: input.file?.size ?? null,
      })
      .select('id,recorded_at,symptom,severity,activity,duration_minutes,water_ml,notes,file_path,file_name,mime_type,size_bytes')
      .single()
    if (error) throw error
    return data
  } catch (error) {
    if (filePath) {
      const { error: cleanupError } = await supabase.storage.from('medical-records').remove([filePath])
      if (cleanupError) console.error('Could not remove an unreferenced symptom attachment.', cleanupError)
    }
    throw error
  }
}

export async function deleteSymptomEntry(id: string, filePath: string | null) {
  const { error } = await supabase.from('symptom_entries').delete().eq('id', id)
  if (error) throw error
  if (filePath) {
    const { error: storageError } = await supabase.storage.from('medical-records').remove([filePath])
    if (storageError) throw storageError
  }
}

export async function getSymptomAttachmentUrl(filePath: string) {
  const { data, error } = await supabase.storage.from('medical-records').createSignedUrl(filePath, 60)
  if (error) throw error
  return data.signedUrl
}

export async function listDailySymptoms() {
  const { data, error } = await supabase.from('symptoms')
    .select('recorded_at,mood,symptom,severity,weight_kg,sleep_hours,water_ml,activity,genital_health,notes,body_temperature_c,digestive_symptoms,other_activities')
    .order('recorded_at', { ascending: false })
  if (error) throw error
  return data
}

export async function saveDailySymptom(input: {
  recordedAt: string
  mood: string
  symptoms: string[]
  genitalHealth: string[]
  digestiveSymptoms: string[]
  otherActivities: string[]
  bodyTemperature: string
  weight: string
  sleep: string
  water: string
  activities: string[]
  notes: string
}) {
  const { error } = await supabase.rpc('save_daily_symptom_v2', {
    p_recorded_at: input.recordedAt,
    p_mood: input.mood || null,
    p_symptom: input.symptoms.join(', ') || null,
    p_weight_kg: input.weight ? Number(input.weight) : null,
    p_sleep_hours: input.sleep ? Number(input.sleep) : null,
    p_water_ml: input.water ? Number(input.water) : null,
    p_activity: input.activities.join(', ') || null,
    p_genital_health: input.genitalHealth.join(', ') || null,
    p_notes: input.notes || null,
    p_body_temperature_c: input.bodyTemperature ? Number(input.bodyTemperature) : null,
    p_digestive_symptoms: input.digestiveSymptoms,
    p_other_activities: input.otherActivities,
  })
  if (error) throw error
}

export async function deleteDailySymptom(recordedAt: string) {
  const { error } = await supabase.from('symptoms').delete().eq('recorded_at', recordedAt)
  if (error) throw error
}

export async function listAppointments() {
  const { data, error } = await supabase.from('appointments').select('*').order('scheduled_at', { ascending: true })
  if (error) throw error
  return data
}

export async function listNotifications() {
  const { data, error } = await supabase.from('notifications')
    .select('id,type,title,body,link,read_at,created_at')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function createNotification(input: {
  recipientProfileId: string
  type: string
  title: string
  body: string
  link?: string
}) {
  const { data, error } = await supabase.from('notifications').insert({
    recipient_profile_id: input.recipientProfileId,
    type: input.type,
    title: input.title,
    body: input.body,
    link: input.link ?? null,
  }).select('id,type,title,body,link,read_at,created_at').single()
  if (error) throw error
  return data
}

export async function markNotificationRead(notificationId: string) {
  const { data, error } = await supabase.from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .is('read_at', null)
    .select('id')
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Error('Notification was not found or is already read.')
}

export async function markAllNotificationsRead() {
  const { error } = await supabase.from('notifications')
    .update({ read_at: new Date().toISOString() })
    .is('read_at', null)
  if (error) throw error
}
