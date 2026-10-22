import { useEffect, useRef } from 'react'
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3'

interface MapNode extends SimulationNodeDatum {
  id: string
  label: string
  kind: 'artist' | 'track' | 'sound'
  radius: number
  color: string
  layoutX?: number
  layoutY?: number
}

interface MapLink extends SimulationLinkDatum<MapNode> {
  source: string | MapNode
  target: string | MapNode
  strength?: number
  color?: string
  kind?: 'artist' | 'genre' | 'similarity' | 'mood'
}

interface SpotifyTrack {
  id: string
  name: string
  genres?: string[]
  artists: Array<{ id: string; name: string; genres: string[] }>
}

const artistPalette = ['#ff668c', '#48d9ff', '#b783ff', '#ffd05a', '#52e6a2', '#ff8a4d', '#64a5ff', '#ff76d1', '#b8ed54', '#58e1cf', '#f28bff', '#ffad5c']
const genrePalette = [
  '#49d7ff', '#ffd34f', '#50e6a0', '#ff7759', '#f17be3', '#80a7ff',
  '#b9ed4f', '#ffad57', '#67e7dc', '#df8bff', '#ff6f9d', '#70d1ff',
]

function drawBubbleLabel(context: CanvasRenderingContext2D, node: MapNode, x: number, y: number, viewScale: number): void {
  // Font scales with the bubble (world units) so text always fits, instead of staying a fixed screen size.
  const fontSize = Math.max(node.radius / 4.5, Math.min(node.radius / 2.8, 16 / viewScale))
  const maxWidth = node.radius * 1.65
    const maxLines = Math.min(8, Math.max(2, Math.floor((node.radius * 1.45) / (fontSize * 1.05))))
  context.font = node.kind === 'artist'
    ? `700 ${fontSize}px Georgia, serif`
    : `700 ${fontSize}px Arial, sans-serif`

  const words = node.label.trim().split(/\s+/)
  const lines: string[] = []
  let currentLine = ''
  let wordIndex = 0

  while (wordIndex < words.length && lines.length < maxLines) {
    const word = words[wordIndex]
    const candidate = currentLine ? `${currentLine} ${word}` : word
    if (context.measureText(candidate).width <= maxWidth) {
      currentLine = candidate
      wordIndex += 1
      continue
    }

    if (currentLine) {
      lines.push(currentLine)
      currentLine = ''
      continue
    }

    let shortenedWord = word
    while (shortenedWord.length > 2 && context.measureText(`${shortenedWord}…`).width > maxWidth) {
      shortenedWord = shortenedWord.slice(0, -1)
    }
    lines.push(`${shortenedWord}…`)
    wordIndex += 1
  }

  if (currentLine && lines.length < maxLines) lines.push(currentLine)
  if (wordIndex < words.length && lines.length > 0) {
    let lastLine = lines[lines.length - 1]
    while (lastLine.length > 2 && context.measureText(`${lastLine}…`).width > maxWidth) {
      lastLine = lastLine.slice(0, -1)
    }
    lines[lines.length - 1] = `${lastLine.trimEnd()}…`
  }
  const lineHeight = fontSize * 1.05
  const firstY = y - ((lines.length - 1) * lineHeight) / 2
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.lineJoin = 'round'
  context.lineWidth = Math.max(3, fontSize * 0.4)
  context.strokeStyle = 'rgba(0, 0, 0, 0.95)'
  context.fillStyle = '#ffffff'

  lines.forEach((line, index) => {
    const lineY = firstY + index * lineHeight
    context.strokeText(line, x, lineY, maxWidth)
    context.fillText(line, x, lineY, maxWidth)
  })
}

function artistColor(artistId: string): string {
  let hash = 0
  for (const character of artistId) hash = (hash * 31 + character.charCodeAt(0)) | 0
  return artistPalette[Math.abs(hash) % artistPalette.length]
}

