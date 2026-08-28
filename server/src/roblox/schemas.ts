import { type Static, Type } from "@sinclair/typebox"

import { lazyChecker } from "@server/core/typebox"

const optionalNumber = Type.Optional(Type.Number())
const optionalString = Type.Optional(Type.String())
const optionalBoolean = Type.Optional(Type.Boolean())
const optionalNullableString = Type.Optional(
  Type.Union([Type.String(), Type.Null()])
)
const optionalNullableNumber = Type.Optional(
  Type.Union([Type.Number(), Type.Null()])
)
const optionalNullableBoolean = Type.Optional(
  Type.Union([Type.Boolean(), Type.Null()])
)

const discoveredGameSchema = Type.Object({
  universeId: optionalNumber,
  rootPlaceId: optionalNumber,
  name: optionalString,
  description: optionalNullableString,
  creatorId: optionalNumber,
  creatorName: optionalString,
  creatorHasVerifiedBadge: optionalBoolean,
  playerCount: optionalNumber,
  totalUpVotes: optionalNumber,
  totalDownVotes: optionalNumber,
})

export type DiscoveredGame = Static<typeof discoveredGameSchema>

const omniSearchResponseSchema = Type.Object({
  searchResults: Type.Array(
    Type.Object({
      contents: Type.Optional(Type.Array(discoveredGameSchema)),
    })
  ),
  nextPageToken: optionalNullableString,
})

export const omniSearchResponseChecker = lazyChecker(omniSearchResponseSchema)

const getSortsResponseSchema = Type.Object({
  sorts: Type.Array(
    Type.Object({
      sortId: optionalString,
      contentType: optionalString,
      games: Type.Optional(Type.Array(discoveredGameSchema)),
    })
  ),
  nextSortsPageToken: optionalNullableString,
})

export const getSortsResponseChecker = lazyChecker(getSortsResponseSchema)

const getSortContentResponseSchema = Type.Object({
  games: Type.Array(discoveredGameSchema),
})

export const getSortContentResponseChecker = lazyChecker(
  getSortContentResponseSchema
)

const autocompleteResponseSchema = Type.Object({
  entries: Type.Array(
    Type.Object({
      universeId: optionalNumber,
      searchQuery: optionalString,
    })
  ),
})

export const autocompleteResponseChecker = lazyChecker(
  autocompleteResponseSchema
)

const omniRecommendationResponseSchema = Type.Object({
  isSessionExpired: optionalBoolean,
  contentMetadata: Type.Optional(
    Type.Object({
      Game: Type.Optional(Type.Record(Type.String(), discoveredGameSchema)),
    })
  ),
})

export const omniRecommendationResponseChecker = lazyChecker(
  omniRecommendationResponseSchema
)

const groupSearchResponseSchema = Type.Object({
  data: Type.Array(Type.Object({ id: Type.Number() })),
  nextPageCursor: optionalNullableString,
})

export const groupSearchResponseChecker = lazyChecker(groupSearchResponseSchema)

const groupGamesResponseSchema = Type.Object({
  data: Type.Array(Type.Object({ id: Type.Number() })),
  nextPageCursor: optionalNullableString,
})

export const groupGamesResponseChecker = lazyChecker(groupGamesResponseSchema)

const gameInfoResponseSchema = Type.Object({
  data: Type.Array(
    Type.Object({
      id: Type.Number(),
      rootPlaceId: optionalNumber,
      name: optionalNullableString,
      description: optionalNullableString,
      creator: Type.Optional(
        Type.Union([
          Type.Object({
            id: optionalNumber,
            name: optionalNullableString,
            type: optionalString,
            hasVerifiedBadge: optionalBoolean,
          }),
          Type.Null(),
        ])
      ),
      price: optionalNullableNumber,
      playing: optionalNullableNumber,
      visits: optionalNullableNumber,
      maxPlayers: optionalNullableNumber,
      favoritedCount: optionalNullableNumber,
      created: optionalNullableString,
      updated: optionalNullableString,
      genre: optionalNullableString,
      genre_l1: optionalNullableString,
      genre_l2: optionalNullableString,
      createVipServersAllowed: optionalNullableBoolean,
    })
  ),
})

export const gameInfoResponseChecker = lazyChecker(gameInfoResponseSchema)

export type GameInfoResponse = Static<typeof gameInfoResponseSchema>

const gameVotesResponseSchema = Type.Object({
  data: Type.Array(
    Type.Object({
      id: Type.Number(),
      upVotes: optionalNumber,
      downVotes: optionalNumber,
    })
  ),
})

export const gameVotesResponseChecker = lazyChecker(gameVotesResponseSchema)

