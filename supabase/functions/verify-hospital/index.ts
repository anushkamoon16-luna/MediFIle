import { corsHeaders } from '../_shared/cors.ts'
import { createAdminClient, requireUser } from '../_shared/auth.ts'

// Define the runtime API for editors that are not using the Deno language server.
declare const Deno: {
  serve(handler: (request: Request) => Response | Promise<Response>): void
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const { client, user } = await requireUser(req)
    const { data: profile } = await client.from('profiles').select('role').eq('id', user.id).single()
    if (profile?.role !== 'platform_admin') throw new Error('Forbidden')

    const body = await req.json()
    if (!['verified', 'rejected', 'suspended'].includes(body.status)) throw new Error('Invalid status')

    const admin = createAdminClient()
    const { data, error } = await admin.from('hospitals').update({
      status: body.status,
      verified_at: body.status === 'verified' ? new Date().toISOString() : null,
      verified_by: user.id,
    }).eq('id', body.hospital_id).select().single()
    if (error) throw error

    const { error: permissionsError } = await admin.from('hospital_staff')
      .update({
        can_request_access: body.status === 'verified',
        can_view_records: body.status === 'verified',
        can_upload_records: body.status === 'verified',
      })
      .eq('hospital_id', body.hospital_id)
      .eq('staff_role', 'hospital_admin')
    if (permissionsError) throw permissionsError

    return new Response(JSON.stringify({ hospital: data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Verification failed' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})
