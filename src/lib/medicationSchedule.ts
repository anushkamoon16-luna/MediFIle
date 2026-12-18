type ScheduledMedication = {
  active: boolean
  daysOfWeek?: string[] | null
  times: string[] | string
}

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function medicationIsDue(item: ScheduledMedication, weekday: string, time: string) {
  const days = item.daysOfWeek?.length ? item.daysOfWeek : weekdays
  const times = Array.isArray(item.times) ? item.times : [item.times]
  return item.active && days.includes(weekday) && times.includes(time)
}