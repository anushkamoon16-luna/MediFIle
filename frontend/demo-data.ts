export const medifileDemoData = {
  profile: {
    name: 'Anika Sharma',
    age: 28,
    heightCm: 165,
    weightKg: 58,
    bloodGroup: 'O+',
  },
  symptoms: [
    {
      date: '2026-12-05',
      mood: 'Normal',
      symptoms: ['Headache'],
      genitalHealth: 'No issues',
      waterMl: 1800,
      activity: 'Walking',
    },
  ],
  medications: [
    { name: 'Lisinopril', dosage: '10mg', quantity: '1 tablet', time: '08:00', active: true },
  ],
} as const
