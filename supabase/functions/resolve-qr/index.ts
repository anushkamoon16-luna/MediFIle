declare const Deno: {
  serve(handler: (request: Request) => Response | Promise<Response>): void
}

import { corsHeaders } from '../_shared/cors.ts'
import { requireUser } from '../_shared/auth.ts'

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    await requireUser(req)
    const { code } = await req.json()
    if (!code || !code.startsWith('MF-')) throw new Error('Invalid MediFile code')

    if (!/^MF-[A-Z]+-[0-9]{4}-[0-9]{4}$/.test(code)) throw new Error('Invalid MediFile code')

    return new Response(JSON.stringify({ valid: true, code, records: 'no-record-access-granted' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'QR resolution failed' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})
