import { supabase } from '@/lib/supabase'
import type { User } from '@supabase/supabase-js'

export const passwordRecoveryStorageKey = 'medifile.passwordRecovery'

export async function signInWithPassword(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  })
  if (error) throw error
  return data
}

export async function requestPasswordReset(email: string, returnTo = '/login') {
  const loginPath = ['/login', '/doctor/login', '/hospital/login'].includes(returnTo)
    ? returnTo
    : '/login'
  const redirectUrl = new URL('/reset-password', window.location.origin)
  redirectUrl.searchParams.set('returnTo', loginPath)
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: redirectUrl.toString(),
  })
  if (error) throw error
}

export async function updatePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw error
}

export async function requestSignInEmailChange(email: string) {
  const redirectTo = new URL('/app/profile', window.location.origin).toString()
  const { error } = await supabase.auth.updateUser(
    { email: email.trim().toLowerCase() },
    { emailRedirectTo: redirectTo },
  )
  if (error) throw error
}

export async function ensureAccountProfile(user: User): Promise<{ id: string; role: string }> {
  const { data: existingProfile, error: profileError } = await supabase
    .from('profiles')
    .select('id,role')
    .eq('id', user.id)
    .maybeSingle()
  if (profileError) throw profileError
  if (existingProfile) return existingProfile

  const metadataName = user.user_metadata?.full_name
  const fullName = typeof metadataName === 'string' && metadataName.trim()
    ? metadataName.trim()
    : user.email?.split('@')[0]?.trim()
  if (!fullName) throw new Error('Your account profile is missing a name. Contact support to restore it.')

  const { error: insertError } = await supabase.from('profiles').upsert({
    id: user.id,
    full_name: fullName,
    email: user.email ?? null,
  }, {
    onConflict: 'id',
    ignoreDuplicates: true,
  })
  if (insertError) throw insertError

  const { data: createdProfile, error: reloadError } = await supabase
    .from('profiles')
    .select('id,role')
    .eq('id', user.id)
    .maybeSingle()
  if (reloadError) throw reloadError
  if (!createdProfile) throw new Error('Your MediFile profile could not be created.')
  return createdProfile
}

export async function signUpWithPassword(input: { name?: string, email: string, password: string, metadata?: Record<string, string | number> }) {
  const email = input.email.trim().toLowerCase()
  const fullName = input.name?.trim() || email.split('@')[0] || 'MediFile user'
  const { data, error } = await supabase.auth.signUp({
    email,
    password: input.password,
    options: { data: { full_name: fullName, ...input.metadata } },
  })
  if (error) {
    if (/already registered|already exists/i.test(error.message)) {
      throw new Error('We could not create an account with this email. If you already registered, log in or reset your password.')
    }
    throw error
  }
  if (!data.session && data.user?.identities?.length === 0) {
    throw new Error('We could not create an account with this email. If you already registered, log in or reset your password.')
  }
  return data
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}
