// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getHospitalVerificationDocumentUrl,
  listPendingHospitalVerifications,
} from '@/services/hospitalService'
import AdminHospitalVerificationPage from '@/pages/admin/AdminHospitalVerificationPage'

vi.mock('@/services/hospitalService', () => ({
  decideHospitalVerification: vi.fn(),
  getHospitalVerificationDocumentUrl: vi.fn(),
  listPendingHospitalVerifications: vi.fn(),
}))

const hospital = {
  id: 'hospital-id',
  name: 'Verification Fixture Hospital',
  registration_number: 'FIXTURE-123',
  address: null,
  phone: null,
  email: null,
  created_at: '2026-01-01T00:00:00.000Z',
  hospital_verifications: [
    {
      id: 'previous-submission',
      document_paths: ['staff-id/old-document.pdf'],
      submitted_at: '2026-01-01T00:00:00.000Z',
      decision: 'rejected',
    },
    {
      id: 'current-submission',
      document_paths: ['staff-id/current-document.pdf'],
      submitted_at: '2026-02-01T00:00:00.000Z',
      decision: null,
    },
  ],
} as Awaited<ReturnType<typeof listPendingHospitalVerifications>>[number]

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminHospitalVerificationPage />
    </MemoryRouter>,
  )
}

describe('AdminHospitalVerificationPage current document approval', () => {
  beforeEach(() => {
    vi.mocked(listPendingHospitalVerifications).mockResolvedValue([hospital])
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('disables approval when a current verification document is unavailable', async () => {
    vi.mocked(getHospitalVerificationDocumentUrl).mockRejectedValue(new Error('File unavailable'))

    renderPage()

    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Approve' }) as HTMLButtonElement).disabled).toBe(true)
    })
    expect(getHospitalVerificationDocumentUrl).toHaveBeenCalledTimes(1)
    expect(getHospitalVerificationDocumentUrl).toHaveBeenCalledWith('staff-id/current-document.pdf')
    expect(screen.queryByText('Open document')).toBeNull()
  })

  it('enables approval when every current submission document is available', async () => {
    vi.mocked(getHospitalVerificationDocumentUrl).mockResolvedValue('https://example.invalid/current-document')

    renderPage()

    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Approve' }) as HTMLButtonElement).disabled).toBe(false)
    })
    expect(screen.getByText('Open document')).toBeTruthy()
  })

  it('disables approval when the current submission reuses a previous document', async () => {
    vi.mocked(listPendingHospitalVerifications).mockResolvedValue([{
      ...hospital,
      hospital_verifications: [
        ...hospital.hospital_verifications.slice(0, 1),
        {
          ...hospital.hospital_verifications[1],
          document_paths: ['staff-id/old-document.pdf'],
        },
      ],
    }])
    vi.mocked(getHospitalVerificationDocumentUrl).mockResolvedValue('https://example.invalid/old-document')

    renderPage()

    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Approve' }) as HTMLButtonElement).disabled).toBe(true)
    })
  })
})
