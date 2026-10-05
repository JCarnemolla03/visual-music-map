import { config } from "./env.js";

const SCOPES = [
    "user-read-private",
    "user-top-read",
    "user-read-recently-played",
    "user-library-read",
    "playlist-read-private",
    "playlist-read-collaborative",
];

export interface SpotifyTokenResponse {
    access_token: string;
    token_type: string;
    expires_in: number;
    refresh_token?: string;
    scope: string;
}

export function getAuthorizationUrl(state: string) {
    const url = new URL("https://accounts.spotify.com/authorize");

    url.searchParams.set("client_id", config.clientId);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("redirect_uri", config.redirectUri);
    url.searchParams.set("scope", SCOPES.join(" "));
    url.searchParams.set("state", state);

    return url.toString();
}

export async function exchangeCodeForToken(code: string): Promise<SpotifyTokenResponse> {
    
    const credentials = `${config.clientId}:${config.clientSecret}`;
    const authHeader = Buffer.from(credentials).toString("base64");

    const response = await fetch("https://accounts.spotify.com/api/token", {
        method: "POST",
        headers: {
            Authorization: `Basic ${authHeader}`,
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
            grant_type: "authorization_code",
            code,
            redirect_uri: config.redirectUri,
        }),
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`Spotify token exchange failed (${response.status}): ${error}`);
    }

    return (await response.json()) as SpotifyTokenResponse;
}

export async function refreshAccessToken(refreshToken: string): Promise<SpotifyTokenResponse> {
    
    const credentials = `${config.clientId}:${config.clientSecret}`;
    const authHeader = Buffer.from(credentials).toString("base64");

    const response = await fetch(
        "https://accounts.spotify.com/api/token",
        {
            method: "POST",
            headers: {
                Authorization: `Basic ${authHeader}`,
                "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({
                grant_type: "refresh_token",
                refresh_token: refreshToken,
            }),
        }
    );

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`Spotify token refresh failed (${response.status}): ${error}`);
    }

    return (await response.json()) as SpotifyTokenResponse;
}