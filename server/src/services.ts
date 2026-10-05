import {
    SpotifyArtist,
    SpotifyAudioAnalysis,
    SpotifyAudioFeaturesResponse,
    SpotifyPlaylist,
    SpotifyPlaylistTracksResponse,
    SpotifyPlaylistsResponse,
    SpotifyRecentlyPlayedResponse,
    SpotifySavedTracksResponse,
    SpotifyTopArtistsResponse,
    SpotifyTopTracksResponse,
    SpotifyUser,
} from "./types/spotify.js";


async function spotifyFetch<T>(
    endpoint: string,
    accessToken: string
): Promise<T> {
    const response = await fetch(`https://api.spotify.com/v1${endpoint}`, {
        headers: {
            Authorization: `Bearer ${accessToken}`,
        },
    });

    if (!response.ok) {
        const error = await response.text();

        throw new Error(
            `Spotify API request failed (${response.status}): ${error}`
        );
    }

    return (await response.json()) as T;
}

// User
export async function getCurrentUser(
    accessToken: string
) {
    return spotifyFetch<SpotifyUser>("/me", accessToken);
}

// Tracks
export async function getTopTracks(
    accessToken: string,
    timeRange?: "short_term" | "medium_term" | "long_term"
) {
    const query = timeRange ? `?time_range=${timeRange}` : "";

    return spotifyFetch<SpotifyTopTracksResponse>(`/me/top/tracks${query}`, accessToken);
}

export async function getRecentlyPlayed(
    accessToken: string
) {
    return spotifyFetch<SpotifyRecentlyPlayedResponse>("/me/player/recently-played", accessToken);
}

export async function getSavedTracks(
    accessToken: string
) {
    return spotifyFetch<SpotifySavedTracksResponse>("/me/tracks", accessToken);
}

// Audio Analysis
export async function getAudioFeatures(
    accessToken: string,
    trackIds: string[]
) {
    const ids = encodeURIComponent(trackIds.join(","));

    return spotifyFetch<SpotifyAudioFeaturesResponse>(`/audio-features?ids=${ids}`, accessToken);
}

export async function getAudioAnalysis(
    accessToken: string,
    trackId: string
) {
    return spotifyFetch<SpotifyAudioAnalysis>(`/audio-analysis/${encodeURIComponent(trackId)}`, accessToken);
}

// Artists
export async function getTopArtists(
    accessToken: string
) {
    return spotifyFetch<SpotifyTopArtistsResponse>("/me/top/artists", accessToken);
}

export async function getArtist(
    accessToken: string,
    artistId: string
) {
    return spotifyFetch<SpotifyArtist>(`/artists/${encodeURIComponent(artistId)}`, accessToken);
}

// Playlists
export async function getCurrentUserPlaylists(
    accessToken: string
) {
    return spotifyFetch<SpotifyPlaylistsResponse>("/me/playlists", accessToken);
}

export async function getPlaylist(
    accessToken: string,
    playlistId: string
) {
    return spotifyFetch<SpotifyPlaylist>(`/playlists/${encodeURIComponent(playlistId)}`, accessToken);
}

export async function getPlaylistTracks(
    accessToken: string,
    playlistId: string
) {
    return spotifyFetch<SpotifyPlaylistTracksResponse>(
        `/playlists/${encodeURIComponent(playlistId)}/tracks`,
        accessToken
    );
}