const previewTracks: SpotifyTrack[] = [
  { id: 'track-1', name: 'So We Won’t Forget', artists: [{ id: 'khruangbin', name: 'Khruangbin', genres: ['psychedelic soul', 'thai funk'] }] },
  { id: 'track-2', name: 'Time (You and I)', artists: [{ id: 'khruangbin', name: 'Khruangbin', genres: ['psychedelic soul', 'thai funk'] }] },
  { id: 'track-3', name: 'Show Me How', artists: [{ id: 'men-i-trust', name: 'Men I Trust', genres: ['dream pop', 'indie pop'] }] },
  { id: 'track-4', name: 'Tailwhip', artists: [{ id: 'men-i-trust', name: 'Men I Trust', genres: ['dream pop', 'indie pop'] }] },
  { id: 'track-5', name: 'Black Classical Music', artists: [{ id: 'yussef-dayes', name: 'Yussef Dayes', genres: ['jazz fusion'] }, { id: 'tom-misch', name: 'Tom Misch', genres: ['jazz fusion', 'neo soul'] }] },
  { id: 'track-6', name: 'Tidal Wave', artists: [{ id: 'badbadnotgood', name: 'BADBADNOTGOOD', genres: ['jazz fusion', 'instrumental hip hop'] }, { id: 'yussef-dayes', name: 'Yussef Dayes', genres: ['jazz fusion'] }] },
  { id: 'track-7', name: 'Confessions Pt II', artists: [{ id: 'badbadnotgood', name: 'BADBADNOTGOOD', genres: ['jazz fusion', 'instrumental hip hop'] }] },
]

