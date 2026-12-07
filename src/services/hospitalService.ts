import { supabase } from '@/lib/supabase'

export async function registerHospital(input: {
  name: string
  registrationNumber: string
  address?: string
  phone?: string
  email?: string
}) {
  const { data, error } = await supabase.functions.invoke('register-hospital', {
    body: {
      name: input.name,
      registration_number: input.registrationNumber,
      address: input.address,
      phone: input.phone,
      email: input.email,
    },
  })
  if (error) throw error
  return data
}

export async function resolveMediFileCode(code: string) {
  const { data, error } = await supabase.functions.invoke('resolve-qr', { body: { code } })
  if (error) throw error
  return data
}
