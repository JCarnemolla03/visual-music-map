interface ArtistInput {
  id: string
  name: string
}

interface TrackInput {
  id: string
  name: string
  artistName: string
}

interface CachedTags {
  genres: string[]
  expiresAt: number
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000
const MAX_CONCURRENT_REQUESTS = 4
const artistGenreCache = new Map<string, CachedTags>()
const trackGenreCache = new Map<string, CachedTags>()

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object"
}

async function fetchTopTags(
  method: "artist.getTopTags" | "track.getTopTags",
  cache: Map<string, CachedTags>,
  cacheKey: string,
  artistName: string,
  apiKey: string,
  trackName?: string,
): Promise<string[]> {
  const cached = cache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) return cached.genres

  const query = new URLSearchParams({
    method,
    artist: artistName,
    api_key: apiKey,
    format: "json",
    autocorrect: "1",
  })
  if (trackName) query.set("track", trackName)
  const response = await fetch(`https://ws.audioscrobbler.com/2.0/?${query}`, {
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) throw new Error(`Last.fm request failed (${response.status})`)

  const payload: unknown = await response.json()
  if (!isRecord(payload)) throw new Error("Last.fm returned an invalid response")
  if (payload.error) {
    const errorCode = Number(payload.error)
    if (errorCode === 6) {
      cache.set(cacheKey, { genres: [], expiresAt: Date.now() + CACHE_TTL_MS })
      return []
    }
    throw new Error("Last.fm could not return artist tags")
  }

  const tags = isRecord(payload.toptags) ? payload.toptags.tag : undefined
  const tagList = Array.isArray(tags) ? tags : tags ? [tags] : []
  const excludedTags = new Set(["seen live", "favorites", "favourites", "favorite", "favourite", "spotify"])
  const genres = [...new Set(tagList.flatMap((tag: unknown) => {
    if (!isRecord(tag) || typeof tag.name !== "string") return []
    const genre = tag.name.trim()
    return genre && !excludedTags.has(genre.toLocaleLowerCase()) ? [genre] : []
  }))].slice(0, 5)

  cache.set(cacheKey, { genres, expiresAt: Date.now() + CACHE_TTL_MS })
  return genres
}

export async function getLastFmGenres(artists: ArtistInput[], tracks: TrackInput[], apiKey: string) {
  const genresByArtist: Record<string, string[]> = Object.create(null) as Record<string, string[]>
  const genresByTrack: Record<string, string[]> = Object.create(null) as Record<string, string[]>
  let failedLookups = 0
  let nextIndex = 0
  const tasks = [
    ...artists.map((artist) => ({ kind: "artist" as const, artist })),
    ...tracks.map((track) => ({ kind: "track" as const, track })),
  ]

  async function worker() {
    while (nextIndex < tasks.length) {
      const task = tasks[nextIndex++]
      try {
        if (task.kind === "artist") {
          const cacheKey = task.artist.name.toLocaleLowerCase()
          genresByArtist[task.artist.id] = await fetchTopTags(
            "artist.getTopTags",
            artistGenreCache,
            cacheKey,
            task.artist.name,
            apiKey,
          )
        } else if (task.track.artistName) {
          const cacheKey = `${task.track.artistName.toLocaleLowerCase()}::${task.track.name.toLocaleLowerCase()}`
          genresByTrack[task.track.id] = await fetchTopTags(
            "track.getTopTags",
            trackGenreCache,
            cacheKey,
            task.track.artistName,
            apiKey,
            task.track.name,
          )
        } else {
          genresByTrack[task.track.id] = []
        }
      } catch {
        failedLookups += 1
        if (task.kind === "artist") genresByArtist[task.artist.id] = []
        else genresByTrack[task.track.id] = []
      }
    }
  }

  await Promise.all(Array.from(
    { length: Math.min(MAX_CONCURRENT_REQUESTS, tasks.length) },
    () => worker(),
  ))

  return { genresByArtist, genresByTrack, failedLookups }
}