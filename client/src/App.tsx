import { useEffect, useState } from 'react'
import MusicMapCanvas from './MusicMapCanvas'
import './App.css'

type ApiState = 'checking' | 'online' | 'offline'
type MapState = 'preview' | 'loading' | 'ready' | 'error'
type GenreStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'unconfigured' | 'partial' | 'error'
type TimeRange = 'short_term' | 'medium_term' | 'long_term'

interface SpotifyUser {
  display_name?: string
}

interface SpotifyTrack {
  id: string
  name: string
  genres: string[]
  artists: Array<{ id: string; name: string; genres: string[] }>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object'
}

function parseTopTracks(payload: unknown): SpotifyTrack[] {
  if (!isRecord(payload) || !Array.isArray(payload.items)) {
    throw new Error('Spotify returned an invalid top-tracks response')
  }

  return payload.items.flatMap((item: unknown) => {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.name !== 'string' || !Array.isArray(item.artists)) return []
    const artists = item.artists.flatMap((artist: unknown) =>
      isRecord(artist) && typeof artist.id === 'string' && typeof artist.name === 'string'
        ? [{
          id: artist.id,
          name: artist.name,
          genres: Array.isArray(artist.genres)
            ? artist.genres.filter((genre): genre is string => typeof genre === 'string')
            : [],
        }]
        : [],
    )
    return [{ id: item.id, name: item.name, genres: [], artists }]
  })
}

function parseLastFmGenres(payload: unknown): {
  genresByArtist: Record<string, string[]>
  genresByTrack: Record<string, string[]>
  failedLookups: number
} {
  if (!isRecord(payload) || !isRecord(payload.genresByArtist) || !isRecord(payload.genresByTrack)) {
    throw new Error('Last.fm returned an invalid genre response')
  }

  const parseGenreMap = (genreMap: Record<string, unknown>) => Object.fromEntries(Object.entries(genreMap).map(([id, genres]) => [
      id,
      Array.isArray(genres) ? genres.filter((genre): genre is string => typeof genre === 'string') : [],
    ]))
  return {
    genresByArtist: parseGenreMap(payload.genresByArtist),
    genresByTrack: parseGenreMap(payload.genresByTrack),
    failedLookups: typeof payload.failedLookups === 'number' ? payload.failedLookups : 0,
  }
}

