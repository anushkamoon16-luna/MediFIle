export type LocalNotification = {
  id: number | string
  title: string
  detail: string
  time: string
  unread: boolean
}

export function addLocalNotification(storageKey: string, title: string, detail: string) {
  const saved = localStorage.getItem(storageKey)
  const current = saved ? JSON.parse(saved) as LocalNotification[] : []
  if (!Array.isArray(current)) throw new Error('Saved notifications are not in the expected format.')
  const next = [{
    id: Date.now(),
    title,
    detail,
    time: 'Just now',
    unread: true,
  }, ...current]
  localStorage.setItem(storageKey, JSON.stringify(next))
  window.dispatchEvent(new CustomEvent('medifile-notifications-updated', { detail: storageKey }))
}
