import dotenv from "dotenv";
import { resolve } from "node:path";

dotenv.config({ path: resolve(process.cwd(), "../.env") });

function getEnv(name: string): string {
    const value = process.env[name];

    if (!value) {
        throw new Error(`Missing required environment variable: ${name}`);
    }

    return value;
}

export const config = {
    clientId: getEnv("SPOTIFY_CLIENT_ID"),
    clientSecret: getEnv("SPOTIFY_CLIENT_SECRET"),
    redirectUri: getEnv("SPOTIFY_REDIRECT_URI"),
    frontendUrl: process.env.FRONTEND_URL ?? "http://localhost:5173",
    lastFmApiKey: process.env.LASTFM_API_KEY?.trim(),
};