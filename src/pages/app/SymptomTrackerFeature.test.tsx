// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { localDate } from '@/lib/appointments'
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

describe('SymptomTrackerPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    services.listDailySymptoms.mockResolvedValue([])
    services.saveDailySymptom.mockResolvedValue(undefined)
    services.deleteDailySymptom.mockResolvedValue(undefined)
  })

  afterEach(() => cleanup())

  it('keeps dates in a compact strip and opens a calendar highlighting logged days', async () => {
    services.listDailySymptoms.mockResolvedValue([{
      recorded_at: localDate(0),
      mood: 'Happy',
      symptom: 'Cramps',
      genital_health: null,
      activity: null,
      digestive_symptoms: [],
      other_activities: [],
      weight_kg: null,
      sleep_hours: null,
      water_ml: null,
      body_temperature_c: null,
      notes: null,
    }])

    render(<SymptomTrackerPage />)

    expect(await screen.findByLabelText('Selected date strip')).toBeTruthy()
    expect(screen.queryByRole('grid')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Open full calendar' }))
    const loggedDates = await screen.findAllByRole('button', {
      name: new Date(`${localDate(0)}T12:00:00`).toLocaleDateString(undefined, {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
    })
    expect(loggedDates.some((date) => date.getAttribute('data-has-entry') === 'true')).toBe(true)
  })

  it('captures mood, symptom groups, activities and daily measurements', async () => {
    render(<SymptomTrackerPage />)
    await screen.findByLabelText('Selected date strip')

    fireEvent.click(screen.getByRole('button', { name: 'Anxious' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cramps' }))
    fireEvent.click(screen.getByRole('button', { name: 'Headache' }))
    fireEvent.click(screen.getByRole('button', { name: 'Discharge: clear' }))
    fireEvent.click(screen.getByRole('button', { name: 'Vomiting' }))
    fireEvent.click(screen.getByRole('button', { name: 'Travel' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yoga' }))
    fireEvent.change(screen.getByLabelText('Other genital or discharge details'), {
      target: { value: 'Mild irritation' },
    })
    fireEvent.change(screen.getByLabelText('Body temperature'), { target: { value: '36.7' } })
    fireEvent.change(screen.getByLabelText('Sleep hours'), { target: { value: '7.5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save symptoms' }))

    await waitFor(() => expect(services.saveDailySymptom).toHaveBeenCalledWith(expect.objectContaining({
      recordedAt: localDate(0),
      mood: 'Anxious',
      symptoms: ['Cramps', 'Headache'],
      genitalHealth: ['Discharge: clear', 'Other: Mild irritation'],
      digestiveSymptoms: ['Vomiting'],
      otherActivities: ['Travel'],
      activities: ['Yoga'],
      bodyTemperature: '36.7',
      sleep: '7.5',
    })))
  })
})
