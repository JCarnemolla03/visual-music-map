import { config } from "./env.js";

const SCOPES = [
    "user-read-private",
    "user-top-read"
];

let variable = config;

export function getAuthorizationUrl() {
    // TODO:
    // Build a URL pointing to
    // https://accounts.spotify.com/authorize

    // Include:
    // client_id
    // response_type=code
    // redirect_uri
    // scope
    // state (optional but recommended)

    return "...";
}

export async function exchangeCodeForToken(code: string) {
    // TODO:
    // POST to
    // https://accounts.spotify.com/api/token

    // Body:
    // grant_type=authorization_code
    // code
    // redirect_uri

    // Authorization:
    // Basic base64(clientId:clientSecret)

    // Return JSON response
}

export async function refreshAccessToken(refreshToken: string) {
    // TODO:
    // POST to /api/token

    // grant_type=refresh_token

    // return new access token
}