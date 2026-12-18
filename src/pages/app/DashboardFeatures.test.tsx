// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { ConditionsPage, DashboardOverview, FamilyProfilesPage, MedicalHistoryPage, MedicationsPage, MediFileCardPage, ProfilePage, RecordsManager, SharedAccessPage, SymptomsPage } from '@/pages/app/DashboardFeatures'
import { localDate } from '@/lib/appointments'

const services = vi.hoisted(() => ({
  getPatientProfile: vi.fn(),
  savePatientProfile: vi.fn(),
  uploadPatientAvatar: vi.fn(),
  requestSignInEmailChange: vi.fn(),
  listMedicalRecords: vi.fn(),
  listMedicalHistory: vi.fn(),
  createMedicalRecord: vi.fn(),
  updateMedicalRecord: vi.fn(),
  deleteMedicalRecord: vi.fn(),
  listMedications: vi.fn(),
  createMedication: vi.fn(),
  updateMedication: vi.fn(),
  listConditions: vi.fn(),
  createCondition: vi.fn(),
  updateCondition: vi.fn(),
  createMedicalHistory: vi.fn(),
  updateMedicalHistory: vi.fn(),
  deleteMedicalHistory: vi.fn(),
  getRecordSignedUrl: vi.fn(),
  listPatientAppointments: vi.fn(),
  listFamilyMembers: vi.fn(),
  createFamilyMemberShareToken: vi.fn(),
  listDailySymptoms: vi.fn(),
  listHospitalPermissions: vi.fn(),
  listDoctorPermissions: vi.fn(),
  listPatientAccessRequests: vi.fn(),
  approveAccessRequest: vi.fn(),
  rejectAccessRequest: vi.fn(),
  revokeHospitalPermission: vi.fn(),
  revokeDoctorPermission: vi.fn(),
  grantDoctorAccess: vi.fn(),
  resolveShare: vi.fn(),
  createShareToken: vi.fn(),
  listSymptomEntries: vi.fn(),
}))

vi.mock('@/services/profileService', () => ({
  getPatientProfile: services.getPatientProfile,
  savePatientProfile: services.savePatientProfile,
  uploadPatientAvatar: services.uploadPatientAvatar,
}))
vi.mock('@/services/authService', () => ({
  requestSignInEmailChange: services.requestSignInEmailChange,
}))
vi.mock('@/services/patientDataService', () => ({
  listMedicalRecords: services.listMedicalRecords,
  listMedicalHistory: services.listMedicalHistory,
  createMedicalRecord: services.createMedicalRecord,
  updateMedicalRecord: services.updateMedicalRecord,
  deleteMedicalRecord: services.deleteMedicalRecord,
  listMedications: services.listMedications,
  createMedication: services.createMedication,
  updateMedication: services.updateMedication,
  listConditions: services.listConditions,
  createCondition: services.createCondition,
  updateCondition: services.updateCondition,
  createMedicalHistory: services.createMedicalHistory,
  updateMedicalHistory: services.updateMedicalHistory,
  deleteMedicalHistory: services.deleteMedicalHistory,
  getRecordSignedUrl: services.getRecordSignedUrl,
  listFamilyMembers: services.listFamilyMembers,
  listDailySymptoms: services.listDailySymptoms,
  listSymptomEntries: services.listSymptomEntries,
}))
vi.mock('@/services/appointmentService', () => ({ listPatientAppointments: services.listPatientAppointments }))
vi.mock('@/services/sharingService', () => ({
  listPatientAccessRequests: services.listPatientAccessRequests,
  listHospitalPermissions: services.listHospitalPermissions,
  listDoctorPermissions: services.listDoctorPermissions,
  createFamilyMemberShareToken: services.createFamilyMemberShareToken,
  approveAccessRequest: services.approveAccessRequest,
  rejectAccessRequest: services.rejectAccessRequest,
  revokeHospitalPermission: services.revokeHospitalPermission,
  revokeDoctorPermission: services.revokeDoctorPermission,
  grantDoctorAccess: services.grantDoctorAccess,
  resolveShare: services.resolveShare,
  createShareToken: services.createShareToken,
}))

