import { corsHeaders } from '../_shared/cors.ts'

Deno.serve((_req) => new Response(JSON.stringify({
  error: 'Aadhaar verification is not implemented',
  reason: 'A licensed UIDAI AUA/KUA integration is required. Full Aadhaar numbers must never reach the database.',
}), { status: 501, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }))
