import { corsHeaders } from '../_shared/cors.ts'
import { requireUser } from '../_shared/auth.ts'

// Define the runtime API for editors that are not using the Deno language server.
declare const Deno: {
  serve(handler: (request: Request) => Response | Promise<Response>): void
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const { client } = await requireUser(req)
    const body = await req.json()
    if (!['verified', 'rejected', 'suspended'].includes(body.status)) throw new Error('Invalid status')
    if (typeof body.hospital_id !== 'string') throw new Error('Hospital ID is required')

    const { data, error } = await client.rpc('decide_hospital_verification', {
      target_hospital: body.hospital_id,
      decision: body.status,
      review_notes: typeof body.notes === 'string' ? body.notes : null,
    })
    if (error) throw error
    return new Response(JSON.stringify({ hospital: data }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Verification failed' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})
