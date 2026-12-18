import { beforeEach, describe, expect, it, vi } from 'vitest'

const { rpc, from, select, order } = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  select: vi.fn(),
  order: vi.fn(),
}))
vi.mock('@/lib/supabase', () => ({ supabase: { rpc, from } }))

import { listDailySymptoms, saveDailySymptom } from '@/services/patientDataService'

beforeEach(() => {
  rpc.mockReset()
  from.mockReset()
  select.mockReset()
  order.mockReset()
  order.mockResolvedValue({ data: [], error: null })
  select.mockReturnValue({ order })
  from.mockReturnValue({ select })
})

describe('daily symptom persistence', () => {
  it('saves expanded sections and measurements through the owner-bound RPC', async () => {
    rpc.mockResolvedValue({ data: null, error: null })

    await saveDailySymptom({
      recordedAt: '2026-12-18',
      mood: 'Calm',
      symptoms: ['Headache', 'Other: Dizziness'],
      genitalHealth: ['Discharge: clear'],
      digestiveSymptoms: ['Vomiting'],
      otherActivities: ['Travel'],
      bodyTemperature: '36.7',
      weight: '62.5',
      sleep: '7.5',
      water: '1800',
      activities: ['Yoga'],
      notes: 'Feeling better',
    })

    expect(rpc).toHaveBeenCalledWith('save_daily_symptom_v2', {
      p_recorded_at: '2026-12-18',
      p_mood: 'Calm',
      p_symptom: 'Headache, Other: Dizziness',
      p_weight_kg: 62.5,
      p_sleep_hours: 7.5,
      p_water_ml: 1800,
      p_activity: 'Yoga',
      p_genital_health: 'Discharge: clear',
      p_notes: 'Feeling better',
      p_body_temperature_c: 36.7,
      p_digestive_symptoms: ['Vomiting'],
      p_other_activities: ['Travel'],
    })
  })

  it('loads the expanded daily symptom fields and surfaces database errors', async () => {
    const rows = [{ recorded_at: '2026-12-18', mood: 'Happy', digestive_symptoms: ['Bloating'] }]
    order.mockResolvedValueOnce({ data: rows, error: null })

    await expect(listDailySymptoms()).resolves.toEqual(rows)
    expect(from).toHaveBeenCalledWith('symptoms')
    expect(select).toHaveBeenCalledWith(expect.stringContaining('body_temperature_c,digestive_symptoms,other_activities'))

    const error = new Error('database unavailable')
    order.mockResolvedValueOnce({ data: null, error })
    await expect(listDailySymptoms()).rejects.toBe(error)
  })
})