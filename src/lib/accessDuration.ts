export function hoursThroughLocalDate(date: string) {
  const endOfDay = new Date(`${date}T23:59:59`)
  const hours = Math.ceil((endOfDay.getTime() - Date.now()) / (60 * 60 * 1000))
  if (!Number.isFinite(hours) || hours < 1 || hours > 720) {
    throw new Error('Choose an access end date within the next 30 days.')
  }
  return hours
}