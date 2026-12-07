import { corsHeaders } from '../_shared/cors.ts'
import { createAdminClient, requireUser } from '../_shared/auth.ts'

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

    return new Response(JSON.stringify({ hospital: data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Verification failed' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})
