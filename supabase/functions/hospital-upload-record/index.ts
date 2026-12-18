import { corsHeaders } from '../_shared/cors.ts'
import { createAdminClient, requireUser } from '../_shared/auth.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const { client, user } = await requireUser(req)
    const body = await req.json()

    const hospitalId = body.hospital_id
    if (typeof hospitalId !== 'string'
      || typeof body.patient_profile_id !== 'string'
      || typeof body.title !== 'string'
      || !body.title.trim()
      || typeof body.record_date !== 'string'
      || !/^\d{4}-\d{2}-\d{2}$/.test(body.record_date)
      || new Date(`${body.record_date}T00:00:00Z`).toISOString().slice(0, 10) !== body.record_date
      || !['blood_test', 'prescription', 'discharge_summary', 'other'].includes(body.category)) {
      throw new Error('A valid hospital, patient, title, category, and record date are required')
    }

    const { data: staff, error: staffError } = await client
      .from('hospital_staff')
      .select('hospital_id, can_upload_records, is_active')
      .eq('profile_id', user.id)
      .eq('hospital_id', hospitalId)
      .eq('is_active', true)
      .eq('can_upload_records', true)
      .maybeSingle()

    if (staffError) throw staffError
    if (!staff) throw new Error('Forbidden')

    let permissionQuery = client
      .from('access_permissions')
      .select('id, expires_at, status, categories')
      .eq('hospital_id', staff.hospital_id)
      .eq('patient_profile_id', body.patient_profile_id)
      .eq('status', 'active')
      .gte('expires_at', new Date().toISOString())
      .contains('categories', [body.category])
    permissionQuery = body.family_member_id
      ? permissionQuery.eq('family_member_id', body.family_member_id)
      : permissionQuery.is('family_member_id', null)
    const { data: permission, error: permissionError } = await permissionQuery
      .limit(1)
      .maybeSingle()

    if (permissionError) throw permissionError
    if (!permission) throw new Error('Active patient permission required')
    const admin = createAdminClient()
    const recordId = crypto.randomUUID()
    let recordPath: string | null = null
    let binary: Uint8Array | null = null

    if (body.file_base64) {
      if (typeof body.file_base64 !== 'string' || typeof body.extension !== 'string'
        || body.file_base64.length > 14 * 1024 * 1024
        || !/^[A-Za-z0-9+/]*={0,2}$/.test(body.file_base64)) {
        throw new Error('Invalid attachment payload')
      }
      if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(body.mime_type)) {
        throw new Error('Unsupported file type')
      }
      binary = Uint8Array.from(atob(body.file_base64), (character) => character.charCodeAt(0))
      if (binary.byteLength > 10 * 1024 * 1024) throw new Error('File exceeds 10 MB')
      const extension = String(body.extension ?? 'pdf').replace(/[^a-zA-Z0-9]/g, '')
      recordPath = `${body.patient_profile_id}/${recordId}/${crypto.randomUUID()}.${extension}`

      const { error: uploadError } = await admin.storage
        .from('medical-records')
        .upload(recordPath, binary, {
          contentType: body.mime_type,
          upsert: false,
        })
      if (uploadError) throw uploadError
    }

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
        mime_type: body.mime_type || null,
        size_bytes: binary?.byteLength ?? null,
        record_date: body.record_date,
        uploaded_by: user.id,
        uploaded_by_hospital_id: staff.hospital_id,
        uploaded_by_staff_id: user.id,
        verification_status: 'hospital_verified',
      })
      .select()
      .single()

    if (error) {
      if (recordPath) {
        const { error: cleanupError } = await admin.storage.from('medical-records').remove([recordPath])
        if (cleanupError) throw new Error(`Record save failed and uploaded file cleanup failed: ${cleanupError.message}`)
      }
      throw error
    }

    const { error: logError } = await admin.from('access_logs').insert({
      actor_profile_id: user.id,
      hospital_id: staff.hospital_id,
      patient_profile_id: body.patient_profile_id,
      record_id: record.id,
      action: 'hospital_record_uploaded',
    })
    if (logError) {
      const { error: rollbackError } = await admin.from('medical_records').delete().eq('id', record.id)
      if (rollbackError) {
        throw new Error(`Access audit failed and record rollback failed: ${rollbackError.message}`)
      }
      if (recordPath) {
        const { error: cleanupError } = await admin.storage.from('medical-records').remove([recordPath])
        if (cleanupError) throw new Error(`Access audit failed and uploaded file cleanup failed: ${cleanupError.message}`)
      }
      throw logError
    }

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
