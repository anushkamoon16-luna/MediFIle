// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DoctorDashboardPage } from '@/pages/doctor/DoctorModule'

const mocks = vi.hoisted(() => ({
  auth: {
    hospitalMemberships: [],
    membershipError: '',
    userId: null,
    refresh: vi.fn(),
  },
  getDoctorAppointmentPatientSummary: vi.fn(),
  listDoctorAppointments: vi.fn(),
  listDoctorAppointmentNotifications: vi.fn(),
  listMedicalRecords: vi.fn(),
  resolveShare: vi.fn(),
}))

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => mocks.auth }))
vi.mock('@/services/appointmentService', () => ({
  getDoctorAppointmentPatientSummary: mocks.getDoctorAppointmentPatientSummary,
  listDoctorAppointments: mocks.listDoctorAppointments,
  listDoctorAppointmentNotifications: mocks.listDoctorAppointmentNotifications,
  markDoctorNotificationRead: vi.fn(),
  rescheduleDoctorAppointment: vi.fn(),
  respondToHospitalAppointment: vi.fn(),
}))
vi.mock('@/services/patientDataService', () => ({
  createDoctorRecord: vi.fn(),
  getDoctorPatientSummary: vi.fn(),
  listDoctorPatients: vi.fn(),
  listMedicalRecords: mocks.listMedicalRecords,
}))
vi.mock('@/services/sharingService', () => ({
  createShareToken: vi.fn(),
  resolveShare: mocks.resolveShare,
  revokeShareToken: vi.fn(),
}))
vi.mock('@/services/authService', () => ({
  ensureAccountProfile: vi.fn(),
  signInWithPassword: vi.fn(),
  signUpWithPassword: vi.fn(),
}))
vi.mock('@/services/profileService', () => ({
  getDoctorProfile: vi.fn(),
  registerDoctorProfile: vi.fn(),
  saveDoctorProfile: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: { channel: vi.fn(), removeChannel: vi.fn() } }))

const appointment = {
  id: 'appointment-1',
  hospitalId: 'hospital-1',
  doctorProfileId: 'doctor-1',
  patientProfileId: 'patient-1',
  familyMemberId: null,
  patient: 'Test Patient',
  concern: 'Follow-up',
  department: 'General Medicine',
  doctor: 'Test Doctor',
  date: '2099-01-01',
  time: '10:00',
  status: 'Accepted' as const,
  priority: 'Normal',
  hospitalName: 'Test Hospital',
  sentToDoctor: true,
  requestedBy: 'hospital' as const,
  notes: undefined,
}

describe('DoctorDashboardPage patient-code lookup', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.listDoctorAppointments.mockResolvedValue([appointment])
    mocks.resolveShare.mockResolvedValue({
      type: 'patient',
      profileId: 'patient-1',
      fullName: 'Test Patient',
      familyMemberId: null,
    })
    mocks.getDoctorAppointmentPatientSummary.mockResolvedValue({
      profile: { id: 'patient-1', full_name: 'Test Patient', dob: null, phone: null, blood_group: null },
      history: [{ type: 'surgery', title: 'Appendectomy', details: 'Previous procedure', start_date: null, end_date: null }],
      symptoms: [],
      allergies: [],
      allergies_summary: '',
      medications: [],
      medications_summary: '',
      conditions: [],
      conditions_summary: '',
    })
    mocks.listMedicalRecords.mockResolvedValue([{
      id: 'record-1',
      owner_profile_id: 'patient-1',
      family_member_id: null,
      record_date: '2025-01-01',
      title: 'Lab report',
      description: 'Previous result',
    }])
  })

  afterEach(() => cleanup())

  it('opens history only for a patient with an accepted appointment assigned to the doctor', async () => {
    render(<MemoryRouter><DoctorDashboardPage /></MemoryRouter>)

    fireEvent.change(screen.getByLabelText('Patient code or link'), { target: { value: 'temporary-patient-code' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find patient' }))

    expect(await screen.findByText('Appendectomy: Previous procedure')).toBeTruthy()
    expect(mocks.resolveShare).toHaveBeenCalledWith('temporary-patient-code', 'patient')
    expect(mocks.getDoctorAppointmentPatientSummary).toHaveBeenCalledWith('appointment-1')
  })

  it('does not request history when no accepted appointment matches the patient code', async () => {
    mocks.listDoctorAppointments.mockResolvedValue([{ ...appointment, status: 'Sent' }])
    render(<MemoryRouter><DoctorDashboardPage /></MemoryRouter>)

    fireEvent.change(screen.getByLabelText('Patient code or link'), { target: { value: 'temporary-patient-code' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find patient' }))

    expect((await screen.findByRole('alert')).textContent).toContain('No accepted or completed appointment')
    await waitFor(() => expect(mocks.getDoctorAppointmentPatientSummary).not.toHaveBeenCalled())
  })
})
