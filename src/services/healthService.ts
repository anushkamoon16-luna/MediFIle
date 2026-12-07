import { supabase } from '@/lib/supabase'

export async function saveProfile(input: {
  name: string
  dob?: string
  gender?: 'male' | 'female' | 'other' | 'prefer_not_to_say'
  phone?: string
  email?: string
  bloodGroup?: string
  heightCm?: number
  weightKg?: number
}) {
  const { data, error } = await supabase.rpc('save_profile', {
    full_name: input.name,
    dob: input.dob ?? null,
    gender: input.gender ?? null,
    phone: input.phone ?? null,
    email: input.email ?? null,
    blood_group: input.bloodGroup ?? null,
    height_cm: input.heightCm ?? null,
    weight_kg: input.weightKg ?? null,
  })
  if (error) throw error
  return data
}

export async function saveSymptom(input: {
  recordedAt: string
  mood?: string
  symptom?: string
  severity?: string
  weightKg?: number
  sleepHours?: number
  waterMl?: number
  activity?: string
  genitalHealth?: string
  notes?: string
}) {
  const { data, error } = await supabase.rpc('save_symptom', {
    recorded_at: input.recordedAt,
    mood: input.mood ?? null,
    symptom: input.symptom ?? null,
    severity: input.severity ?? null,
    weight_kg: input.weightKg ?? null,
    sleep_hours: input.sleepHours ?? null,
    water_ml: input.waterMl ?? null,
    activity: input.activity ?? null,
    genital_health: input.genitalHealth ?? null,
    notes: input.notes ?? null,
  })
  if (error) throw error
  return data
}

export async function listSymptoms() {
  const { data, error } = await supabase.from('symptoms').select('*').order('recorded_at', { ascending: false })
  if (error) throw error
  return data
}
