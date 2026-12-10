// Local persistence for quiz answers and generated itineraries.
// The Firebase project behind the original Firestore storage is gone
// (API key invalid, Firestore 403), so the core flow stays in the browser.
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
  localStorage.setItem(KEY(id), JSON.stringify({ ...data, itinerary }))
}
