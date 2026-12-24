import { boardKey, filterDepartures, LINES, preferRejseplanen, rawDepartures, resolveStop, type Departure, type TransitData } from '@/lib/data/transit';
import { parseStopTimes, stopTimesQuery, TRANSITOUS_ENDPOINT, TRANSITOUS_STOPS, TRANSITOUS_USER_AGENT } from '@/lib/data/transitous';
import { demoTransitData } from '@/lib/data/transit-demo';
import { applyTranslations, deeplEndpoint, parseTranslations, translatableTexts, translationRequest } from '@/lib/data/translation';

const API = 'https://www.rejseplanen.dk/api/';
// Both providers are tried inside the twelve seconds the browser waits, so a
// primary that hangs still leaves room for the fallback to answer. A shared
// deadline would not: one slow board would spend the whole budget.
const PRIMARY_TIMEOUT_MS = 6000;
const FALLBACK_TIMEOUT_MS = 5000;
const TRANSLATE_TIMEOUT_MS = 3000;
const stopCache = new Map<string, { id: string; expires: number }>();
// Service messages repeat on every departure of a disrupted line and last for
// hours, so the same sentence is translated once a day rather than once every
// two minutes. Bounded, because the keys are provider text.
const translationCache = new Map<string, { text: string; expires: number }>();
const TRANSLATION_TTL_MS = 86400000;
const TRANSLATION_CACHE_MAX = 200;
let recent: { data: TransitData; expires: number } | null = null;
let inFlight: Promise<TransitData> | null = null;
let nextPrimary = 0;

type Boards = Record<string, Departure[]>;

async function request(accessId: string, endpoint: string, params: Record<string, string>) {
  const url = new URL(endpoint, API);
  url.search = new URLSearchParams({ accessId, format: 'json', lang: 'da', ...params }).toString();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PRIMARY_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Transit provider unavailable');
    const data = await response.json() as Record<string, unknown>;
    if (data.errorCode || data.errorText) throw new Error('Transit provider returned an error');
    return data;
  } finally { clearTimeout(timeout); }
}
async function location(accessId: string, name: string) {
  const cached = stopCache.get(name);
  if (cached && cached.expires > Date.now()) return cached.id;
  const data = await request(accessId, 'location.name', { input: name, type: 'S', maxNo: '20', withMastNames: '0' });
  const id = resolveStop(data, name);
  stopCache.set(name, { id, expires: Date.now() + 86400000 });
  return id;
}
async function load(accessId: string): Promise<TransitData> {
  const stopNames = [...new Set(LINES.map(line => line.stopName))];
  const boards: Boards = {};
  await Promise.all(stopNames.map(async name => {
    const id = await location(accessId, name);
    const lines = LINES.filter(line => line.stopName === name);
    const payload = await request(accessId, 'departureBoard', { id, lines: lines.map(line => line.id).join(','), duration: '1439', maxJourneys: '-1', type: 'DEP_STATION', rtMode: 'SERVER_DEFAULT' });
    const raw = rawDepartures(payload);
    for (const line of lines) for (const direction of line.directions) {
      boards[boardKey(line.id, direction.key)] = filterDepartures(raw, line.id, Date.now(), direction.key);
    }
  }));
  return { status: 'ready', generatedAt: Date.now(), boards, source: 'rejseplanen' };
}

// The keyless fallback. One MOTIS `stoptimes` call per stop, each with its own
// controller and deadline, and an identifying User-Agent because Transitous
// asks for one. See lib/data/transitous.ts for why this provider and not another.
async function loadTransitous(): Promise<TransitData> {
  const stopNames = [...new Set(LINES.map(line => line.stopName))];
  const boards: Boards = {};
  await Promise.all(stopNames.map(async name => {
    const id = TRANSITOUS_STOPS[name];
    if (!id) throw new Error('Transit fallback has no stop id for this stop');
    const url = new URL(TRANSITOUS_ENDPOINT);
    url.search = new URLSearchParams(stopTimesQuery(id)).toString();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FALLBACK_TIMEOUT_MS);
    let payload: unknown;
    try {
      const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json', 'User-Agent': TRANSITOUS_USER_AGENT } });
      if (!response.ok) throw new Error('Transit fallback unavailable');
      payload = await response.json();
    } finally { clearTimeout(timeout); }
    const now = Date.now();
    for (const line of LINES.filter(item => item.stopName === name)) for (const direction of line.directions) {
      boards[boardKey(line.id, direction.key)] = parseStopTimes(payload, name, line.id, direction.key, now);
    }
  }));
  return { status: 'ready', generatedAt: Date.now(), boards, source: 'transitous' };
}

