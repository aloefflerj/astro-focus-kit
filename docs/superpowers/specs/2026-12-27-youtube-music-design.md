# Only music on YouTube while blocking

**Why:** YouTube is a listed site, but music on youtube.com helps to focus.

## What it does

A switch in the extension's popup, "Allow music on YouTube", off by default and kept per Chrome. When it is
on **and YouTube would be blocked now** (unfinished tasks or focus time):

- youtube.com opens, and every list (home, search, recommendations, channels, playlists) shows only videos in
  YouTube's Music category. A playlist's card follows its first video. Shorts are hidden and blocked.
- In a playlist, videos that aren't music are skipped. When no music follows, it goes to the home page.
- When a video follows another by itself and isn't music, a recommended music video plays instead.
- Opening a video that isn't music directly goes to the block page. So does one that can't be checked.
- YouTube Music (music.youtube.com) is allowed.

When nothing is blocked, YouTube is as usual.

## How

- Categories come from the YouTube Data API (`videos.list`), 50 videos per request and remembered until
  Chrome closes. The free quota is 10,000 requests a day for everyone together; past it, videos count as
  not checked. The key is public, inside the extension, so it only works for this API.
- The worker decides as before. Instead of sending a YouTube tab to the block page, it puts `youtube.js` in
  it, which hides, skips and blocks. If that fails, the tab is blocked.
- Lists that find almost no music stop loading more after 200 hidden videos, to save the quota.
- New permissions: `scripting` (no warning) and an optional one for www.youtube.com, asked for by the switch,
  so nobody's extension is turned off by the update.

## Approaches

- **YouTube Data API (chosen):** official, and one small request covers a whole page.
- Reading each video's page: no key, but over 1 MB per video, dozens per page.
- Guessing from titles or channels: no requests, but often wrong.
