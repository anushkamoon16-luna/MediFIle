import { corsHeaders } from '../_shared/cors.ts'
import { createAdminClient, requireUser } from '../_shared/auth.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const { client, user } = await requireUser(req)
    const body = await req.json()
    const admin = createAdminClient()
    const documentPaths = body.document_paths
    if (!Array.isArray(documentPaths) || documentPaths.length < 1 || documentPaths.length > 5
      || documentPaths.some((path: unknown) => typeof path !== 'string' || !path.startsWith(`${user.id}/`))) {
      throw new Error('Upload between one and five hospital verification documents')
    }

    await Promise.all(documentPaths.map(async (path: string) => {
      const { error } = await admin.storage.from('hospital-verification').createSignedUrl(path, 60)
      if (error) throw error
    }))

    const { data: hospital, error } = await client.rpc('register_hospital', {
      hospital_name: body.name,
      registration_number: body.registration_number,
      hospital_address: body.address ?? null,
      hospital_phone: body.phone ?? null,
      hospital_email: body.email ?? user.email ?? null,
      document_paths: documentPaths,
    })
    if (error) throw error

    return new Response(JSON.stringify({ hospital }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Registration failed' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})
