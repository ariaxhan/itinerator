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
    // Any 4B load failure retries on 2B. Running out of GPU memory loses the
    // device, and WebLLM then rejects with "Object has already been disposed",
    // which no memory-error pattern matches. If 2B fails too, its error surfaces.
    if (first === FALLBACK_MODEL_ID) throw err
    console.warn(`[itinerator] ${first} failed (${err.message}); falling back to ${FALLBACK_MODEL_ID}`)
    engine = await load(FALLBACK_MODEL_ID, onProgress)
  }
  return engine
}

const SYSTEM_PROMPT = `You are a local who knows the city inside out and writes travel itineraries for friends. You write in markdown.

Rules:
- Name real places: specific restaurants, cafes, markets, parks, museums, streets and neighborhoods that exist in that city. Never write generic labels like "a local restaurant", "a museum" or "explore the area".
- Never output placeholders, brackets or template text such as [Your hotel], [Restaurant name], TBD or N/A, and never write "your hotel", "your accommodation" or "your starting point". If a detail was not given, decide it yourself with a real place.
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

Write every day of the trip first. Only after the last day, end the whole itinerary with one single "## Locations" section (never one per day): up to 10 of the places you named across all days, each on its own line as "* Place Name: latitude, longitude" with plain decimal numbers (no degree signs, no N/E letters). Use only letters, spaces and apostrophes in those place names. For example:

## Locations
* Pastelaria Alcoa: 38.7107, -9.1420
* Museu do Fado: 38.7114, -9.1275`

// Quiz.js fills unanswered questions with filler like "a random city" or
// "pick a random place in the city"; treat those as not given.
const FILLER = /^(n\/?a|none|unknown|any|a random|pick (a|another) random|a variety|varied|no specific)\b/i

function given(value) {
  if (value == null) return null
  const v = String(value).trim()
  if (!v || FILLER.test(v)) return null
  return v
}

const WORD_NUMBERS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }

// "3 days", "three days", "a week", "weekend" -> days (1-10); null if unclear.
export function dayCount(timeframe) {
  const t = String(timeframe || '').toLowerCase()
  if (/weekend/.test(t)) return 2
  const m = t.match(/(\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten)\s*(day|night|week)/)
  if (!m) return null
  const n = (Number(m[1]) || WORD_NUMBERS[m[1]]) * (m[2] === 'week' ? 7 : 1)
  return n >= 1 ? Math.min(n, 10) : null
}

export function buildPrompt(answers = {}) {
  const city = given(answers.city)
  const days = given(answers.timeframe)
  const n = days ? dayCount(days) : 3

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
    n
      ? `This trip is ${n} day${n > 1 ? 's' : ''}. Write exactly ${n} day section${n > 1 ? 's' : ''}, "## Day 1: <theme>"${n > 1 ? ` through "## Day ${n}: <theme>". Do not stop before Day ${n}` : ''}.`
      : 'Write one "## Day N: <theme>" section for each day of the trip.',
    'Give rough costs in local currency where they matter.',
  ]
  if (answers.packingList === 'Yes') {
    lines.push('Before the Locations section, add a short "## Packing list" for this city, season and plan.')
  }
  lines.push('After the last day, finish with one "## Locations" section for the whole trip.')
  return lines.join('\n')
}

// About 500 tokens per day plus the Locations block; a flat 1800 cut long trips short.
export function maxTokensFor(answers = {}) {
  const n = dayCount(given(answers.timeframe)) || 3
  return Math.min(5600, Math.max(1800, 500 * n + 600))
}

const SAMPLING = {
  temperature: 0.8,
  top_p: 0.9,
  // frequency_penalty 0.4 / presence_penalty 0.3 made long Qwen3.5 outputs
  // collapse into word salad on live runs; a mild multiplicative penalty
  // curbs repetition without punishing every reused list marker and newline.
  repetition_penalty: 1.05,
  extra_body: { enable_thinking: false },
}

async function complete(messages, max_tokens) {
  const response = await engine.chat.completions.create({ messages, max_tokens, ...SAMPLING })
  // Belt and braces: strip any thinking block that slips through.
  return response.choices[0].message.content.replace(/<think>[\s\S]*?<\/think>\s*/g, '').trim()
}

const LOCATIONS_HEADING = /^#+\s*Locations\s*$/im

function daysWritten(text) {
  return new Set((text.match(/^#+\s*Day\s*\d+/gim) || []).map((h) => h.match(/\d+/)[0])).size
}

// The small model sometimes writes a Locations list after every day. Pull every
// "* Name: lat, lng" line out of those sections into one list at the end.
export function mergeLocations(text) {
  const parts = text.split(/^(#+\s*Locations\s*)$/im)
  if (parts.length <= 3) return text
  const body = []
  const seen = new Set()
  const pins = []
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 1) continue
    if (i === 0) { body.push(parts[0]); continue }
    const lines = parts[i].split('\n')
    let j = 0
    for (; j < lines.length; j++) {
      const line = lines[j].trim()
      if (/^\*\s*[^:]+:\s*-?\d/.test(line)) {
        const key = line.split(':')[0].toLowerCase()
        if (!seen.has(key) && pins.length < 10) { seen.add(key); pins.push(line) }
      } else if (line) break
    }
    body.push(lines.slice(j).join('\n'))
  }
  return `${body.map((b) => b.trim()).filter(Boolean).join('\n\n')}\n\n## Locations\n${pins.join('\n')}`
}

export async function generateItinerary(quizAnswers) {
  if (!engine) throw new Error('Engine not initialized')

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: buildPrompt(quizAnswers) },
  ]
  const maxTokens = maxTokensFor(quizAnswers)
  let text = await complete(messages, maxTokens)

  // Qwen3.5 sometimes ends the turn after Day 1 or skips Locations even when
  // told the day count. One continuation pass picks up where it stopped.
  const days = given(quizAnswers.timeframe) ? dayCount(given(quizAnswers.timeframe)) : 3
  const have = daysWritten(text)
  if ((days && have < days) || !LOCATIONS_HEADING.test(text)) {
    const draft = text.replace(/^#+\s*Locations\s*$[\s\S]*/im, '').trim()
    const ask = days && have < days
      ? `Continue the same itinerary: write Day ${have + 1}${days > have + 1 ? ` through Day ${days}` : ''}, then one "## Locations" section for the whole trip. Do not repeat earlier days.`
      : 'Now write only the "## Locations" section for the whole trip.'
    const more = await complete([...messages, { role: 'assistant', content: draft }, { role: 'user', content: ask }], maxTokens)
    text = `${draft}\n\n${more}`
  }
  // No lodging is asked for, so "your hotel" is a stand-in the model keeps
  // writing despite the rule; word it as a plain reference instead.
  return mergeLocations(text).replace(/\byour (hotel|accommodation|lodging)\b/gi, "where you're staying")
}
