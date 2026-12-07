import { corsHeaders } from '../_shared/cors.ts'
import { createAdminClient, requireUser } from '../_shared/auth.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const { client, user } = await requireUser(req)
    const body = await req.json()

    const { data: adminStaff } = await client.from('hospital_staff').select('hospital_id, staff_role, is_active')
      .eq('profile_id', user.id).eq('is_active', true).eq('staff_role', 'hospital_admin').maybeSingle()
    if (!adminStaff) throw new Error('Forbidden')

    const admin = createAdminClient()
    if (body.action === 'invite') {
      await admin.auth.admin.inviteUserByEmail(body.email, { data: { full_name: body.full_name } })
      return new Response(JSON.stringify({ invited: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    if (body.action === 'update') {
      const { data, error } = await admin.from('hospital_staff').update({
        staff_role: body.staff_role,
        is_active: body.is_active,
        can_request_access: body.can_request_access,
        can_upload_records: body.can_upload_records,
        can_view_records: body.can_view_records,
      }).eq('id', body.staff_id).eq('hospital_id', adminStaff.hospital_id).select().single()
      if (error) throw error
      return new Response(JSON.stringify({ staff: data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    throw new Error('Invalid action')
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Staff operation failed' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})
