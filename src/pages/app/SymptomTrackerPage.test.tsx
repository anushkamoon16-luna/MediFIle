// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SymptomTrackerPage from '@/pages/app/SymptomTrackerPage'

const services = vi.hoisted(() => ({
  listDailySymptoms: vi.fn(),
  saveDailySymptom: vi.fn(),
  deleteDailySymptom: vi.fn(),
}))

vi.mock('@/services/patientDataService', () => ({
  listDailySymptoms: services.listDailySymptoms,
  saveDailySymptom: services.saveDailySymptom,
  deleteDailySymptom: services.deleteDailySymptom,
}))

describe('SymptomTrackerPage error handling', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    services.listDailySymptoms.mockResolvedValue([])
    services.saveDailySymptom.mockRejectedValue(new Error('Could not reach symptom storage.'))
    services.deleteDailySymptom.mockResolvedValue(undefined)
  })

  afterEach(() => cleanup())

  it('shows a clear error when saving a symptom entry fails', async () => {
    render(<SymptomTrackerPage />)
    await screen.findByLabelText('Selected date strip')
    fireEvent.click(screen.getByRole('button', { name: 'Save symptoms' }))

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Could not reach symptom storage.'))
  })
})