// Service messages arrive in Danish from both providers. DeepL turns them into
// English, and everything here fails open: an alert keeps its original wording
// if the translator is down, throttled, out of quota or simply not configured.
// Losing the English is a worse board; losing the departures would be a broken
// one. Only public alert text is ever sent.
async function translate(data: TransitData): Promise<TransitData> {
  const key = process.env.DEEPL_API_KEY;
  if (!key) return data;
  const now = Date.now();
  const wanted = translatableTexts(data);
  if (!wanted.length) return data;

  const known = new Map<string, string>();
  const missing: string[] = [];
  for (const text of wanted) {
    const cached = translationCache.get(text);
    if (cached && cached.expires > now) known.set(text, cached.text);
    else missing.push(text);
  }
  if (missing.length) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TRANSLATE_TIMEOUT_MS);
    try {
      const response = await fetch(deeplEndpoint(key), {
        method: 'POST',
        signal: controller.signal,
        headers: { Authorization: 'DeepL-Auth-Key ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify(translationRequest(missing)),
      });
      if (!response.ok) throw new Error('translator answered ' + response.status);
      const translated = parseTranslations(await response.json(), missing.length);
      if (!translated) throw new Error('translator answered something else');
      missing.forEach((text, index) => {
        known.set(text, translated[index]);
        translationCache.set(text, { text: translated[index], expires: now + TRANSLATION_TTL_MS });
      });
      // Oldest first, since Map preserves insertion order.
      for (const stale of [...translationCache.keys()].slice(0, Math.max(0, translationCache.size - TRANSLATION_CACHE_MAX))) {
        translationCache.delete(stale);
      }
    } catch (error) {
      // Never echo the message: a translator error can quote the request URL.
      console.warn('[transit] alerts left untranslated:', (error as Error).message);
    } finally { clearTimeout(timeout); }
  }
  return applyTranslations(data, known);
}

// Rejseplanen first during the daytime window, Transitous otherwise or when
// Rejseplanen fails. Provider errors are logged for `npm run probe:transit` to
// corroborate but never returned: a message can carry the credentialed URL.
async function loadChain(key: string | undefined): Promise<TransitData> {
  if (key) {
    try { return await load(key); }
    catch (error) { console.warn('[transit] Rejseplanen failed, falling back to Transitous:', (error as Error).message); }
  }
  return loadTransitous();
}

export async function GET(request: Request) {
  const key = process.env.REJSEPLANEN_ACCESS_ID;
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  // Debug: `?transit=<state>` on the page reaches the route as `?demo=<state>`
  // (and as `?demo=1` from an older client). No provider is asked and nothing
  // is cached, so a capture of the marking can never leave a synthetic board
  // behind. See lib/data/transit-demo.ts and lib/shared/debug-flags.ts.
  const demo = new URL(request.url).searchParams.get('demo');
  if (demo) {
    // `down` takes the browser's real failure path rather than inventing a
    // second one: the panel already turns any unusable answer into "no data".
    if (demo === 'down') return Response.json({ status: 'unavailable', generatedAt: Date.now(), boards: {} }, { status: 503, headers });
    // Dating the board back also moves its departures, which is what a board
    // this old really looks like. Four minutes is past the stamp's amber
    // threshold, seven past the red one at which the boards blank.
    const age = demo === 'expired' ? 420_000 : demo === 'stale' ? 240_000 : 0;
    // Translated like a real answer, so a capture shows the English the wall
    // would really print rather than the Danish the demo is written in.
    return Response.json(await translate(demoTransitData(Date.now() - age)), { headers });
  }
  // Limit primary attempts even if both providers fail and nothing is cached.
  // Cache only public transit results, never the API key or request URL.
  if (recent && recent.expires > Date.now()) return Response.json(recent.data, { headers });
  try {
    if (!inFlight) {
      const now = Date.now();
      const primary = key && now >= nextPrimary && preferRejseplanen(now) ? key : undefined;
      if (primary) nextPrimary = now + 120_000;
      inFlight = loadChain(primary).then(translate);
    }
    const data = await inFlight;
    recent = { data, expires: Date.now() + 120_000 };
    return Response.json(data, { headers });
  } catch (error) {
    console.warn('[transit] every provider failed:', (error as Error).message);
    // Never echo provider error messages: they may contain credential URLs.
    return Response.json({ status: 'unavailable', generatedAt: Date.now(), boards: {} }, { status: 503, headers });
  } finally { inFlight = null; }
}
