# Transit connection

The dashboard asks two providers for departures, in order. Rejseplanen's own
API 2.0 is the primary source; Transitous is the keyless fallback, and it is
what answers today, because no access ID has been granted yet.

Only the server route `app/api/departures/route.ts` talks to either provider.
The browser receives filtered, normalized public departure information, never a
credential. There are no simulated departure times in the production dashboard.

The street display shows expected departure times in Copenhagen as HH:MM.
It sorts by the full instant so a bus just after midnight follows the last
one before midnight. The first departure stays visible above the next pair.

## Why these two, and not an official keyless one

There is no official Danish source that answers a departure-board request over
plain HTTP without credentials. This was checked against Rejseplanen Labs'
own inventory of published data and Vejdirektoratet's Dataudveksleren:

| Official source | Realtime | Delivered as | Access |
| --- | --- | --- | --- |
| Rejseplanen API 2.0 | yes | REST, JSON or XML | access ID, free for non-commercial use up to 50,000 calls a month, granted on request |
| GTFS Schedule/Static | no | ZIP, updated about every 14 days | free after a Labs request |
| Stop data | no | CSV | free after a Labs request |
| NeTEx | no | XML | NemLog-in on Dataudveksleren |
| SIRI-ET | **yes** | **AMQP event subscription**, XML, CC BY | registration on Dataudveksleren |

SIRI-ET is the interesting one: it is genuinely open data, published per
operator ("Realtime data for Movia", "Realtime data for DSB S-trains") by
Rejsekort & Rejseplan A/S through the National Access Point, and it carries
exactly the disruptions, time deviations and cancellations this panel wants.
It is unusable here anyway. The NAP records it as `distributionServiceType:
Events`, `adapterType: GenericAmqpEvent`: a consumer must hold a persistent
AMQP subscription to an operator-wide stream of journey updates and match each
one against a full Danish GTFS timetable it keeps in memory. A Render free
instance sleeps when idle and has 512 MB. It can hold neither.

Movia and DSB publish no separate public departure API of their own; both route
through Rejseplanen. The old keyless `xmlopen.rejseplanen.dk` returns a
deprecation notice: API 1.0 is closed.

**Transitous** is a community-run MOTIS instance, and what it serves for
Denmark is the official data: Rejseplanen's GTFS, plus that same Rejsekart &
Rejseplan A/S SIRI feed, converted from the event queue. So the departures,
delays and cancellations below originate first-party even though the endpoint
does not. Realtime coverage is thinner than Rejseplanen's — roughly half of
events carry a live time against nearly all of them. The route tags every
answer with the `source` that produced it, and `npm run probe:transit` says
which one is answering.

Transitous asks for open-source, non-commercial use, an identifying
`User-Agent`, and contact before heavy use. All three live in
`lib/data/transitous.ts`, the only file that talks to them. Three stop requests
every two minutes is about 170 MB a day; if the display ever asks for more,
write to them first.

Request an access ID at <https://labs.rejseplanen.dk>. The daytime window
keeps normal use below the monthly allowance as described in “Requests and
caching” below. Set `REJSEPLANEN_ACCESS_ID` in the ignored `.env.local` and the
route prefers it automatically during that window. Never use a
`NEXT_PUBLIC_` variable for this key.

## Stops and directions

Stops are configured in `lib/data/transit.ts` and resolved differently per provider.

Rejseplanen resolves them by exact name through `location.name`, using returned
main mast identifiers for opposing platforms; ambiguous matches fail closed.

**Kildegårds Plads is two stops, not one.** 184 and 150S call at the Lyngbyvej
mast; 164 does not stop there at all. Its Vangede direction leaves from
Kildegårds Plads (Ellegårdsvej), on the other side of the square, and its
opposite direction from the Kildegårdsvej side — by which point it has already
called at Vangede, so only one of the two is a board worth drawing. That is why
164's heading names its mast where the other buses name the square: a board
that sends somebody to the wrong kerb is worse than no board. Each mast is one
stop request, which is what the arithmetic below counts.

Transitous uses hardcoded stop ids in `lib/data/transitous.ts`, in the namespace it
gives the Danish feed — a geocode call before every board would double the
requests for an answer that does not change. The response must name the stop
that was asked for or the whole board is refused, so a renumbered stop shows
dashes rather than another platform's times.

**The two providers do not use the same destination strings**, which is why
`TRANSITOUS_HEADSIGNS` exists separately from `termini` rather than reusing it:

| Board | Rejseplanen `DestinationStop` | GTFS `trip_headsign` |
| --- | --- | --- |
| 184 north (labelled Lyngby) | Holte St., Lyngby St. | Vedbæk St. |
| 184 south | Nørreport St. | Nørreport St. |
| 150S north (labelled Kokkedal) | Kokkedal St. | Kokkedal St., Gl. Holte Øverødvej, Søhuset Forskerparken, Rævehøjvej DTU |
| 150S south | Nørreport St. | Nørreport St. |
| 164 west (labelled Vangede) | Ballerup St. | Ballerup St. |
| A north (Lyngby St.) | Hillerød St. | Hillerød St. |

164 is signed for the far end of its line rather than for anywhere near the
stop: Vangede is a dozen stops before Ballerup, and the board is labelled for
the one a passenger here is going to. 150S runs to four different termini up
the same corridor and the fallback lists all of them, because they are all
northbound departures a passenger can board.
An unknown headsign is dropped rather than filed under a guessed direction, so
a new short-turn goes missing rather than wrong. `npm run probe:transit --
--headsigns` lists what each stop is actually signing today and marks the ones
the configuration does not know.

The Rejseplanen strings above have never been checked against a live response,
because no key has been granted. After obtaining one, verify each row before
calling that path tested.

## Delays and incidents

Both providers feed the same `Departure` shape, and `departureIncidents` in
`lib/data/transit.ts` turns one into the incidents it carries, most severe first:

| Mark | Condition | Severity |
| --- | --- | --- |
| `Cancelled` | `cancelled`, or the whole trip is | severe |
| service message | provider alert text | its own grade, raised for `NO_SERVICE` and `SIGNIFICANT_DELAYS` |
| `+N min` | expected later than scheduled | warning, severe from 10 minutes |
| `Track N (was M)` | realtime platform differs from the planned one | warning |
| `-N min` | expected earlier than scheduled | info |

Home TV has room for the one number that matters on each board, so the ticker
shows the next departure per board and Ramona says the rest:

- **A cancelled departure is never the next one.** `nextCompactDeparture` skips
  it, so the ticker counts down to the bus that is actually coming, and LEAVE
  NOW never sends anybody to the stop for a bus that is not.
- **Countdowns are the expected time, delays included**, so a late bus simply
  shows its later minute; the ticker does not spell out the delay itself.
- **Disruptions are announced.** The worst cancellation or service message
  across every board (`boardIncidents`, deduplicated, capped at two, dropped as
  soon as the affected departure has gone) is the last thing Ramona says in the
  studio: "Heads up: Diverted via Ring 3."

Alert text is external input: it is collapsed, trimmed and capped at 90
characters in `lib/data/transit.ts` before it can reach React state, and at most two
alerts ride with a departure. The Danish realtime feed currently carries no
alerts at all, so that path is exercised by tests and `?transit=demo` rather
than by the wall.

## Translating service messages

Both providers write their disruptions in Danish. DeepL turns them into English
before they reach the browser: `lib/data/translation.ts` holds the pure part
(choosing what to send, building the request, reading the answer, putting the
results back) and `app/api/departures/route.ts` makes the call, because `lib/`
may not reach the network.

`DEEPL_API_KEY` is a credential. It goes in the ignored `.env.local` and in
Render's environment, never in a `NEXT_PUBLIC_` variable and never in the
repository. A key ending `:fx` is free-tier and is sent to `api-free.deepl.com`;
anything else goes to `api.deepl.com`. **With no key set, alerts simply stay in
Danish** — nothing else changes.

Everything about it fails open. A translator that is down, throttled, out of
quota or answering something unexpected costs the display its English and never
its departures, and a partial answer is refused outright rather than
half-applied, because a board half in Danish and half in English reads as a bug.

The free tier allows 500,000 characters a month, and three guards keep the
display far under it: alert text is already capped at 90 characters, only
*distinct* strings are sent (one disruption repeats across every departure of
the line), and a successful translation is cached for a day. At most twelve
strings go in one request, so a provider that attaches a different message to
every departure cannot spend the month in a single refresh. Only public service
messages are ever sent; nothing personal passes through.

## How often a line runs

Each direction heading prints `every N min`, from `serviceHeadway` in
`lib/data/transit.ts`. It is the median gap between the next six scheduled
departures **in that one direction**.

