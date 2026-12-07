import { supabase } from '@/lib/supabase'

export async function listMedicalRecords() {
  const { data, error } = await supabase.from('medical_records').select('*').is('deleted_at', null).order('record_date', { ascending: false })
  if (error) throw error
  return data
}

export async function listMedications() {
  const { data, error } = await supabase.from('medications').select('*').order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export async function listAppointments() {
  const { data, error } = await supabase.from('appointments').select('*').order('scheduled_at', { ascending: true })
  if (error) throw error
  return data
}

export async function listNotifications() {
  const { data, error } = await supabase.from('notifications').select('*').order('created_at', { ascending: false })
  if (error) throw error
  return data
}
