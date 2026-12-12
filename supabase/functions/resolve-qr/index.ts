declare const Deno: {
  serve(handler: (request: Request) => Response | Promise<Response>): void
}

import { corsHeaders } from '../_shared/cors.ts'
import { createAdminClient, requireUser } from '../_shared/auth.ts'

async function tokenHash(token: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const { client, user } = await requireUser(req)
    const { token, type } = await req.json()
    if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) {
      throw new Error('Invalid or expired share link')
    }
    if (type !== 'patient' && type !== 'doctor') throw new Error('Invalid share type')

    const admin = createAdminClient()
    const { data: share, error: shareError } = await admin.from('share_tokens')
      .select('profile_id,family_member_id,token_type,expires_at,revoked_at')
      .eq('token_hash', await tokenHash(token))
      .eq('token_type', type)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle()
    if (shareError) throw shareError
    if (!share) throw new Error('This share link is invalid, revoked, or expired')

    if (type === 'patient') {
      if (share.profile_id !== user.id) {
        const { data: staff, error: staffError } = await client.from('hospital_staff')
          .select('hospital_id,hospitals!inner(status)')
          .eq('profile_id', user.id)
          .eq('is_active', true)
          .eq('can_request_access', true)
          .eq('hospitals.status', 'verified')
          .limit(1)
          .maybeSingle()
        if (staffError) throw staffError
        if (!staff) throw new Error('Only the profile owner or staff at a verified hospital can resolve patient share links')
      }

      let fullName: string
      if (share.family_member_id) {
        const { data: familyMember, error: familyMemberError } = await admin.from('family_members')
          .select('id,full_name')
          .eq('id', share.family_member_id)
          .eq('guardian_id', share.profile_id)
          .single()
        if (familyMemberError) throw familyMemberError
        fullName = familyMember.full_name
      } else {
        const { data: profile, error: profileError } = await admin.from('profiles')
          .select('full_name')
          .eq('id', share.profile_id)
          .single()
        if (profileError) throw profileError
        fullName = profile.full_name
      }

      return new Response(JSON.stringify({
        type: 'patient',
        profileId: share.profile_id,
        fullName,
        familyMemberId: share.family_member_id,
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    const { data: doctor, error: doctorError } = await admin.from('doctor_profiles')
      .select('profile_id,qualification,experience_years,registration_number,specialization,availability,profiles!inner(full_name,phone)')
      .eq('profile_id', share.profile_id)
      .single()
    if (doctorError) throw doctorError
    const doctorIdentity = Array.isArray(doctor.profiles) ? doctor.profiles[0] : doctor.profiles

    return new Response(JSON.stringify({
      type: 'doctor',
      profileId: doctor.profile_id,
      fullName: doctorIdentity.full_name,
      phone: doctorIdentity.phone,
      qualification: doctor.qualification,
      experienceYears: doctor.experience_years,
      registrationNumber: doctor.registration_number,
      specialization: doctor.specialization,
      availability: doctor.availability,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'QR resolution failed' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})
