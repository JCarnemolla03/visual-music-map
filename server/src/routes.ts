import { randomUUID } from "node:crypto";
import express, { Application, NextFunction, Request, Response, Router } from "express";
import { config } from "./env.js";
import { exchangeCodeForToken, getAuthorizationUrl, refreshAccessToken } from "./spotifyOAuth.js";
import {
  getArtist, getArtists, getAudioAnalysis, getAudioFeatures, getCurrentUser,
  getCurrentUserPlaylists, getPlaylist, getPlaylistTracks, getRecentlyPlayed,
  getSavedTracks, getTopArtists, getTopTracks,
} from "./services.js";
import { getLastFmGenres } from "./lastfm.js";

const SESSION_COOKIE = "visual_music_map_session";
const SESSION_TTL_MS = 60 * 60 * 1000;

interface Session {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
}

const sessions = new Map<string, Session>();
const pendingStates = new Map<string, number>();
const router = Router();

function parseCookies(request: Request): Record<string, string> {
  return Object.fromEntries((request.headers.cookie ?? "").split(";").flatMap((cookie) => {
    const separator = cookie.indexOf("=");
    return separator < 0 ? [] : [[cookie.slice(0, separator).trim(), decodeURIComponent(cookie.slice(separator + 1).trim())]];
  }));
}

function error(message: string, statusCode: number): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode });
}

function getSessionId(request: Request): string | undefined {
  return parseCookies(request)[SESSION_COOKIE];
}

function setSessionCookie(response: Response, sessionId: string): void {
  response.setHeader("Set-Cookie", `${SESSION_COOKIE}=${encodeURIComponent(sessionId)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_TTL_MS / 1000}`);
}

function clearSessionCookie(response: Response): void {
  response.setHeader("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
}

async function requireAccessToken(request: Request): Promise<string> {
  const sessionId = getSessionId(request);
  const session = sessionId ? sessions.get(sessionId) : undefined;
  if (!session) throw error("Not authenticated", 401);

  if (session.expiresAt <= Date.now()) {
    if (!session.refreshToken) {
      sessions.delete(sessionId!);
      throw error("Spotify session expired", 401);
    }
    const token = await refreshAccessToken(session.refreshToken);
    session.accessToken = token.access_token;
    session.expiresAt = Date.now() + token.expires_in * 1000;
    if (token.refresh_token) session.refreshToken = token.refresh_token;
  }
  return session.accessToken;
}

function asyncRoute(handler: (request: Request, response: Response) => Promise<unknown>) {
  return (request: Request, response: Response, next: NextFunction) => handler(request, response).catch(next);
}

function requiredQuery(value: unknown, name: string): string {
  if (typeof value !== "string" || value.length === 0) throw error(`${name} is required`, 400);
  return value;
}

function requestedLimit(value: unknown): number {
  const limit = value === undefined ? 50 : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw error("limit must be an integer between 1 and 50", 400);
  }
  return limit;
}

function requestedOffset(value: unknown): number {
  const offset = value === undefined ? 0 : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isInteger(offset) || offset < 0 || offset > 1000) {
    throw error("offset must be an integer between 0 and 1000", 400);
  }
  return offset;
}

router.get("/api/health", (_request, response) => response.json({ status: "ok" }));

router.get("/api/auth/login", (_request, response) => {
  const state = randomUUID();
  pendingStates.set(state, Date.now());
  response.redirect(getAuthorizationUrl(state));
});

router.get("/api/auth/callback", asyncRoute(async (request, response) => {
  const code = typeof request.query.code === "string" ? request.query.code : undefined;
  const state = typeof request.query.state === "string" ? request.query.state : undefined;
  const spotifyError = typeof request.query.error === "string" ? request.query.error : undefined;
  const createdAt = state ? pendingStates.get(state) : undefined;
  if (spotifyError) throw error(`Spotify authorization failed: ${spotifyError}`, 400);
  if (!code || !state || createdAt === undefined || Date.now() - createdAt > 10 * 60 * 1000) {
    throw error("Invalid or expired OAuth callback", 400);
  }

  pendingStates.delete(state);
  const token = await exchangeCodeForToken(code);
  const sessionId = randomUUID();
  sessions.set(sessionId, {
    accessToken: token.access_token,
    refreshToken: token.refresh_token,
    expiresAt: Date.now() + token.expires_in * 1000,
  });
  setSessionCookie(response, sessionId);
  response.redirect(config.frontendUrl);
}));

router.get("/api/auth/session", asyncRoute(async (request, response) => {
  const user = await getCurrentUser(await requireAccessToken(request));
  response.json({ authenticated: true, user });
}));

router.post("/api/auth/logout", (request, response) => {
  const sessionId = getSessionId(request);
  if (sessionId) sessions.delete(sessionId);
  clearSessionCookie(response);
  response.status(204).send();
});