function createTrackGraph(tracks: SpotifyTrack[]): { nodes: MapNode[]; links: MapLink[] } {
  const artistMap = new Map<string, { name: string; genres: Set<string>; trackIds: Set<string> }>()
  const trackGenres = new Map<string, Set<string>>()

  for (const track of tracks) {
    const genres = new Set(track.genres ?? [])
    const leadArtist = track.artists[0]
    if (leadArtist) {
      const artist = leadArtist
      const record = artistMap.get(artist.id) ?? { name: artist.name, genres: new Set<string>(), trackIds: new Set<string>() }
      record.trackIds.add(track.id)
      for (const genre of artist.genres.map((value) => value.trim()).filter(Boolean)) {
        record.genres.add(genre)
        genres.add(genre)
      }
      artistMap.set(artist.id, record)
    }
    trackGenres.set(track.id, genres)
  }

  const artistEntries = [...artistMap.entries()].filter(([, artist]) => artist.trackIds.size >= 2)
  const longestWordLength = (name: string) => Math.max(...name.split(/\s+/).map((word) => word.length))
  const genreTracks = new Map<string, { label: string; trackIds: Set<string> }>()
  for (const track of tracks) {
    for (const genre of trackGenres.get(track.id) ?? []) {
      const key = genre.toLocaleLowerCase()
      const record = genreTracks.get(key) ?? { label: genre, trackIds: new Set<string>() }
      record.trackIds.add(track.id)
      genreTracks.set(key, record)
    }
  }
  const genreTrackThreshold = Math.max(5, Math.ceil(tracks.length * 0.05))
  const genres = [...genreTracks.entries()]
    .filter(([, genre]) => genre.trackIds.size >= genreTrackThreshold)
    .sort((first, second) => second[1].trackIds.size - first[1].trackIds.size)
    .slice(0, 8)
  const genreColor = new Map(genres.map(([key], index) => [key, genrePalette[index % genrePalette.length]]))
  const genreSet = new Set(genreColor.keys())
  const sortedArtistIds = [...artistMap.keys()].sort((first, second) =>
    artistMap.get(first)!.name.localeCompare(artistMap.get(second)!.name) || first.localeCompare(second),
  )
  const columns = Math.max(1, Math.ceil(Math.sqrt(sortedArtistIds.length * 1.2)))
  const rows = Math.max(1, Math.ceil(sortedArtistIds.length / columns))
  const artistPositions = new Map(sortedArtistIds.map((artistId, index) => {
    const column = index % columns
    const row = Math.floor(index / columns)
    return [artistId, { x: (column + 0.5) / columns, y: (row + 0.5) / rows }]
  }))
  const trackPositions = new Map<string, { x: number; y: number }>()
  const trackIndexByArtist = new Map<string, number>()

  tracks.forEach((track, trackIndex) => {
    const leadArtist = track.artists[0]
    const center = leadArtist ? artistPositions.get(leadArtist.id) : undefined
    if (!leadArtist || !center) {
      trackPositions.set(track.id, { x: (trackIndex + 0.5) / tracks.length, y: 0.5 })
      return
    }

    const localIndex = trackIndexByArtist.get(leadArtist.id) ?? 0
    trackIndexByArtist.set(leadArtist.id, localIndex + 1)
    const leadTrackCount = artistMap.get(leadArtist.id)?.trackIds.size ?? 1
    const angle = localIndex * 2.399963229728653
    const spread = 0.36 * Math.sqrt((localIndex + 0.5) / leadTrackCount)
    trackPositions.set(track.id, {
      x: center.x + Math.cos(angle) * (0.84 / columns) * spread,
      y: center.y + Math.sin(angle) * (0.84 / rows) * spread,
    })
  })

  const genrePositions = new Map(genres.map(([genreKey, genre]) => {
    const positions = [...genre.trackIds]
      .map((trackId) => trackPositions.get(trackId))
      .filter((position): position is { x: number; y: number } => Boolean(position))
    const center = positions.reduce((total, position) => ({ x: total.x + position.x, y: total.y + position.y }), { x: 0, y: 0 })
    return [genreKey, positions.length > 0
      ? { x: center.x / positions.length, y: center.y / positions.length }
      : { x: 0.5, y: 0.5 }]
  }))

  const nodes: MapNode[] = [
    ...tracks.map((track) => {
      return {
        id: `track:${track.id}`,
        label: track.name,
        kind: 'track' as const,
        radius: 11,
        layoutX: trackPositions.get(track.id)?.x,
        layoutY: trackPositions.get(track.id)?.y,
        color: artistColor(track.artists[0]?.id ?? track.id),
      }
    }),
    ...artistEntries.map(([id, artist]) => ({
      id: `artist:${id}`,
      label: artist.name,
      kind: 'artist' as const,
      radius: Math.min(150, Math.max(24, 14 + artist.trackIds.size * 14, longestWordLength(artist.name) * 6)),
      color: artistColor(id),
      layoutX: artistPositions.get(id)?.x,
      layoutY: artistPositions.get(id)?.y,
    })),
    ...genres.map(([key, genre]) => ({
      id: `genre:${key}`,
      label: genre.label,
      kind: 'sound' as const,
      radius: Math.min(170, Math.max(26, 16 + genre.trackIds.size * 12, longestWordLength(genre.label) * 6)),
      color: genreColor.get(key)!,
      layoutX: genrePositions.get(key)?.x,
      layoutY: genrePositions.get(key)?.y,
    })),
  ]
  const links: MapLink[] = []

  for (const track of tracks) {
    const trackId = `track:${track.id}`
    const leadArtist = track.artists[0]
    const artistRecord = leadArtist ? artistMap.get(leadArtist.id) : undefined
    if (leadArtist && artistRecord && artistRecord.trackIds.size >= 2) {
      links.push({
        source: trackId,
        target: `artist:${leadArtist.id}`,
        strength: 0.9,
        kind: 'artist',
      })
    }
    const primaryGenre = [...(trackGenres.get(track.id) ?? [])]
      .filter((genre) => genreSet.has(genre.toLocaleLowerCase()))
      .sort((first, second) =>
        (genreTracks.get(second.toLocaleLowerCase())?.trackIds.size ?? 0)
        - (genreTracks.get(first.toLocaleLowerCase())?.trackIds.size ?? 0),
      )[0]
    if (primaryGenre) {
      const key = primaryGenre.toLocaleLowerCase()
      links.push({ source: trackId, target: `genre:${key}`, strength: 0.3, color: genreColor.get(key), kind: 'genre' })
    }
  }

  return { nodes, links }
}

