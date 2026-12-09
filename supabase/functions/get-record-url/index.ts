import { corsHeaders } from '../_shared/cors.ts'
import { createAdminClient, requireUser } from '../_shared/auth.ts'

declare const Deno: {
  serve(handler: (req: Request) => Response | Promise<Response>): void
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const { client, user } = await requireUser(req)
    const { record_id } = await req.json()
    if (!record_id) throw new Error('record_id is required')

    const { data: record, error } = await client
      .from('medical_records')
      .select('id, owner_profile_id, file_path')
      .eq('id', record_id)
      .maybeSingle()

    if (error || !record) throw new Error('Record not found or access denied')

    let allowed = record.owner_profile_id === user.id
    if (!allowed) {
      const { data } = await client.rpc('hospital_can_view_record', { record_id })
      allowed = data === true
    }
    if (!allowed) throw new Error('Access denied')

    const { error: logError } = await client.rpc('log_access', {
      patient: record.owner_profile_id,
      record_id: record.id,
      action: 'record_viewed',
    })
    
        if (logError) throw logError

    const admin = createAdminClient()
    const { data, error: signedError } = await admin.storage
      .from('medical-records')
      .createSignedUrl(record.file_path, 120)

    if (signedError || !data?.signedUrl) throw new Error('Could not create signed URL')
    return new Response(JSON.stringify({ signedUrl: data.signedUrl }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Request failed' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
