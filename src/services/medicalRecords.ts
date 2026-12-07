export type MedicalRecord = {
  id: string
  date: string
  type: 'Lab Results' | 'Consultation' | 'Prescription' | 'X-Ray'
  description: string
  doctor: string
  status: 'Reviewed' | 'Completed' | 'Active'
}

export async function getMedicalRecords(): Promise<MedicalRecord[]> {
  // Replace with a Supabase query once authentication and migrations are configured.
  return [
    { id: '1', date: '2026-04-08', type: 'Lab Results', description: 'Complete Blood Count (CBC)', doctor: 'Dr. Sarah Johnson', status: 'Reviewed' },
    { id: '2', date: '2026-03-22', type: 'Consultation', description: 'Annual Physical Examination', doctor: 'Dr. Michael Chen', status: 'Completed' },
    { id: '3', date: '2026-03-15', type: 'Prescription', description: 'Lisinopril 10mg', doctor: 'Dr. Sarah Johnson', status: 'Active' },
    { id: '4', date: '2026-02-28', type: 'X-Ray', description: 'Chest X-Ray', doctor: 'Dr. Robert Martinez', status: 'Reviewed' },
  ]
}