describe('DashboardOverview', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    services.getPatientProfile.mockResolvedValue({
      id: 'patient-1',
      name: 'Ada Patient',
      dob: '',
      phone: '',
      email: 'ada@example.test',
      authEmail: 'ada@example.test',
      bloodGroup: '',
      height: '',
      weight: '',
      avatarUrl: null,
    })
    services.listMedicalRecords.mockRejectedValue(new Error('medical records unavailable'))
    services.listMedicalHistory.mockResolvedValue([])
    services.createMedicalRecord.mockResolvedValue(undefined)
    services.updateMedicalRecord.mockResolvedValue(undefined)
    services.deleteMedicalRecord.mockResolvedValue(undefined)
    services.listMedications.mockResolvedValue([])
    services.createMedication.mockResolvedValue(undefined)
    services.updateMedication.mockResolvedValue(undefined)
    services.listConditions.mockResolvedValue([])
    services.createCondition.mockResolvedValue(undefined)
    services.updateCondition.mockResolvedValue(undefined)
    services.createMedicalHistory.mockResolvedValue(undefined)
    services.updateMedicalHistory.mockResolvedValue(undefined)
    services.deleteMedicalHistory.mockResolvedValue(undefined)
    services.getRecordSignedUrl.mockResolvedValue({ signedUrl: 'https://storage.example.test/record' })
    services.listPatientAppointments.mockResolvedValue([])
    services.listFamilyMembers.mockResolvedValue([])
    services.createFamilyMemberShareToken.mockResolvedValue({ token: 'family-share-token', expiresAt: Date.now() + 300000 })
    services.listDailySymptoms.mockResolvedValue([])
    services.listHospitalPermissions.mockResolvedValue([])
    services.listDoctorPermissions.mockResolvedValue([])
    services.listPatientAccessRequests.mockResolvedValue([])
    services.approveAccessRequest.mockResolvedValue(undefined)
    services.rejectAccessRequest.mockResolvedValue(undefined)
    services.revokeHospitalPermission.mockResolvedValue(undefined)
    services.revokeDoctorPermission.mockResolvedValue(undefined)
    services.grantDoctorAccess.mockResolvedValue(undefined)
    services.resolveShare.mockResolvedValue(null)
    services.listSymptomEntries.mockResolvedValue([])
  })

  afterEach(() => cleanup())

  it('renders the original dashboard widgets when one data source fails', async () => {
    render(<MemoryRouter><DashboardOverview /></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: 'Good morning, Ada' })).toBeTruthy()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('medical records unavailable'))

    expect(screen.getByRole('link', { name: /Medical records/ }).textContent).toContain('—')
    expect(screen.getByRole('link', { name: /Active shares/ }).textContent).toContain('0')
    expect(screen.getByRole('heading', { name: 'Recent medical records' })).toBeTruthy()
    expect(screen.getByText('Medical records are unavailable.')).toBeTruthy()
    expect(screen.getByRole('link', { name: /MediFile card/ })).toBeTruthy()
  })

  it('keeps the original dashboard visible when profile data fails', async () => {
    services.getPatientProfile.mockRejectedValue(new Error('profile unavailable'))
    services.listMedicalRecords.mockResolvedValue([{
      id: 'record-1',
      record_date: '2026-12-01',
      category: 'prescription',
      title: 'Current prescription',
      provider_name: 'Clinic',
      verification_status: 'self_uploaded',
    }])

    render(<MemoryRouter><DashboardOverview /></MemoryRouter>)

    expect(await screen.findByRole('heading', { name: 'Your MediFile dashboard' })).toBeTruthy()
    expect((await screen.findByRole('alert')).textContent).toContain('Profile: profile unavailable')
    expect(screen.getByRole('link', { name: /Medical records/ }).textContent).toContain('1')
    expect(screen.getByText('Current prescription')).toBeTruthy()
    expect(screen.getByRole('link', { name: /MediFile card/ }).textContent).toContain('Your MediFile account')
  })

  it('shows the patient share link and copies the code for a hospital', async () => {
    services.createShareToken.mockResolvedValue({ token: 'patient-share-code', expiresAt: Date.now() + 300000 })
    const clipboard = { writeText: vi.fn().mockResolvedValue(undefined) }
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard })

    render(<MediFileCardPage />)

    const shareLink = await screen.findByLabelText('Link to share with hospital') as HTMLInputElement
    expect(shareLink.value).toBe(`${window.location.origin}/share/patient/patient-share-code`)
    fireEvent.click(screen.getByRole('button', { name: 'Copy code' }))
    await waitFor(() => expect(clipboard.writeText).toHaveBeenCalledWith('patient-share-code'))
  })

  it('creates a record with an optional private attachment', async () => {
    services.listFamilyMembers.mockResolvedValue([])
    services.listMedicalRecords
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        id: 'record-1',
        record_date: '2026-12-18',
        category: 'blood_test',
        title: 'Blood test',
        provider_name: 'Clinic',
        verification_status: 'self_uploaded',
        file_path: 'patient-1/record-1/report.pdf',
        mime_type: 'application/pdf',
        size_bytes: 10,
      }])

    render(<RecordsManager />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add record' }))
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-18' } })
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Blood test' } })
    fireEvent.change(screen.getByLabelText('Doctor or provider'), { target: { value: 'Clinic' } })
    const file = new window.File(['report'], 'report.pdf', { type: 'application/pdf' })
    const attachmentInput = screen.getByLabelText(/Attach report/) as HTMLInputElement
    fireEvent.change(attachmentInput, { target: { files: [file] } })
    expect(attachmentInput.files?.[0]?.name).toBe('report.pdf')
    fireEvent.click(screen.getByRole('button', { name: 'Save record' }))

    await waitFor(() => expect(services.createMedicalRecord).toHaveBeenCalledWith({
      date: '2026-12-18',
      type: 'Test report',
      description: 'Blood test',
      provider: 'Clinic',
      familyMemberId: null,
      file: expect.objectContaining({ name: 'report.pdf', type: 'application/pdf' }),
    }))
    expect(await screen.findByText('Blood test')).toBeTruthy()
  })

  it('edits an existing record and keeps its attachment when no replacement is selected', async () => {
    services.listFamilyMembers.mockResolvedValue([])
    services.listMedicalRecords.mockResolvedValue([{
      id: 'record-1',
      record_date: '2026-12-18',
      category: 'prescription',
      title: 'Old prescription',
      provider_name: 'Clinic',
      verification_status: 'self_uploaded',
      file_path: 'patient-1/record-1/report.pdf',
      mime_type: 'application/pdf',
      size_bytes: 10,
    }])

    render(<RecordsManager />)
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Old prescription' }))
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Updated prescription' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(services.updateMedicalRecord).toHaveBeenCalledWith('record-1', {
      date: '2026-12-18',
      type: 'Prescription',
      description: 'Updated prescription',
      provider: 'Clinic',
      file: undefined,
    }))
  })

  it('removes a medical record from the patient list after the owner-scoped delete succeeds', async () => {
    services.listFamilyMembers.mockResolvedValue([])
    services.listMedicalRecords.mockResolvedValue([{
      id: 'record-1',
      record_date: '2026-12-18',
      category: 'prescription',
      title: 'Old prescription',
      provider_name: 'Clinic',
      verification_status: 'self_uploaded',
      file_path: null,
      mime_type: null,
      size_bytes: null,
    }])

    render(<RecordsManager />)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Old prescription' }))

    await waitFor(() => expect(services.deleteMedicalRecord).toHaveBeenCalledWith('record-1'))
    await waitFor(() => expect(screen.queryByText('Old prescription')).toBeNull())
  })

  it('includes medical records in the year and month history timeline', async () => {
    services.listMedicalHistory.mockResolvedValue([{
      id: 'history-1',
      start_date: '2026-03-12',
      title: 'Surgery',
      type: 'surgery',
      details: 'Follow-up needed',
    }])
    services.listMedicalRecords.mockResolvedValue([{
      id: 'record-1',
      record_date: '2026-03-15',
      category: 'blood_test',
      title: 'Lab result',
      provider_name: 'Clinic',
    }])

    render(<MedicalHistoryPage />)

    expect(await screen.findByRole('heading', { name: 'March' })).toBeTruthy()
    expect(screen.getByText('Lab result')).toBeTruthy()
    expect(screen.getByText('Surgery')).toBeTruthy()
  })

  it('edits a medical history entry using a supported history category', async () => {
    services.listMedicalHistory.mockResolvedValue([{
      id: 'history-1',
      start_date: '2026-03-12',
      title: 'Follow-up',
      type: 'illness',
      details: 'Previous details',
    }])
    services.listMedicalRecords.mockResolvedValue([])
    services.updateMedicalHistory.mockResolvedValue({
      id: 'history-1',
      start_date: '2026-03-12',
      title: 'Follow-up visit',
      type: 'condition',
      details: 'Updated details',
    })

    render(<MedicalHistoryPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Follow-up' }))
    fireEvent.change(screen.getByLabelText('Problem or event'), { target: { value: 'Follow-up visit' } })
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Condition' } })
    fireEvent.change(screen.getByLabelText('Details'), { target: { value: 'Updated details' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(services.updateMedicalHistory).toHaveBeenCalledWith('history-1', {
      date: '2026-03-12',
      title: 'Follow-up visit',
      category: 'Condition',
      details: 'Updated details',
    }))
  })

  it('edits medication dose frequency and reminder times', async () => {
    services.listMedications.mockResolvedValue([{
      id: 'medication-1',
      name: 'Vitamin D',
      dosage: '1000 IU',
      quantity: '1 capsule',
      times: ['08:00'],
      frequency: 'Once a day',
      daysOfWeek: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      active: true,
    }])
    services.updateMedication.mockResolvedValue({
      id: 'medication-1',
      name: 'Vitamin D3',
      dosage: '2000 IU',
      quantity: '1 capsule',
      times: ['08:00', '20:00'],
      frequency: 'Twice a day',
      daysOfWeek: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      active: true,
    })

    render(<MedicationsPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Open' }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit medication' }))
    fireEvent.change(screen.getByLabelText('Medication name'), { target: { value: 'Vitamin D3' } })
    fireEvent.change(screen.getByLabelText('Dosage'), { target: { value: '2000 IU' } })
    fireEvent.change(screen.getByLabelText('How often'), { target: { value: 'Twice a day' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sun' }))
    fireEvent.change(screen.getByLabelText('Dose 2 reminder'), { target: { value: '20:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save medication schedule' }))

    await waitFor(() => expect(services.updateMedication).toHaveBeenCalledWith('medication-1', {
      name: 'Vitamin D3',
      dosage: '2000 IU',
      quantity: '1 capsule',
      times: ['08:00', '20:00'],
      frequency: 'Twice a day',
      daysOfWeek: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    }))
  })

  it('edits an existing condition rather than creating a duplicate', async () => {
    services.listConditions.mockResolvedValue([{
      id: 'condition-1',
      name: 'Asthma',
      diagnosed: '2022-03-01',
      status: 'Managed',
      notes: 'Current plan',
    }])
    services.updateCondition.mockResolvedValue({
      id: 'condition-1',
      name: 'Asthma',
      diagnosed: '2022-03-01',
      status: 'Monitoring',
      notes: 'Updated plan',
    })

    render(<ConditionsPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'View / manage' }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit condition' }))
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Monitoring' } })
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Updated plan' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(services.updateCondition).toHaveBeenCalledWith('condition-1', {
      name: 'Asthma',
      diagnosed: '2022-03-01',
      status: 'Monitoring',
      notes: 'Updated plan',
    }))
    expect(services.createCondition).not.toHaveBeenCalled()
  })

  it('creates a separate family-member share code for only the selected profile', async () => {
    services.listFamilyMembers.mockResolvedValue([{
      id: 'family-1',
      full_name: 'Casey Patient',
      dob: '2015-04-03',
      gender: 'other',
      relationship: 'Child',
      health_status: 'Good',
      allergies_summary: '',
      medications_summary: '',
      conditions_summary: '',
      medical_history_summary: '',
      symptoms_summary: '',
      records: 2,
    }])

    render(<FamilyProfilesPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Generate share code' }))

    await waitFor(() => expect(services.createFamilyMemberShareToken).toHaveBeenCalledWith('family-1'))
    expect(await screen.findByText('Only Casey Patient’s profile')).toBeTruthy()
    expect(screen.getByText('family-share-token')).toBeTruthy()
  })

  it('approves hospital access through the user-selected end date', async () => {
    services.listPatientAccessRequests.mockResolvedValue([{
      id: 'request-1',
      purpose: 'Consultation',
      categories: ['blood_test'],
      requested_duration_hours: 24,
      status: 'pending',
      created_at: '2026-12-18T10:00:00.000Z',
      family_member_id: null,
      family_members: null,
      hospitals: { name: 'City Clinic' },
    }])

    render(<SharedAccessPage />)
    const endDate = await screen.findByLabelText('Access end date for City Clinic')
    fireEvent.change(endDate, { target: { value: localDate(10) } })
    fireEvent.click(screen.getByRole('button', { name: 'Approve requested access' }))

    await waitFor(() => expect(services.approveAccessRequest).toHaveBeenCalledWith(
      'request-1',
      expect.any(Number),
      ['blood_test'],
    ))
    const grantedHours = services.approveAccessRequest.mock.calls[0][1] as number
    expect(grantedHours).toBeGreaterThan(24)
    expect(grantedHours).toBeLessThanOrEqual(720)
  })

  it('lets the patient revoke an active hospital grant', async () => {
    services.listHospitalPermissions.mockResolvedValue([{
      id: 'permission-1',
      hospital_id: 'hospital-1',
      family_member_id: null,
      categories: ['prescription'],
      expires_at: new Date(Date.now() + 86400000).toISOString(),
      status: 'active',
      family_members: null,
      hospitals: { name: 'City Clinic' },
    }])

    render(<SharedAccessPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke access' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm revoke' }))

    await waitFor(() => expect(services.revokeHospitalPermission).toHaveBeenCalledWith('permission-1'))
  })

  it('uploads a selected profile photo and displays the saved private URL', async () => {
    services.getPatientProfile.mockResolvedValue({
      id: 'patient-1',
      name: 'Ada Patient',
      dob: '',
      phone: '',
      email: 'ada@example.test',
      authEmail: 'ada@example.test',
      bloodGroup: '',
      height: '',
      weight: '',
      avatarUrl: null,
    })
    services.uploadPatientAvatar.mockResolvedValue({
      path: 'patient-1/photo.png',
      url: 'https://storage.example.test/signed-photo',
    })
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:profile-preview') })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })

    render(<ProfilePage onNameChange={vi.fn()} />)
    const photo = new File(['image'], 'profile.png', { type: 'image/png' })
    fireEvent.change(await screen.findByLabelText('Choose photo'), { target: { files: [photo] } })
    fireEvent.click(screen.getByRole('button', { name: 'Save photo' }))

    await waitFor(() => expect(services.uploadPatientAvatar).toHaveBeenCalledWith(photo))
    const image = await screen.findByAltText('Profile photo')
    expect(image.getAttribute('src')).toBe('https://storage.example.test/signed-photo')
  })

  it('sends a sign-in email change request without using the contact email field', async () => {
    services.getPatientProfile.mockResolvedValue({
      id: 'patient-1',
      name: 'Ada Patient',
      dob: '',
      phone: '',
      email: 'contact@example.test',
      authEmail: 'ada@example.test',
      bloodGroup: '',
      height: '',
      weight: '',
      avatarUrl: null,
    })
    services.requestSignInEmailChange.mockResolvedValue(undefined)

    render(<ProfilePage onNameChange={vi.fn()} />)
    fireEvent.change(await screen.findByLabelText('New sign-in email'), {
      target: { value: 'new@example.test' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send confirmation email' }))

    await waitFor(() => expect(services.requestSignInEmailChange).toHaveBeenCalledWith('new@example.test'))
    expect(screen.getByText('Current sign-in email: ada@example.test. A change takes effect after you confirm the email instructions.')).toBeTruthy()
    expect((await screen.findByRole('status')).textContent).toContain('Your current sign-in email remains active until then.')
  })

  it('limits symptom attachments to file types supported by private storage', async () => {
    render(<SymptomsPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Add symptom' }))

    const attachmentInput = await screen.findByLabelText('Attach symptom photo or report') as HTMLInputElement
    expect(attachmentInput.accept).toBe('application/pdf,image/jpeg,image/png,image/webp')
  })
})
