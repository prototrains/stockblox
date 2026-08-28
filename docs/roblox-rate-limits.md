# Roblox API rate limits

Measured 2026-07-27 by direct probing from a single IP with the pipeline
stopped: ~35k requests, each family driven to saturation and observed across
multiple request spacings, batch sizes, edges, and auth states.

## Mechanisms

Roblox runs three distinct limiter implementations. Class is per endpoint, not
per host.

**A. Aligned fixed window.** Capacity resets on the wall-clock minute boundary.
The whole capacity is burstable in one instant; afterwards every request is
rejected until the boundary. Confirmed on 13 families by phase lock: every
success burst begins at the same second of the minute.

**B. Per-second rate.** No lockout. Requests above the per-second rate are
rejected immediately, successes resume the next second. Rigid: group-games
returned exactly 3 successes in each of 131 consecutive 1s buckets.

**C. Rolling count with drain reset.** `games.roblox.com/v1/games` only. Two
rules apply at once, whichever binds first. Once tripped, the block lifts
30s after the last _granted_ request and full capacity returns at once.
Verified by varying burst length: cycle period always equals burst span + 30s
(span 8.2s -> 38.4s, 19.4s -> 50.0s, 29s -> 59.6s).

## Limits

| Family                  | Path                                                   | Class              | Ceiling        | Window |
| ----------------------- | ------------------------------------------------------ | ------------------ | -------------- | ------ |
| omni-search             | `apis` /search-api/omni-search                         | B                  | 2 auth, 4 anon | 1s     |
| group-games             | `games` /v2/groups/{id}/games                          | B                  | 3              | 1s     |
| games-info              | `games` /v1/games                                      | C                  | 11 at 50 ids   | 30s    |
| place-servers           | `games` /v1/games/{id}/servers/Public                  | A                  | 3              | 60s    |
| group-profile           | `groups` /v1/groups/{id}                               | A                  | 7              | 60s    |
| user-profile            | `users` /v1/users/{id}                                 | A                  | 30             | 60s    |
| explore-sort-content    | `apis` /explore-api/v1/get-sort-content                | A                  | 50             | 60s    |
| thumbnails-banners      | `thumbnails` /v1/games/multiget/thumbnails             | A                  | 60             | 60s    |
| autocomplete            | `apis` /games-autocomplete/v1/get-suggestion           | A                  | 100            | 60s    |
| universe-badges         | `badges` /v1/universes/{id}/badges                     | A                  | 100            | 60s    |
| store-page-scrape       | `www` /games/getgamepassesinnerpartial                 | A                  | 100            | 60s    |
| group-social-links      | `groups` /v1/groups/{id}/social-links                  | A                  | 100            | 60s    |
| explore-sorts           | `apis` /explore-api/v1/get-sorts                       | A                  | 120            | 60s    |
| games-votes             | `games` /v1/games/votes                                | A                  | 200            | 60s    |
| developer-products      | `apis` /developer-products/v2/.../developerproducts    | A                  | 200            | 60s    |
| game-social-links       | `games` /v1/games/{id}/social-links/list               | A                  | 200            | 60s    |
| group-search            | `groups` /v1/groups/search                             | A                  | 295            | 60s    |
| user-promotion-channels | `accountinformation` /v1/users/{id}/promotion-channels | A                  | 1000           | 60s    |
| thumbnails-icons        | `thumbnails` /v1/games/icons                           | A                  | 1200           | 60s    |
| game-passes             | `apis` /game-passes/v1/universes/{id}/game-passes      | none found         | >2748          | 60s    |
| omni-recommendation     | `apis` /discovery-api/omni-recommendation              | A (low confidence) | ~45            | 60s    |

Confidence is high on every row except the last two. `game-passes` never
throttled and only a lower bound exists. `omni-recommendation` was measured in
a single authenticated run with an unclear cluster structure.

## games-info cost rule

Class C runs two rules: **21 requests per 10s** and **~500-525 universeIds per
30s** (cost = id count). The id rule binds at batch sizes >= 25.

| ids/request | Capacity | Effective window | Binding rule   |
| ----------- | -------- | ---------------- | -------------- |
| 1           | 21       | 10s              | request        |
| 5           | 21       | 10s              | request        |
| 10          | 21       | 10s              | request        |
| 25          | 21       | 30s              | id             |
| 50          | 11       | 30s              | id             |
| 100         | HTTP 400 | n/a              | batch rejected |

Ceiling is ~1000 universeIds/min at any batch size >= 10. 50 is the maximum
accepted batch.

## Interaction between endpoints

No sharing of any kind. Buckets are keyed per endpoint per IP.