function App() {
  const [apiState, setApiState] = useState<ApiState>('checking')
  const [mapState, setMapState] = useState<MapState>('preview')
  const [genreStatus, setGenreStatus] = useState<GenreStatus>('idle')
  const [user, setUser] = useState<SpotifyUser | null>(null)
  const [tracks, setTracks] = useState<SpotifyTrack[]>([])
  const [timeRange, setTimeRange] = useState<TimeRange>('medium_term')

  useEffect(() => {
    const controller = new AbortController()

    async function loadSpotifyData() {
      try {
        const healthResponse = await fetch('/api/health', { signal: controller.signal })
        if (!healthResponse.ok) throw new Error('Backend unavailable')
        setApiState('online')

        const sessionResponse = await fetch('/api/auth/session', {
          credentials: 'include',
          signal: controller.signal,
        })
        if (!sessionResponse.ok) return

        const session = await sessionResponse.json() as { user: SpotifyUser }
        setUser(session.user)
      } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') return
        setApiState('offline')
      }
    }

    void loadSpotifyData()

    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!user) return
    const controller = new AbortController()

    async function loadListeningData() {
      setMapState('loading')
      try {
        const requestOptions = { credentials: 'include' as const, signal: controller.signal }
        const pages = await Promise.all([0, 50, 100, 150, 200, 250, 300, 350, 400, 450].map(async (offset) => {
          const query = new URLSearchParams({ time_range: timeRange, limit: '50', offset: String(offset) })
          const response = await fetch(`/api/spotify/top-tracks?${query}`, requestOptions)
          if (!response.ok) throw new Error('Spotify could not load your listening history')
          return parseTopTracks(await response.json())
        }))
        const topTracks = [...new Map(pages.flat().map((track) => [track.id, track])).values()].slice(0, 500)
        const artistCounts = new Map<string, { id: string; name: string; count: number }>()
        for (const track of topTracks) {
          const leadArtist = track.artists[0]
          if (!leadArtist) continue
          const entry = artistCounts.get(leadArtist.id) ?? { id: leadArtist.id, name: leadArtist.name, count: 0 }
          entry.count += 1
          artistCounts.set(leadArtist.id, entry)
        }
        const artistsToEnrich = [...artistCounts.values()]
          .sort((first, second) => second.count - first.count)
          .slice(0, 100)

        setGenreStatus('loading')
        try {
          const genreResponse = await fetch('/api/lastfm/genres', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              artists: artistsToEnrich.map(({ id, name }) => ({ id, name })),
              tracks: topTracks.map((track) => ({
                id: track.id,
                name: track.name,
                artistName: track.artists[0]?.name ?? '',
              })),
            }),
            signal: controller.signal,
          })
          if (genreResponse.status === 503) {
            setGenreStatus('unconfigured')
          } else if (!genreResponse.ok) {
            setGenreStatus('error')
          } else {
            const { genresByArtist, genresByTrack, failedLookups } = parseLastFmGenres(await genreResponse.json())
            for (const track of topTracks) {
              track.genres = genresByTrack[track.id] ?? []
              for (const artist of track.artists) {
                if (artist.genres.length === 0) artist.genres = genresByArtist[artist.id] ?? []
              }
            }
            const resolvedGenres = new Set(topTracks.flatMap((track) => [
              ...track.genres,
              ...track.artists.flatMap((artist) => artist.genres),
            ]))
            setGenreStatus(
              failedLookups > 0
                ? resolvedGenres.size > 0 ? 'partial' : 'error'
                : resolvedGenres.size > 0 ? 'ready' : 'empty',
            )
          }
        } catch (error: unknown) {
          if (error instanceof Error && error.name === 'AbortError') return
          setGenreStatus('error')
        }

        setTracks(topTracks)
        setMapState('ready')
      } catch (error: unknown) {
        if (error instanceof Error && error.name === 'AbortError') return
        setMapState('error')
      }
    }

    void loadListeningData()
    return () => controller.abort()
  }, [timeRange, user])

  async function disconnectSpotify() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
    setUser(null)
    setTracks([])
    setMapState('preview')
    setGenreStatus('idle')
  }

  const artistTrackCounts = new Map<string, Set<string>>()
  for (const track of tracks) {
    const leadArtist = track.artists[0]
    if (!leadArtist) continue
    const artistTracks = artistTrackCounts.get(leadArtist.id) ?? new Set<string>()
    artistTracks.add(track.id)
    artistTrackCounts.set(leadArtist.id, artistTracks)
  }
  const artistCount = [...artistTrackCounts.values()].filter((artistTracks) => artistTracks.size >= 2).length
  const genreCount = new Set(tracks.flatMap((track) => [
    ...track.genres,
    ...track.artists.flatMap((artist) => artist.genres),
  ])).size
  const genreMessage = genreStatus === 'unconfigured'
    ? 'Add LASTFM_API_KEY to the server environment to load genre tags'
    : genreStatus === 'error'
      ? 'Last.fm could not be reached; showing artists without genre tags'
      : genreStatus === 'partial'
        ? `${genreCount} Last.fm genre tags loaded; some artist lookups failed`
        : genreStatus === 'empty'
          ? 'Last.fm returned no genre tags for these artists'
          : null

  return (
    <main className="workspace">
      <header className="topbar">
        <a className="wordmark" href="/" aria-label="Sound Atlas home">
          <span className="wordmark-mark" aria-hidden="true">◉</span>
          Music Map
        </a>
        <div className="account-area">
          <span className={`api-status api-status--${apiState}`}>
            <span className="status-dot" />
            API {apiState}
          </span>
          {user ? (
            <button className="account-button" onClick={disconnectSpotify}>
              {user.display_name || 'Spotify connected'} · Disconnect
            </button>
          ) : (
            <a className="account-button" href="/api/auth/login">Connect Spotify</a>
          )}
        </div>
      </header>

      <section className="map-heading">
        <div>
          <p className="eyebrow">JUSTIN CARNEMOLLA</p>
          <h1>A bird's-eye view of your library.</h1>
          <ul className="function-list">
            <li>Map up to 500 top tracks around the artists you return to.</li>
            <li>Switch listening history ranges, then pan and zoom to explore.</li>
          </ul>
        </div>
      </section>

      <div className="map-toolbar">
        <div className="time-range" role="group" aria-label="Listening history range">
          {([
            ['short_term', '4 weeks'],
            ['medium_term', '6 months'],
            ['long_term', 'Long term'],
          ] as const).map(([range, label]) => (
            <button
              key={range}
              aria-pressed={timeRange === range}
              className={timeRange === range ? 'range-button range-button--active' : 'range-button'}
              disabled={!user}
              onClick={() => setTimeRange(range)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <section className="map-panel" aria-label="Interactive track map">
        <MusicMapCanvas tracks={tracks} hasSpotifyConnection={Boolean(user)} />
        <div className="map-caption">
          <span>{mapState === 'ready' ? `${tracks.length} TRACKS · ${artistCount} RECURRING ARTISTS` : mapState === 'loading' ? 'GATHERING LISTENING DATA' : mapState === 'error' ? 'SPOTIFY DATA UNAVAILABLE' : 'PREVIEW MAP'}</span>
          <span>{mapState === 'ready' && genreMessage ? genreMessage : mapState === 'ready' ? `${genreCount} Last.fm genre tags · ${timeRange === 'short_term' ? 'Last 4 weeks' : timeRange === 'medium_term' ? 'Last 6 months' : 'Long-term history'}` : mapState === 'loading' ? 'Fetching up to 500 tracks and Last.fm genre tags' : mapState === 'error' ? 'Check your Spotify permissions and reconnect' : 'Sample track and artist clusters · Connect Spotify to personalize'}</span>
        </div>
      </section>
      {tracks.length > 0 && (
        <section className="catalog" aria-labelledby="catalog-title">
          <header className="catalog-heading">
            <h2 id="catalog-title">Track catalog</h2>
            <span>01–{String(Math.min(50, tracks.length)).padStart(2, '0')} / {tracks.length}</span>
          </header>
          <ol className="track-catalog">
            {tracks.slice(0, 50).map((track, index) => (
              <li key={track.id}>
                <span className="catalog-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="catalog-track">
                  <span className="catalog-track-name">{track.name}</span>
                  <span className="catalog-track-artists">{track.artists.map((artist) => artist.name).join(', ')}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <footer className="page-footer">
        <span>CONNECTED BY SOUND</span>
        <span>01 / 01</span>
      </footer>
    </main>
  )
}

export default App
