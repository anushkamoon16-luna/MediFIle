import { corsHeaders } from '../_shared/cors.ts'
import { createAdminClient, requireUser } from '../_shared/auth.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const { user } = await requireUser(req)
    const body = await req.json()
    const admin = createAdminClient()
    const { data: hospital, error } = await admin.from('hospitals').insert({
      name: body.name,
      registration_number: body.registration_number,
      address: body.address,
      phone: body.phone,
      email: body.email,
      status: 'pending',
    }).select().single()
    if (error) throw error

    const { error: staffError } = await admin.from('hospital_staff').insert({
      hospital_id: hospital.id,
      profile_id: user.id,
      staff_role: 'hospital_admin',
      is_active: true,
      can_request_access: false,
      can_upload_records: false,
      can_view_records: false,
    })
    if (staffError) throw staffError

    const { error: profileError } = await admin.from('profiles')
      .update({ role: 'hospital_staff' })
      .eq('id', user.id)
    if (profileError) throw profileError

    return new Response(JSON.stringify({ hospital }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Registration failed' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})