router.post("/api/lastfm/genres", asyncRoute(async (request, response) => {
  await requireAccessToken(request);
  if (!config.lastFmApiKey) throw error("Last.fm integration is not configured", 503);
  if (!request.body || !Array.isArray(request.body.artists) || !Array.isArray(request.body.tracks)) {
    throw error("artists and tracks must be arrays", 400);
  }

  const artists: Array<{ id: string; name: string }> = request.body.artists.flatMap((artist: unknown) => {
    if (!artist || typeof artist !== "object") return [];
    const candidate = artist as Record<string, unknown>;
    if (typeof candidate.id !== "string" || typeof candidate.name !== "string") return [];
    const id = candidate.id.trim();
    const name = candidate.name.trim();
    return id.length > 0 && id.length <= 128 && name.length > 0 && name.length <= 200
      ? [{ id, name }]
      : [];
  });
  const uniqueArtists = [...new Map(artists.map((artist) => [artist.id, artist])).values()];
  if (uniqueArtists.length > 100) throw error("At most 100 artists can be enriched per request", 400);

  const tracks: Array<{ id: string; name: string; artistName: string }> = request.body.tracks.flatMap((track: unknown) => {
    if (!track || typeof track !== "object") return [];
    const candidate = track as Record<string, unknown>;
    if (typeof candidate.id !== "string" || typeof candidate.name !== "string" || typeof candidate.artistName !== "string") return [];
    const id = candidate.id.trim();
    const name = candidate.name.trim();
    const artistName = candidate.artistName.trim();
    return id.length > 0 && id.length <= 128 && name.length > 0 && name.length <= 300 && artistName.length > 0 && artistName.length <= 200
      ? [{ id, name, artistName }]
      : [];
  });
  const uniqueTracks = [...new Map(tracks.map((track) => [track.id, track])).values()];
  if (uniqueTracks.length > 500) throw error("At most 500 tracks can be enriched per request", 400);

  response.json(await getLastFmGenres(uniqueArtists, uniqueTracks, config.lastFmApiKey));
}));

router.get("/api/spotify/me", asyncRoute(async (request, response) => response.json(await getCurrentUser(await requireAccessToken(request)))));
router.get("/api/spotify/top-tracks", asyncRoute(async (request, response) => {
  const timeRange = request.query.time_range;
  if (timeRange !== undefined && !["short_term", "medium_term", "long_term"].includes(String(timeRange))) {
    throw error("time_range must be short_term, medium_term, or long_term", 400);
  }
  response.json(await getTopTracks(
    await requireAccessToken(request),
    timeRange as "short_term" | "medium_term" | "long_term" | undefined,
    requestedLimit(request.query.limit),
    requestedOffset(request.query.offset),
  ));
}));
router.get("/api/spotify/recently-played", asyncRoute(async (request, response) => response.json(await getRecentlyPlayed(await requireAccessToken(request)))));
router.get("/api/spotify/saved-tracks", asyncRoute(async (request, response) => response.json(await getSavedTracks(await requireAccessToken(request)))));
router.get("/api/spotify/top-artists", asyncRoute(async (request, response) => {
  const timeRange = request.query.time_range;
  if (timeRange !== undefined && !["short_term", "medium_term", "long_term"].includes(String(timeRange))) {
    throw error("time_range must be short_term, medium_term, or long_term", 400);
  }
  response.json(await getTopArtists(
    await requireAccessToken(request),
    timeRange as "short_term" | "medium_term" | "long_term" | undefined,
    requestedLimit(request.query.limit),
  ));
}));
router.get("/api/spotify/artists/:artistId", asyncRoute(async (request, response) => response.json(await getArtist(await requireAccessToken(request), requiredQuery(request.params.artistId, "artistId")))));
router.get("/api/spotify/artists", asyncRoute(async (request, response) => {
  const artistIds = typeof request.query.ids === "string"
    ? [...new Set(request.query.ids.split(",").filter(Boolean))]
    : [];
  if (artistIds.length === 0 || artistIds.length > 50) {
    throw error("ids must contain between 1 and 50 artist IDs", 400);
  }
  response.json(await getArtists(await requireAccessToken(request), artistIds));
}));
router.get("/api/spotify/playlists", asyncRoute(async (request, response) => response.json(await getCurrentUserPlaylists(await requireAccessToken(request)))));
router.get("/api/spotify/playlists/:playlistId", asyncRoute(async (request, response) => response.json(await getPlaylist(await requireAccessToken(request), requiredQuery(request.params.playlistId, "playlistId")))));
router.get("/api/spotify/playlists/:playlistId/tracks", asyncRoute(async (request, response) => response.json(await getPlaylistTracks(await requireAccessToken(request), requiredQuery(request.params.playlistId, "playlistId")))));
router.get("/api/spotify/audio-features", asyncRoute(async (request, response) => {
  const trackIds = String(request.query.ids ?? "").split(",").filter(Boolean);
  if (trackIds.length === 0 || trackIds.length > 100) throw error("ids must contain between 1 and 100 track IDs", 400);
  response.json(await getAudioFeatures(await requireAccessToken(request), trackIds));
}));
router.get("/api/spotify/audio-analysis/:trackId", asyncRoute(async (request, response) => response.json(await getAudioAnalysis(await requireAccessToken(request), requiredQuery(request.params.trackId, "trackId")))));

export default function configureRoutes(app: Application): void {
  app.use(express.json());
  app.use((request, response, next) => {
    const origin = request.headers.origin;
    if (origin === config.frontendUrl) {
      response.setHeader("Access-Control-Allow-Origin", origin);
      response.setHeader("Access-Control-Allow-Credentials", "true");
    }
    response.setHeader("Access-Control-Allow-Headers", "Content-Type");
    response.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    if (request.method === "OPTIONS") return response.sendStatus(204);
    next();
  });
  app.use(router);
  app.use((_request, response) => response.status(404).json({ error: "Not found" }));
  app.use((caughtError: Error & { statusCode?: number }, _request: Request, response: Response, _next: NextFunction) => {
    response.status(caughtError.statusCode ?? 502).json({ error: caughtError.message });
  });
}

