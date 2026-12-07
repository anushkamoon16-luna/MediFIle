import { corsHeaders } from '../_shared/cors.ts'

Deno.serve(async (_req) => {
  return new Response(JSON.stringify({ scheduled: 0, message: 'Reminder sender ready; connect an SMS provider before production use.' }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})
