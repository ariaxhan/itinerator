// Keep existing guest storage keys; never upload guest history implicitly.
const KEY = (id) => `itinerator:quiz:${id}`

export function saveQuiz(answers) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
  localStorage.setItem(KEY(id), JSON.stringify(answers))
  return id
}

export function loadQuiz(id) {
  try {
    return JSON.parse(localStorage.getItem(KEY(id)))
  } catch {
    return null
  }
}

export function saveItinerary(id, itinerary) {
  const data = loadQuiz(id) || {}
  localStorage.setItem(KEY(id), JSON.stringify({ ...data, itinerary, updated_at: new Date().toISOString() }))
}

export function listItineraries() {
  const trips = []
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index)
    if (!key?.startsWith('itinerator:quiz:')) continue
    const id = key.slice('itinerator:quiz:'.length)
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) continue
    const data = loadQuiz(id)
    if (typeof data?.itinerary !== 'string' || !data.itinerary.trim()) continue
    trips.push({ id, name: data.name || data.city || 'Your itinerary', city: data.city || '', timeframe: data.timeframe || '', itinerary: data.itinerary, answers: data, updated_at: data.updated_at || '', source: 'device' })
  }
  return trips.sort((a, b) => b.updated_at.localeCompare(a.updated_at))
}

export function tripForAccount(id, itinerary, accountTrip = null) {
  if (accountTrip) return { ...accountTrip, itinerary }
  const answers = loadQuiz(id) || {}
  return { name: answers.name || answers.city || 'Your itinerary', city: answers.city || '', timeframe: answers.timeframe || '', itinerary, answers }
}

