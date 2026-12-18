import { listMedicalRecords } from '@/services/patientDataService'
import type { MedicalRecord } from '@/lib/medicalRecordTypes'

export async function getMedicalRecords(): Promise<MedicalRecord[]> {
  const rows = await listMedicalRecords()
  return rows.map((row) => ({
    id: row.id,
    date: row.record_date,
    type: row.category === 'blood_test' ? 'Lab Results'
      : row.category === 'prescription' ? 'Prescription'
        : row.category === 'xray' ? 'X-Ray'
          : row.category,
    description: row.description ?? row.title,
    doctor: row.provider_name ?? 'Not specified',
    status: row.verification_status,
  }))
}
