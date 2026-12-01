# Visual Music Map

A tool allowing users to visualize their music taste by connecting their Spotify account.

> **Development Status:** This project is currently under development and is intended for local use. It is not yet production-ready or configured for public deployment. Setup instructions are provided for local development and testing only.

## Environment Configuration

The project uses environment variables to configure Spotify authentication, Last.fm genre enrichment, and local server settings.

Create a `.env` file in the project root and populate it with the following:

```env
SPOTIFY_CLIENT_ID=your_spotify_client_id
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret
SPOTIFY_REDIRECT_URI=http://127.0.0.1:3000/api/auth/callback

# Alternative redirect URI (if using localhost instead)
# SPOTIFY_REDIRECT_URI=http://localhost:3000/api/auth/callback

FRONTEND_URL=http://127.0.0.1:5173
PORT=3000

LASTFM_API_KEY=your_lastfm_api_key
```

### API Credentials

- **Spotify:** Create an application through the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard/) to obtain your client ID and client secret.
- **Last.fm:** Generate an API key through the [Last.fm API account page](https://www.last.fm/api/account/create).

The Spotify redirect URI configured in your Spotify Developer Dashboard must exactly match the `SPOTIFY_REDIRECT_URI` specified in your `.env` file.

Keep your API credentials private. Never commit your `.env` file or expose your Spotify client secret in frontend code.

## Running Locally

The project consists of two separate applications: a frontend client and a backend server. Both must be running simultaneously.

**1. Start the backend server**

Open a terminal in the project root and navigate to the `server` directory:

```bash
cd server
npm install
npm start
```

**2. Start the frontend client**

Open a second terminal in the project root and navigate to the `client` directory:

```bash
cd client
npm install
npm run dev
```

Once both applications are running, open the frontend in your browser:

http://127.0.0.1:5173

Make sure the environment variables are configured before starting the applications.

## Last.fm Genre Enrichment

The Last.fm API key is used exclusively by the server to retrieve genre and tag information for artists and tracks.

The application:
- Looks up tags for the most frequent artists and each loaded track.
- Caches successful results for 24 hours.
- Limits concurrent requests to four.
- Continues displaying the Spotify track map if Last.fm is unavailable.

Restart the server after modifying environment variables.

## Deployment Status

This project is currently configured for local development and testing.

It is **not deployment-ready**. Before deploying publicly, additional work is required, including:

- Production environment configuration and secure secret management.
- Updating Spotify OAuth redirect URIs and frontend/backend URLs.
- Configuring production hosting and HTTPS.
- Reviewing authentication, session management, and security.
- Testing the application in a production environment.

Until these steps are completed, the application should be run locally rather than deployed as a public service.
