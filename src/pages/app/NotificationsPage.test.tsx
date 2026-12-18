// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NotificationsPage } from '@/pages/app/DashboardFeatures'

const mocks = vi.hoisted(() => ({
  listNotifications: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  markNotificationRead: vi.fn(),
}))

vi.mock('@/services/patientDataService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/patientDataService')>()
  return {
    ...actual,
    listNotifications: mocks.listNotifications,
    markAllNotificationsRead: mocks.markAllNotificationsRead,
    markNotificationRead: mocks.markNotificationRead,
  }
})

describe('NotificationsPage', () => {
  afterEach(() => cleanup())

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.listNotifications.mockResolvedValue([{
      id: 'notification-1',
      type: 'appointment_request',
      title: 'Saved appointment update',
      body: 'This notification came from the account.',
      link: null,
      read_at: null,
      created_at: '2026-12-13T10:00:00.000Z',
    }])
    mocks.markNotificationRead.mockResolvedValue(undefined)
    mocks.markAllNotificationsRead.mockResolvedValue(undefined)
  })

  it('loads persisted notifications and marks an item read through the service', async () => {
    render(<NotificationsPage />)

    const notification = await screen.findByRole('button', { name: /Saved appointment update/ })
    expect(screen.getByText('This notification came from the account.')).toBeTruthy()
    expect(screen.queryByText(/City General Hospital requested your lab records/)).toBeNull()

    fireEvent.click(notification)

    await waitFor(() => {
      expect(mocks.markNotificationRead).toHaveBeenCalledWith('notification-1')
    })
  })
})