function MusicMapCanvas({
  tracks,
  hasSpotifyConnection,
}: {
  tracks: SpotifyTrack[]
  hasSpotifyConnection: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef({ x: 0, y: 0, scale: 1 })
  const zoomRef = useRef<(direction: number) => void>(() => {})
  const resetViewRef = useRef<() => void>(() => {})

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return

    const graph = tracks.length > 0
      ? createTrackGraph(tracks)
      : hasSpotifyConnection
        ? { nodes: [], links: [] }
        : createTrackGraph(previewTracks)
    const nodes = graph.nodes.map((node) => ({ ...node }))
    const links = graph.links.map((link) => ({ ...link }))
    let width = 0
    let height = 0
    let worldWidth = 0
    let worldHeight = 0
    let hoveredNode: MapNode | undefined
    let isDragging = false

    function draw() {
      const view = viewRef.current
      context.setTransform(window.devicePixelRatio || 1, 0, 0, window.devicePixelRatio || 1, 0, 0)
      context.clearRect(0, 0, width, height)
      context.save()
      context.translate(view.x, view.y)
      context.scale(view.scale, view.scale)
      context.lineWidth = 1
      for (const link of links) {
        const source = link.source as MapNode
        const target = link.target as MapNode
        if (typeof source.x !== 'number' || typeof target.x !== 'number') continue
        context.beginPath()
        context.moveTo(source.x, source.y ?? 0)
        context.lineTo(target.x, target.y ?? 0)
        context.strokeStyle = link.color ?? 'rgba(205, 221, 249, 0.48)'
        context.globalAlpha = link.kind === 'artist' ? 0.045 : link.kind === 'similarity' ? 0.035 : link.kind === 'genre' ? 0.07 : 0.045
        context.stroke()
        context.globalAlpha = 1
      }

      for (const node of nodes) {
        const x = node.x ?? width / 2
        const y = node.y ?? height / 2
        context.beginPath()
        context.arc(x, y, node.radius, 0, Math.PI * 2)
        if (node.kind === 'sound') {
          context.shadowColor = node.color
          context.shadowBlur = 12
          context.strokeStyle = 'rgba(255, 255, 255, 0.9)'
          context.lineWidth = 3
        }
        context.fillStyle = node.color
        context.fill()
        if (node.kind === 'sound') {
          context.shadowBlur = 0
          context.stroke()
        }
        if (node === hoveredNode) {
          context.beginPath()
          context.arc(x, y, node.radius + 3, 0, Math.PI * 2)
          context.strokeStyle = '#263130'
          context.lineWidth = 1.5
          context.stroke()
        }
        if (node.kind === 'artist' || node.kind === 'sound') {
          drawBubbleLabel(context, node, x, y, view.scale)
        }
      }
      context.restore()
    }

    const simulation = forceSimulation(nodes)
      .force('link', forceLink<MapNode, MapLink>(links).id((node) => node.id).distance((link) =>
        link.kind === 'genre' ? 320 : link.kind === 'artist' ? (link.strength ?? 0) >= 0.5 ? 105 : 230 : 210,
      ).strength((link) => link.strength ?? 0.4))
      .force('charge', forceManyBody<MapNode>().strength(-150))
      .force('collide', forceCollide<MapNode>().radius((node) => node.radius + (node.kind === 'track' ? 6 : 16)))
      .force('center', forceCenter(0, 0))
      .force('x', forceX<MapNode>(0).strength(0.035))
      .force('y', forceY<MapNode>(0).strength(0.035))
      .on('tick', draw)

    function zoomAt(direction: number, anchorX = width / 2, anchorY = height / 2) {
      const view = viewRef.current
      const nextScale = Math.max(0.1, Math.min(4, view.scale * (direction > 0 ? 1.2 : 1 / 1.2)))
      const ratio = nextScale / view.scale
      view.x = anchorX - (anchorX - view.x) * ratio
      view.y = anchorY - (anchorY - view.y) * ratio
      view.scale = nextScale
      draw()
    }

    function onPointerDown(event: PointerEvent) {
      if (event.button !== 0) return
      canvas.setPointerCapture(event.pointerId)
      isDragging = true
      canvas.dataset.dragX = String(event.clientX)
      canvas.dataset.dragY = String(event.clientY)
      canvas.style.cursor = 'grabbing'
    }

    function onPointerMove(event: PointerEvent) {
      if (!canvas.hasPointerCapture(event.pointerId)) {
        const bounds = canvas.getBoundingClientRect()
        const view = viewRef.current
        const x = (event.clientX - bounds.left - view.x) / view.scale
        const y = (event.clientY - bounds.top - view.y) / view.scale
        hoveredNode = nodes.reduce<MapNode | undefined>((nearest, node) => {
          const distance = Math.hypot(x - (node.x ?? 0), y - (node.y ?? 0))
          return distance <= node.radius + 8 && (!nearest || distance < Math.hypot(x - (nearest.x ?? 0), y - (nearest.y ?? 0)))
            ? node
            : nearest
        }, undefined)
        if (tooltipRef.current) {
          const tooltip = tooltipRef.current
          if (hoveredNode) {
            const kind = hoveredNode.kind === 'sound' ? 'Genre' : hoveredNode.kind === 'artist' ? 'Artist' : 'Track'
            tooltip.textContent = `${kind} · ${hoveredNode.label}`
            tooltip.style.left = `${event.clientX - bounds.left + 12}px`
            tooltip.style.top = `${event.clientY - bounds.top + 12}px`
            tooltip.classList.add('map-tooltip--visible')
          } else {
            tooltip.classList.remove('map-tooltip--visible')
          }
        }
        draw()
        return
      }
      const previousX = Number(canvas.dataset.dragX)
      const previousY = Number(canvas.dataset.dragY)
      viewRef.current.x += event.clientX - previousX
      viewRef.current.y += event.clientY - previousY
      canvas.dataset.dragX = String(event.clientX)
      canvas.dataset.dragY = String(event.clientY)
      draw()
    }

    function onPointerUp(event: PointerEvent) {
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
      isDragging = false
      canvas.style.cursor = 'grab'
    }

    function onPointerLeave() {
      if (isDragging) return
      hoveredNode = undefined
      tooltipRef.current?.classList.remove('map-tooltip--visible')
      draw()
    }

    function onWheel(event: WheelEvent) {
      event.preventDefault()
      const bounds = canvas.getBoundingClientRect()
      zoomAt(event.deltaY < 0 ? 1 : -1, event.clientX - bounds.left, event.clientY - bounds.top)
    }

    const resetView = () => {
      const scale = 0.37
      viewRef.current = {
        x: (width - worldWidth * scale) / 2,
        y: (height - worldHeight * scale) / 2,
        scale,
      }
      draw()
    }
    zoomRef.current = (direction) => zoomAt(direction)
    resetViewRef.current = resetView
      viewRef.current = { x: 0, y: 0, scale: 0.37 }
    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerUp)
    canvas.addEventListener('pointerleave', onPointerLeave)
    canvas.addEventListener('wheel', onWheel, { passive: false })

    function resize() {
      const bounds = canvas.getBoundingClientRect()
      const pixelRatio = window.devicePixelRatio || 1
      width = bounds.width
      height = bounds.height
        worldWidth = width * 8
        worldHeight = height * 8
      for (const node of nodes) {
        if (node.layoutX === undefined || node.layoutY === undefined) continue
        node.x = node.layoutX * worldWidth
        node.y = node.layoutY * worldHeight
        node.vx = 0
        node.vy = 0
      }
      canvas.width = Math.round(width * pixelRatio)
      canvas.height = Math.round(height * pixelRatio)
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
      simulation.force('center', forceCenter(worldWidth / 2, worldHeight / 2))
      simulation.force('x', forceX<MapNode>(worldWidth / 2).strength(0.035))
      simulation.force('y', forceY<MapNode>(worldHeight / 2).strength(0.035))
      resetView()
      simulation.alpha(0.35).restart()
    }

    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()

    return () => {
      observer.disconnect()
      simulation.stop()
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('wheel', onWheel)
    }
  }, [tracks, hasSpotifyConnection])

  return (
    <div className="map-viewport">
      <div className="canvas-tools" aria-label="Map navigation">
        <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => zoomRef.current(1)}>+</button>
        <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => zoomRef.current(-1)}>−</button>
        <button type="button" aria-label="Reset map view" title="Reset map view" onClick={() => resetViewRef.current()}>↺</button>
      </div>
      <div className="map-tooltip" ref={tooltipRef} role="status" />
      <canvas className="music-canvas" ref={canvasRef} aria-label={hasSpotifyConnection ? 'A pannable and zoomable map of Spotify tracks grouped by artist and genre' : 'A pannable and zoomable preview map of tracks grouped by artist and genre'} />
    </div>
  )
}

export default MusicMapCanvas