It belongs to the direction, not to the stop or the line: a stop is served by
several lines and a line by two directions, so anything wider answers a
question nobody asked. 184 runs every twenty minutes each way, and counting
both directions at Kildegårds Plads would have called it ten. It reads
`scheduled` rather than `expected`, because "every twenty minutes" is a property
of the timetable and one late bus should not restate it, and takes a median,
because the last gap on a 24-hour board runs to the end of service.

It is deliberately approximate: rounded to the minute below ten and to the
nearest five above, and withheld entirely when there are fewer than three
upcoming departures in every direction or the gap exceeds an hour. It describes
the line, it does not promise it.

## Requests and caching

With `REJSEPLANEN_ACCESS_ID` set, the route prefers API 2.0 from 05:00 until
22:00 Copenhagen time. Transitous covers nights, missing credentials and
provider failures. Both use the same two-minute result cache.

Three boards × 30 refreshes × 17 hours × 31 days gives 47,430 board calls.
Three daily location lookups bring the estimate to 47,523 of 50,000 calls.
The two-minute primary cooldown also applies after errors. This estimate
assumes one process and successful location caching. Restarts, repeated lookup
failures and other clients sharing the key can increase usage.

Both providers are tried inside the twelve seconds the browser waits: six
seconds for Rejseplanen, five for Transitous, each request with its own
`AbortController`. A shared deadline would let one slow board spend the whole
budget and leave nothing for the fallback.

**Live times are requested by name, not inherited.** The fallback's query is
built once, in `stopTimesQuery` in `lib/data/transitous.ts`, and it names
`realtimeMode=REALTIME` even though that is currently MOTIS's own default. The
live time of the *next* departure is the most valuable field on the board, and
a provider default is the wrong place to keep it: `realtimeMode=OFF` returns
the same events with every live flag cleared, which would cost the display
every dot and every delay while still looking like a working board. The route
and `npm run probe:transit` both build the query there, so the probe's claim to
ask "exactly as the route would" stays true.

The events come back sorted by realtime departure and every board is read from
the front, so a later departure can never crowd out the next one. What the
budget is spent on, if it ever has to shrink, is board *depth* — never refresh
rate, which is what keeps the next departure's live time current.

Rejseplanen's `rtMode` is still `SERVER_DEFAULT`, which is the same
inherited-default shape. It is deliberately left alone: no access ID has been
granted, so the value cannot be checked against a live response, and a wrong
HAFAS enum would fail the primary over to the fallback. Set it explicitly when
verifying that path after a key arrives.

Realtime departures override scheduled times. Each provider retains up to twelve
upcoming matches per line and direction. The street view displays the returned
bus departures due within 60 minutes, excluding cancellations. It keeps the
next one visible and cycles through the others. Home TV's ticker shows the first. Board
keys combine the line and direction (for example `184:north`, `184:south`).

**A board older than five minutes is not shown** (`BOARD_EXPIRED_MS` in
`lib/data/transit.ts`): its slot on the ticker becomes a dash, and with no board at
all the ticker reads `BUS TIMES ARE OFF THE AIR`. Five minutes is two missed
refreshes; past that a countdown may be wrong, and a wrong countdown is worse
than none. `?transit=stale`, `expired` and `down` reach each state on purpose
([DEBUGGING.md](DEBUGGING.md)).

`status: needs_key` is still handled by the browser, for a payload from an
older deployment during a rolling restart, but the route no longer returns it:
without a key it serves the fallback instead.

## Checking it

```sh
npm run probe:transit               # which provider answers, and what each board would show
npm run probe:transit -- --headsigns  # every headsign each stop is signing today
```

The probe confirms the hardcoded Transitous stop ids against the geocoder,
prints delays, cancellations, platform changes and alerts as the display would
mark them, and says plainly when `REJSEPLANEN_ACCESS_ID` is unset. It never
prints the key.

Official references:

- <https://labs.rejseplanen.dk/hc/da/articles/24750139021341-Oversigt-over-udstillede-data>
- <https://labs.rejseplanen.dk/hc/da/articles/21553113674909-Adgang-til-API-GTFS-og-stoppestedsdata>
- <https://du-portal-ui.dataudveksler.app.vd.dk/data> — Dataudveksleren, the National Access Point
- <https://www.rejseplanen.dk/api/departureBoard?wadl>
- <https://www.rejseplanen.dk/api/location.name?wadl>
- <https://transitous.org/api/> — the fallback's API and usage policy