| Quiet family       | Concurrent load                     | Throughput ratio |
| ------------------ | ----------------------------------- | ---------------- |
| games-info         | games-votes at 369/min, same host   | 1.000            |
| games-info         | game-passes at 1618/min, other host | 1.000            |
| place-servers      | games-votes at 369/min              | 1.000            |
| group-profile      | group-search at 543/min             | 1.000            |
| autocomplete       | game-passes at 1659/min             | 1.03             |
| thumbnails-banners | thumbnails-icons at 1560/min        | 1.29             |

No global per-IP cap exists below 2748 req/min aggregate.

## Response facts

- 429 body is always `{"errors":[{"code":4,"message":"Too many requests have been made."}]}`.
- No `retry-after` header is sent on any 429 by any family.
- `x-ratelimit-limit` / `-remaining` / `-reset` are constant `70000` / `70000` /
  `0` on both 200 and 429. They carry no usable signal.
- Rejected requests do not consume quota and do not extend a block.
- `ROBLOSECURITY` lowers the omni-search ceiling from 4/s to 2/s. Anonymous is
  clean at 4/s over 100s; authenticated throttles at both 3/s (2.1%) and 4/s
  (1.6%) and is clean at 2/s, so 2 is the largest clean integer rate. omni-search is `auth: "optional"` and the client
  sends the cookie, so the authenticated ceiling governs. games-info is
  identical authenticated and anonymous. Every other family is called
  anonymously or is auth-only, and was measured in the mode it is used in.
- Dropping the cookie to buy the higher omni-search ceiling is not viable.
  Anonymous pagination collapses on specific game-name queries while matching
  on generic ones: over 8 pages, `brookhaven` returns 254 results
  authenticated against 91 anonymous, `jailbreak` 266 against 105, while
  `obby` (304/302) and `tycoon` (306/306) are identical at jaccard 0.97.
  Result quality of what does come back is equivalent (median CCU within
  noise); the loss is volume and pagination depth, concentrated exactly on the
  game-name keywords that autocomplete harvesting produces. Ranking also
  differs substantially between modes (top-10 overlap ~5/10), which is
  personalization.
- Edge PoP (`x-roblox-edge`: c074, c078, c079, c111, c112, c173) does not change
  any limit.

## Client policy

Mirror the measured window, never the measured alignment. A rolling window of
length W and capacity C admits at most C requests in _any_ interval of length W,
so it satisfies an aligned fixed window of the same size at every phase. This
removes any dependence on clock skew against Roblox, measured here at ~1.4s.

Headroom is priced by what an overshoot costs, which is a property of the
mechanism class, not a flat percentage. `reserve = max(minimum, floor(ceiling *
rate))`, `budget = ceiling - reserve`.

| Trip cost | Applies to | Cost of overshoot                                    | rate | minimum |
| --------- | ---------- | ---------------------------------------------------- | ---- | ------- |
| free      | class B    | one rejected request, next second recovers           | 0    | 0       |
| window    | class A    | remainder of the aligned minute, quota already spent | 0.05 | 0       |
| lockout   | class C    | 30s stall on the pipeline bottleneck                 | 0.15 | 1       |

Flooring means small ceilings keep their full capacity (`place-servers` 3,
`group-profile` 7) while large ones give up a slice that is never used
(`thumbnails-icons` 1200 -> 1140). Class A needs no margin for correctness
because rolling admits at most C per W at every phase; its 5% is insurance
against measurement drift and other consumers of the IP.

Verified against the real limiter, 3 minutes each under continuous demand:

| Configuration                         | Result                        |
| ------------------------------------- | ----------------------------- |
| games-info 11 per 30s (at ceiling)    | 34 ok, 33 throttled, 11.3/min |
| games-info 10 per 30s (reserve 1)     | 61 ok, 0 throttled, 20.3/min  |
| group-games 3 per 1s (at ceiling)     | 361 ok, 0 throttled, 180/min  |
| autocomplete 100 per 60s (at ceiling) | 301 ok, 0 throttled, 100/min  |

Class A and class B sustain their full measured ceiling indefinitely. Class C
cannot: sitting at 11 trips the drain reset every cycle and costs half the
throughput. One reserved slot is the entire difference.

`game-passes` has no measured ceiling, so the client self-caps it at 600/min
rather than deriving from the >2748 lower bound. `thumbnail-image` (image
downloads from `rbxcdn` for the R2 archive) was never probed either: it is a
static asset CDN rather than an API, and the client self-caps it at 600/min.

Window length must be taken from the table verbatim. A 60s window carrying a
per-second family's per-minute total is the primary failure mode: 240/min in a
60s window permits 240 requests in one second against a 4/s ceiling.

On 429, pause that family for one full window. This is correct for all three
classes: it covers class C's 30s drain, class B's 1s bucket, and is an upper
bound on class A's distance to the next boundary.
