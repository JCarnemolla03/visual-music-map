export interface SpotifyImage {
    url: string;
    height: number | null;
    width: number | null;
}

export interface SpotifyExternalUrls {
    spotify: string;
}

export interface SpotifyArtist {
    id: string;
    name: string;
    genres: string[];
    popularity: number;
    images: SpotifyImage[];
    external_urls: SpotifyExternalUrls;
    href: string;
    type: "artist";
    uri: string;
}

export interface SpotifyUser {
    id: string;
    display_name: string | null;
    email?: string;
    images: SpotifyImage[];
    external_urls: SpotifyExternalUrls;
}

export interface SpotifyAlbum {
    id: string;
    album_type: string;
    artists: SpotifyArtist[];
    images: SpotifyImage[];
    name: string;
    release_date: string;
    release_date_precision: string;
    total_tracks: number;
    external_urls: SpotifyExternalUrls;
    href: string;
    type: "album";
    uri: string;
}

export interface SpotifyTrack {
    id: string;
    album: SpotifyAlbum;
    artists: SpotifyArtist[];
    name: string;
    duration_ms: number;
    explicit: boolean;
    popularity: number;
    track_number: number;
    external_urls: SpotifyExternalUrls;
    href: string;
    type: "track";
    uri: string;
}

export interface SpotifyPaging<T> {
    items: T[];
    total: number;
    limit: number;
    offset: number;
    next: string | null;
    previous: string | null;
}

export type SpotifyTopTracksResponse = SpotifyPaging<SpotifyTrack>;
export type SpotifyTopArtistsResponse = SpotifyPaging<SpotifyArtist>;

export interface SpotifyRecentlyPlayedItem {
    track: SpotifyTrack;
    played_at: string;
    context: {
        type: string;
        href: string;
        external_urls: SpotifyExternalUrls;
        uri: string;
    } | null;
}

export interface SpotifyRecentlyPlayedResponse {
    items: SpotifyRecentlyPlayedItem[];
    limit: number;
    next: string | null;
    cursors: {
        after: string;
        before?: string;
    };
}

export interface SpotifySavedTrack {
    added_at: string;
    track: SpotifyTrack;
}

export type SpotifySavedTracksResponse = SpotifyPaging<SpotifySavedTrack>;

export interface SpotifyAudioFeatures {
    id: string;
    acousticness: number;
    danceability: number;
    duration_ms: number;
    energy: number;
    instrumentalness: number;
    key: number;
    liveness: number;
    loudness: number;
    mode: number;
    speechiness: number;
    tempo: number;
    time_signature: number;
    valence: number;
    analysis_url: string;
    track_href: string;
    type: "audio_features";
    uri: string;
}

export interface SpotifyAudioFeaturesResponse {
    audio_features: (SpotifyAudioFeatures | null)[];
}

export interface SpotifyAudioAnalysisSection {
    start: number;
    duration: number;
    confidence: number;
}

export interface SpotifyAudioAnalysis {
    meta: Record<string, unknown>;
    track: Record<string, unknown>;
    bars: SpotifyAudioAnalysisSection[];
    beats: SpotifyAudioAnalysisSection[];
    tatums: SpotifyAudioAnalysisSection[];
    sections: SpotifyAudioAnalysisSection[];
    segments: Array<SpotifyAudioAnalysisSection & {
        loudness_start: number;
        pitches: number[];
        timbre: number[];
    }>;
}

export interface SpotifyPlaylistOwner {
    id: string;
    display_name: string | null;
    external_urls: SpotifyExternalUrls;
}

export interface SpotifyPlaylistTrackItem {
    added_at: string | null;
    added_by: SpotifyUser | null;
    is_local: boolean;
    track: SpotifyTrack | null;
}

export interface SpotifyPlaylist {
    id: string;
    name: string;
    description: string | null;
    public: boolean | null;
    collaborative: boolean;
    owner: SpotifyPlaylistOwner;
    images: SpotifyImage[];
    tracks: SpotifyPaging<SpotifyPlaylistTrackItem>;
    external_urls: SpotifyExternalUrls;
    href: string;
    type: "playlist";
    uri: string;
}

export type SpotifyPlaylistsResponse = SpotifyPaging<SpotifyPlaylist>;
export type SpotifyPlaylistTracksResponse = SpotifyPaging<SpotifyPlaylistTrackItem>;