const thumbnailEntrySchema = Type.Object({
  targetId: Type.Number(),
  imageUrl: optionalNullableString,
})

const thumbnailResponseSchema = Type.Object({
  data: Type.Array(thumbnailEntrySchema),
})

export const thumbnailResponseChecker = lazyChecker(thumbnailResponseSchema)

const multigetThumbnailResponseSchema = Type.Object({
  data: Type.Array(
    Type.Object({
      universeId: Type.Number(),
      thumbnails: Type.Optional(
        Type.Union([Type.Array(thumbnailEntrySchema), Type.Null()])
      ),
    })
  ),
})

export const multigetThumbnailResponseChecker = lazyChecker(
  multigetThumbnailResponseSchema
)

const groupProfileResponseSchema = Type.Object({
  id: Type.Number(),
  name: optionalString,
  description: optionalNullableString,
  owner: Type.Optional(
    Type.Union([
      Type.Object({
        userId: optionalNumber,
        username: optionalString,
      }),
      Type.Null(),
    ])
  ),
  memberCount: optionalNumber,
})

export const groupProfileResponseChecker = lazyChecker(
  groupProfileResponseSchema
)

const socialLinksResponseSchema = Type.Object({
  data: Type.Array(
    Type.Object({
      type: optionalString,
      url: optionalString,
      title: optionalNullableString,
    })
  ),
})

export const socialLinksResponseChecker = lazyChecker(socialLinksResponseSchema)

export type SocialLinksResponse = Static<typeof socialLinksResponseSchema>

const userProfileResponseSchema = Type.Object({
  id: Type.Number(),
  name: optionalString,
  displayName: optionalString,
  description: optionalNullableString,
})

export const userProfileResponseChecker = lazyChecker(userProfileResponseSchema)

const promotionChannelsResponseSchema = Type.Object({
  facebook: optionalNullableString,
  twitter: optionalNullableString,
  youtube: optionalNullableString,
  twitch: optionalNullableString,
  guilded: optionalNullableString,
})

export const promotionChannelsResponseChecker = lazyChecker(
  promotionChannelsResponseSchema
)

export type PromotionChannelsResponse = Static<
  typeof promotionChannelsResponseSchema
>

const universeBadgeEntrySchema = Type.Object({
  id: Type.Number(),
  name: optionalNullableString,
  description: optionalNullableString,
  enabled: optionalBoolean,
  created: optionalNullableString,
  statistics: Type.Optional(
    Type.Object({
      pastDayAwardedCount: optionalNumber,
      awardedCount: optionalNumber,
      winRatePercentage: optionalNumber,
    })
  ),
})

export type UniverseBadgeEntry = Static<typeof universeBadgeEntrySchema>

const universeBadgesResponseSchema = Type.Object({
  data: Type.Array(universeBadgeEntrySchema),
  nextPageCursor: optionalNullableString,
})

export const universeBadgesResponseChecker = lazyChecker(
  universeBadgesResponseSchema
)

export type UniverseBadgesResponse = Static<typeof universeBadgesResponseSchema>

const placeServersResponseSchema = Type.Object({
  data: Type.Array(
    Type.Object({
      playing: optionalNumber,
      maxPlayers: optionalNumber,
    })
  ),
})

export const placeServersResponseChecker = lazyChecker(
  placeServersResponseSchema
)

export type PlaceServersResponse = Static<typeof placeServersResponseSchema>

const gamePassesResponseSchema = Type.Object({
  gamePasses: Type.Optional(
    Type.Array(
      Type.Object({
        id: optionalNumber,
        name: optionalNullableString,
        displayName: optionalNullableString,
        price: optionalNullableNumber,
        userBasePriceInRobux: optionalNullableNumber,
        isForSale: optionalBoolean,
      })
    )
  ),
  nextPageToken: optionalNullableString,
})

export const gamePassesResponseChecker = lazyChecker(gamePassesResponseSchema)

export type GamePassesResponse = Static<typeof gamePassesResponseSchema>

const developerProductsResponseSchema = Type.Object({
  developerProducts: Type.Optional(
    Type.Array(
      Type.Object({
        ProductId: optionalNumber,
        Name: optionalNullableString,
        DisplayName: optionalNullableString,
        PriceInRobux: optionalNullableNumber,
        UserBasePriceInRobux: optionalNullableNumber,
        IsForSale: optionalBoolean,
      })
    )
  ),
  nextPageCursor: optionalNullableString,
})

export const developerProductsResponseChecker = lazyChecker(
  developerProductsResponseSchema
)

export type DeveloperProductsResponse = Static<
  typeof developerProductsResponseSchema
>
