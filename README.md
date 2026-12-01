# Visual Music Map

A tool allowing users to visualize their music taste by connecting their Spotify account.

## Last.fm genre enrichment

Create a Last.fm API key from the [Last.fm API account page](https://www.last.fm/api/account/create), then add it to the project-root `.env` file:

```env
LASTFM_API_KEY=your_lastfm_api_key
```

The key is used only by the server. Restart the server after adding it. The app looks up tags for the most frequent artists and each loaded track, caches successful results for 24 hours, and continues to show the Spotify track map if Last.fm is unavailable. Lookups are limited to four concurrent requests.
