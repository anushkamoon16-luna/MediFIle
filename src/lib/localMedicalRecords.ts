import type { LocalFileAttachment } from '@/lib/localFiles'

export type LocalMedicalRecord = {
  id: number | string
  date: string
  type: string
  description: string
  doctor: string
  status: string
  patientName?: string
  attachment?: LocalFileAttachment
  filePath?: string | null
  mimeType?: string | null
  sizeBytes?: number | null
}

export const medicalRecordsKey = 'medifile-records'

export const initialMedicalRecords: LocalMedicalRecord[] = [
  { id: '1', date: '2026-04-08', type: 'Test report', description: 'Complete Blood Count (CBC)', doctor: 'Dr. Sarah Johnson', status: 'Reviewed' },
  { id: '2', date: '2026-03-22', type: 'Consultation', description: 'Annual Physical Examination', doctor: 'Dr. Michael Chen', status: 'Completed' },
  { id: '3', date: '2026-03-15', type: 'Prescription', description: 'Lisinopril 10mg', doctor: 'Dr. Sarah Johnson', status: 'Active' },
]

export function addLocalMedicalRecord(record: LocalMedicalRecord) {
  addLocalMedicalRecords([record])
}

export function addLocalMedicalRecords(records: LocalMedicalRecord[]) {
  const saved = localStorage.getItem(medicalRecordsKey)
  const current = saved ? JSON.parse(saved) as LocalMedicalRecord[] : initialMedicalRecords
  if (!Array.isArray(current)) throw new Error('Saved medical records are not in the expected format.')
  localStorage.setItem(medicalRecordsKey, JSON.stringify([...current, ...records]))
}
