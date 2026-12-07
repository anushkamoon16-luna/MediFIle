import { corsHeaders } from '../_shared/cors.ts'
import { createAdminClient, requireUser } from '../_shared/auth.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const { client, user } = await requireUser(req)
    const body = await req.json()

    const { data: staff } = await client
      .from('hospital_staff')
      .select('hospital_id, can_upload_records, is_active')
      .eq('profile_id', user.id)
      .eq('is_active', true)
      .eq('can_upload_records', true)
      .maybeSingle()

    if (!staff) throw new Error('Forbidden')

    const { data: permission } = await client
      .from('access_permissions')
      .select('id, expires_at, status, categories')
      .eq('hospital_id', staff.hospital_id)
      .eq('patient_profile_id', body.patient_profile_id)
      .eq('status', 'active')
      .gte('expires_at', new Date().toISOString())
      .maybeSingle()

    if (!permission) throw new Error('Active patient permission required')

    const admin = createAdminClient()
    const recordId = crypto.randomUUID()
    const recordPath = `${body.patient_profile_id}/${body.family_member_id || 'self'}/${recordId}.${body.extension || 'pdf'}`

    const binary = Uint8Array.from(atob(body.file_base64), (character) => character.charCodeAt(0))
    if (binary.byteLength > 10 * 1024 * 1024) throw new Error('File exceeds 10 MB')

    const { error: uploadError } = await admin.storage
      .from('medical-records')
      .upload(recordPath, binary, {
        contentType: body.mime_type,
        upsert: false,
      })
    if (uploadError) throw uploadError

    const { data: record, error } = await admin
      .from('medical_records')
      .insert({
        id: recordId,
        owner_profile_id: body.patient_profile_id,
        family_member_id: body.family_member_id || null,
        category: body.category,
        title: body.title,
        description: body.description || null,
        file_path: recordPath,
        mime_type: body.mime_type,
        size_bytes: binary.byteLength,
        record_date: body.record_date,
        uploaded_by: user.id,
        uploaded_by_hospital_id: staff.hospital_id,
        uploaded_by_staff_id: user.id,
        verification_status: 'hospital_verified',
      })
      .select()
      .single()

    if (error) throw error

    await admin.rpc('log_access', {
      patient: body.patient_profile_id,
      record: record.id,
      action: 'hospital_record_uploaded',
      hospital: staff.hospital_id,
    })

    return new Response(JSON.stringify({ record }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Upload failed' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
