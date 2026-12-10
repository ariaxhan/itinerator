import * as webllm from '@mlc-ai/web-llm'

// Qwen3.5-4B (~2.4 GB, ~3.9 GB VRAM). Qwen3.5-2B (~1.1 GB, ~2.2 GB VRAM)
// runs when the GPU reports low limits or the 4B load runs out of memory.
export const MODEL_ID = 'Qwen3.5-4B-q4f16_1-MLC'
export const FALLBACK_MODEL_ID = 'Qwen3.5-2B-q4f16_1-MLC'

// The 4B model needs single buffers well above 1 GB; weaker adapters cap lower.
const MIN_BUFFER_BYTES_FOR_4B = 1024 * 1024 * 1024

let engine = null
let loadedModelId = null

export function isWebGPUSupported() {
  return !!navigator.gpu
}

export function getLoadedModelId() {
  return loadedModelId
}

async function pickModel() {
  if (new URLSearchParams(window.location.search).get('model') === 'small') {
    return FALLBACK_MODEL_ID
  }
  try {
    const adapter = await navigator.gpu.requestAdapter()
    if (!adapter) return FALLBACK_MODEL_ID
    const { maxBufferSize, maxStorageBufferBindingSize } = adapter.limits
    if (Math.min(maxBufferSize, maxStorageBufferBindingSize) < MIN_BUFFER_BYTES_FOR_4B) {
      return FALLBACK_MODEL_ID
    }
  } catch {
    return FALLBACK_MODEL_ID
  }
  return MODEL_ID
}

function isMemoryError(err) {
  const msg = String((err && err.message) || err).toLowerCase()
  return /memory|out of memory|oom|allocat|buffer size|device (was )?lost|exceed/.test(msg)
}

async function load(modelId, onProgress) {
  const e = await webllm.CreateMLCEngine(modelId, { initProgressCallback: onProgress })
  loadedModelId = modelId
  console.info(`[itinerator] model loaded: ${modelId}`)
  return e
}

export async function initEngine(onProgress) {
  if (engine) return engine
  const first = await pickModel()
  try {
    engine = await load(first, onProgress)
  } catch (err) {
    if (first === FALLBACK_MODEL_ID || !isMemoryError(err)) throw err
    console.warn(`[itinerator] ${first} failed (${err.message}); falling back to ${FALLBACK_MODEL_ID}`)
    engine = await load(FALLBACK_MODEL_ID, onProgress)
  }
  return engine
}

const SYSTEM_PROMPT = `You are a local who knows the city inside out and writes travel itineraries for friends. You write in markdown.

Rules:
- Name real places: specific restaurants, cafes, markets, parks, museums, streets and neighborhoods that exist in that city. Never write generic labels like "a local restaurant", "a museum" or "explore the area".
- Never output placeholders, brackets or template text such as [Your hotel], [Restaurant name], TBD or N/A. If a detail was not given, decide it yourself with a real place.
- Every stop gets a time, a one-line reason it fits this traveler, and how to get there from the previous stop (walk 10 min, metro line, cab, etc).
- Each day has its own character and shape. Do not repeat the same opening, the same sequence, the same sentence patterns or the same place across days. Mix early starts and slow mornings, one big sight with many small stops, a neighborhood deep dive with a day trip.
- Stay inside the city (or one clearly labeled day trip). Never borrow places from other cities.
- Give prices in the local currency of the city you are planning (yen in Kyoto, pesos in Mexico City), never in the example's euros.
- Match the budget, companions, transport and weather you are given. Do not mention preferences that were not given.
- Be concrete and brief. No intro paragraph, no closing pep talk.

Example of one day at the right level of detail (Lisbon, food and history, moderate budget):

## Day 2: Alfama before the crowds
- **8:30** Coffee and a pastel de nata at Pastelaria Alcoa on Rua Garrett, standing at the counter like locals do.
- **9:15** Tram 28 from Praca Luis de Camoes up to Largo das Portas do Sol (25 min). Take the viewpoint before tour groups arrive.
- **10:00** Walk down through Alfama's stairways to the Museu do Fado (15 min on foot). Budget about EUR 5.
- **12:30** Grilled sardines and vinho verde at Taberna Sal Grosso, a ten-seat room near Santa Apolonia. Book ahead.
- **15:00** Ferry from Cais do Sodre to Cacilhas (10 min, EUR 1.40) for the skyline view back across the Tagus.
- **20:00** Dinner at Ponto Final on the Cacilhas waterfront, then the ferry back.

## Locations
* Pastelaria Alcoa: 38.7107, -9.1420
* Museu do Fado: 38.7114, -9.1275
* Ponto Final: 38.6862, -9.1497

End with a "## Locations" section in exactly that format: up to 10 of the places you named, each on its own line as "* Place Name: latitude, longitude" with plain decimal numbers (no degree signs, no N/E letters). Use only letters, spaces and apostrophes in those place names.`

// Quiz.js fills unanswered questions with filler like "a random city" or
// "pick a random place in the city"; treat those as not given.
const FILLER = /^(n\/?a|none|unknown|any|a random|pick (a|another) random|a variety|varied|no specific)\b/i

function given(value) {
  if (value == null) return null
  const v = String(value).trim()
  if (!v || FILLER.test(v)) return null
  return v
}

export function buildPrompt(answers = {}) {
  const city = given(answers.city)
  const days = given(answers.timeframe)

  const fields = [
    ['Trip length', days],
    ['Wants to do', given(answers.activities)],
    ['Interests', given(answers.interests)],
    ['Budget', given(answers.budget)],
    ['Traveling with', given(answers.companions)],
    ['Getting around by', given(answers.transportation)],
    ['Expected weather', given(answers.weather)],
    ['Needs', given(answers.requirements)],
    ['Been there before', given(answers.visitedBefore)],
    ['Starts each day from', given(answers.startingAddress)],
    ['Ends the trip at', given(answers.destinationAddress)],
  ].filter(([, v]) => v)

  const lines = [
    city
      ? `Plan a trip to ${city}.`
      : 'Pick one specific city that suits this traveler, say which at the top, and plan a trip there.',
    '',
    ...fields.map(([k, v]) => `${k}: ${v}`),
    '',
    days
      ? `Write one "## Day N: <theme>" section for each day of the trip.`
      : 'Plan three days, each as a "## Day N: <theme>" section.',
    'Give rough costs in local currency where they matter.',
  ]
  if (answers.packingList === 'Yes') {
    lines.push('Before the Locations section, add a short "## Packing list" for this city, season and plan.')
  }
  lines.push('Finish with the "## Locations" section.')
  return lines.join('\n')
}

export async function generateItinerary(quizAnswers) {
  if (!engine) throw new Error('Engine not initialized')

  const response = await engine.chat.completions.create({
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildPrompt(quizAnswers) },
    ],
    temperature: 0.8,
    top_p: 0.9,
    // frequency_penalty 0.4 / presence_penalty 0.3 made long Qwen3.5 outputs
    // collapse into word salad on live runs; a mild multiplicative penalty
    // curbs repetition without punishing every reused list marker and newline.
    repetition_penalty: 1.05,
    max_tokens: 1800,
    extra_body: { enable_thinking: false },
  })

  // Belt and braces: strip any thinking block that slips through.
  return response.choices[0].message.content.replace(/<think>[\s\S]*?<\/think>\s*/g, '').trim()
}
