import dotenv from "dotenv";

dotenv.config();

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
};