async function request(path, options = {}) {
  const response = await fetch(`/account/${path}`, { credentials: 'same-origin', redirect: 'manual', ...options })
  if (response.type === 'opaqueredirect' || response.status === 401 || response.status === 302) {
    const error = new Error('Sign in to sync your itineraries.'); error.signIn = true; throw error
  }
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Account service is not deployed yet. Your browser trips are still available.')
  const body = await response.json()
  if (!response.ok) throw new Error(body.error || 'Account service is unavailable.')
  return body
}
export async function getSession() {
  try { return (await request('session')).user } catch (error) { if (error.signIn) return null; throw error }
}
export async function listAccountTrips() {
  const trips = []; let after = ''; const cursors = new Set()
  do {
    const page = await request(`itineraries${after ? `?after=${encodeURIComponent(after)}` : ''}`)
    trips.push(...page.itineraries.map(t => ({ ...t, source: 'account' })))
    after = page.next
    if (after && cursors.has(after)) throw new Error('Account pagination failed. Please reload.')
    if (after) cursors.add(after)
  } while (after)
  return trips
}
export async function getAccountTrip(id) { return (await request(`itineraries/${encodeURIComponent(id)}`)).itinerary }
export async function saveAccountTrip(id, trip) {
  return request(`itineraries/${encodeURIComponent(id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(trip) })
}
async function post(path, body) {
  const response = await fetch(`/account/${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : {}
  if (!response.ok) throw new Error(data.error || 'Account service is unavailable.')
  return data
}
export const signUp = (email, password) => post('signup', { email, password }).then(d => d.user)
export const logIn = (email, password) => post('login', { email, password }).then(d => d.user)
export const logOut = () => post('logout', {})
