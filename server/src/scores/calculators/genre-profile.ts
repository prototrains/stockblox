export interface RetentionBenchmark {
  d1: number
  d7: number
  d30: number
}

interface GenreProfile {
  arpdau: number
  sessionMinutes: number
  sessionsPerUserPerDay: number
  retention: RetentionBenchmark
}

const PROGRESSION_RETENTION: RetentionBenchmark = {
  d1: 0.32,
  d7: 0.14,
  d30: 0.062,
}

const ACTION_RETENTION: RetentionBenchmark = {
  d1: 0.26,
  d7: 0.11,
  d30: 0.045,
}

const CASUAL_RETENTION: RetentionBenchmark = {
  d1: 0.18,
  d7: 0.06,
  d30: 0.019,
}

const PROGRESSION_PROFILE: GenreProfile = {
  arpdau: 0.12,
  sessionMinutes: 16,
  sessionsPerUserPerDay: 2,
  retention: PROGRESSION_RETENTION,
}

const COMEDY_PROFILE: GenreProfile = {
  arpdau: 0.03,
  sessionMinutes: 9,
  sessionsPerUserPerDay: 1.2,
  retention: CASUAL_RETENTION,
}

const DEFAULT_PROFILE: GenreProfile = {
  arpdau: 0.07,
  sessionMinutes: 13,
  sessionsPerUserPerDay: 1.6,
  retention: { d1: 0.25, d7: 0.1, d30: 0.04 },
}

const PROFILE_BY_GENRE_TOKEN: readonly (readonly [
  token: string,
  profile: GenreProfile,
])[] = [
  ["simulator", PROGRESSION_PROFILE],
  ["rng", PROGRESSION_PROFILE],
  [
    "tycoon",
    {
      arpdau: 0.12,
      sessionMinutes: 18,
      sessionsPerUserPerDay: 1.9,
      retention: { d1: 0.3, d7: 0.12, d30: 0.051 },
    },
  ],
  [
    "roleplay",
    {
      arpdau: 0.09,
      sessionMinutes: 24,
      sessionsPerUserPerDay: 1.8,
      retention: { d1: 0.24, d7: 0.13, d30: 0.06 },
    },
  ],
  [
    "rpg",
    {
      arpdau: 0.1,
      sessionMinutes: 22,
      sessionsPerUserPerDay: 1.9,
      retention: { d1: 0.35, d7: 0.16, d30: 0.078 },
    },
  ],
  [
    "anime",
    {
      arpdau: 0.12,
      sessionMinutes: 18,
      sessionsPerUserPerDay: 2,
      retention: PROGRESSION_RETENTION,
    },
  ],
  [
    "fighting",
    {
      arpdau: 0.1,
      sessionMinutes: 14,
      sessionsPerUserPerDay: 1.7,
      retention: ACTION_RETENTION,
    },
  ],
  [
    "action",
    {
      arpdau: 0.08,
      sessionMinutes: 15,
      sessionsPerUserPerDay: 1.7,
      retention: ACTION_RETENTION,
    },
  ],
  [
    "horror",
    {
      arpdau: 0.07,
      sessionMinutes: 14,
      sessionsPerUserPerDay: 1.3,
      retention: { d1: 0.22, d7: 0.08, d30: 0.028 },
    },
  ],
  [
    "adventure",
    {
      arpdau: 0.07,
      sessionMinutes: 16,
      sessionsPerUserPerDay: 1.5,
      retention: { d1: 0.27, d7: 0.1, d30: 0.038 },
    },
  ],
  [
    "sports",
    {
      arpdau: 0.06,
      sessionMinutes: 12,
      sessionsPerUserPerDay: 1.6,
      retention: ACTION_RETENTION,
    },
  ],
  [
    "obby",
    {
      arpdau: 0.03,
      sessionMinutes: 8,
      sessionsPerUserPerDay: 1.3,
      retention: CASUAL_RETENTION,
    },
  ],
  ["funny", COMEDY_PROFILE],
  ["comedy", COMEDY_PROFILE],
  [
    "tutorial",
    {
      arpdau: 0.02,
      sessionMinutes: 8,
      sessionsPerUserPerDay: 1.1,
      retention: CASUAL_RETENTION,
    },
  ],
]

export function genreProfileFor(genre: string): GenreProfile {
  const tokens = new Set(
    genre
      .toLowerCase()
      .split(/[^a-z0-9]+/u)
      .filter((token) => token.length > 0)
  )
  for (const [token, profile] of PROFILE_BY_GENRE_TOKEN) {
    if (tokens.has(token)) return profile
  }
  return DEFAULT_PROFILE
}
