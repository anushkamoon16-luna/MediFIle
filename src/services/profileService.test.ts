// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getPatientProfile, uploadPatientAvatar } from '@/services/profileService'

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  from: vi.fn(),
  storageFrom: vi.fn(),
  rpc: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getUser: mocks.getUser },
    from: mocks.from,
    storage: { from: mocks.storageFrom },
    rpc: mocks.rpc,
  },
}))

function makeProfileQuery() {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    single: vi.fn(),
    maybeSingle: vi.fn(),
    update: vi.fn(),
  }
  query.select.mockReturnValue(query)
  query.eq.mockReturnValue(query)
  query.update.mockReturnValue(query)
  return query
}

describe('patient profile photos', () => {
  let profileQuery: ReturnType<typeof makeProfileQuery>
  let healthQuery: ReturnType<typeof makeProfileQuery>
  let avatarStorage: {
    upload: ReturnType<typeof vi.fn>
    createSignedUrl: ReturnType<typeof vi.fn>
    remove: ReturnType<typeof vi.fn>
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getUser.mockResolvedValue({
      data: { user: { id: 'patient-id', email: 'patient@example.test' } },
      error: null,
    })
    profileQuery = makeProfileQuery()
    healthQuery = makeProfileQuery()
    profileQuery.single.mockResolvedValue({
      data: {
        id: 'patient-id',
        full_name: 'Patient Name',
        dob: null,
        phone: null,
        email: 'patient@example.test',
        avatar_path: 'patient-id/current.png',
      },
      error: null,
    })
    healthQuery.maybeSingle.mockResolvedValue({
      data: { blood_group: null, height_cm: null, weight_kg: null },
      error: null,
    })
    mocks.from.mockImplementation((table: string) => table === 'profiles' ? profileQuery : healthQuery)
    avatarStorage = {
      upload: vi.fn().mockResolvedValue({ error: null }),
      createSignedUrl: vi.fn().mockResolvedValue({
        data: { signedUrl: 'https://storage.example.test/signed-photo' },
        error: null,
      }),
      remove: vi.fn().mockResolvedValue({ error: null }),
    }
    mocks.storageFrom.mockReturnValue(avatarStorage)
  })

  it('loads the patient-owned avatar as a signed private URL', async () => {
    await expect(getPatientProfile()).resolves.toMatchObject({
      id: 'patient-id',
      authEmail: 'patient@example.test',
      avatarUrl: 'https://storage.example.test/signed-photo',
    })
    expect(mocks.storageFrom).toHaveBeenCalledWith('avatars')
    expect(avatarStorage.createSignedUrl).toHaveBeenCalledWith('patient-id/current.png', 3600)
  })

  it('uploads an allowed photo and stores its owner-scoped path on the profile', async () => {
    const file = new File(['image'], 'photo.png', { type: 'image/png' })

    await expect(uploadPatientAvatar(file)).resolves.toMatchObject({
      path: expect.stringMatching(/^patient-id\/[0-9a-f-]+\.png$/),
      url: 'https://storage.example.test/signed-photo',
    })

    expect(avatarStorage.upload).toHaveBeenCalledWith(
      expect.stringMatching(/^patient-id\/[0-9a-f-]+\.png$/),
      file,
      { contentType: 'image/png', upsert: false },
    )
    expect(profileQuery.update).toHaveBeenCalledWith({
      avatar_path: expect.stringMatching(/^patient-id\/[0-9a-f-]+\.png$/),
    })
  })

  it('rejects unsupported photos before uploading them', async () => {
    const file = new File(['text'], 'profile.txt', { type: 'text/plain' })

    await expect(uploadPatientAvatar(file)).rejects.toThrow('Choose a JPEG, PNG, or WebP profile photo.')
    expect(avatarStorage.upload).not.toHaveBeenCalled()
  })

  it('removes a newly uploaded photo if updating the profile path fails', async () => {
    profileQuery.eq.mockResolvedValue({ error: new Error('profile update failed') })
    const file = new File(['image'], 'photo.png', { type: 'image/png' })

    await expect(uploadPatientAvatar(file)).rejects.toThrow('profile update failed')
    expect(avatarStorage.remove).toHaveBeenCalledWith([
      expect.stringMatching(/^patient-id\/[0-9a-f-]+\.png$/),
    ])
  })
})
