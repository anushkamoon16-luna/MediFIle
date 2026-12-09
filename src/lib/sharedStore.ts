import { useEffect, useState } from 'react'

export function useSharedStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key)
      return saved ? JSON.parse(saved) as T : initial
    } catch {
      return initial
    }
  })

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value))

    const channel = new BroadcastChannel(`medifile:${key}`)
    channel.postMessage(value)
    channel.close()
  }, [key, value])

  useEffect(() => {
    const readValue = () => {
      try {
        const saved = localStorage.getItem(key)
        setValue(saved ? JSON.parse(saved) as T : initial)
      } catch {
        setValue(initial)
      }
    }

    const channel = new BroadcastChannel(`medifile:${key}`)
    channel.onmessage = (event) => setValue(event.data as T)
    window.addEventListener('storage', readValue)

    return () => {
      channel.close()
      window.removeEventListener('storage', readValue)
    }
  }, [key, initial])

  return [value, setValue] as const
}

export function readSharedValue<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key)
    return saved ? JSON.parse(saved) as T : fallback
  } catch {
    return fallback
  }
}
