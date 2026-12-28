# Google Calendar and notifications

See your calendar next to your tasks, and be reminded with Astro closed. Two parts, each with its own pull request.

## Part 1: calendar

- Settings has "Google Calendar": connect once, choose which calendars to show (up to 10), disconnect.
- Today has a Calendar panel and Week shows the events of each day. Both appear only once connected.
- Read only. Events never block sites, and they are not copied to Firestore.

## Part 2: notifications

Turned on separately on each device. Each kind can be turned off:

| Reminder | When | At first |
|---|---|---|
| Your day: events, tasks and routines | 08:00, or another time | On |
| A routine that isn't ticked | At its time | On |
| Tasks still open | 20:00, or another time | On |
| An event is about to start | 10 minutes before | Off: Google already does it |

"Hide details" leaves names out, for the lock screen.

## Approaches

1. **The Cloudflare server that already connects Claude (chosen).** One consent, and reminders with Astro closed.
2. Only the browser: no server, but Google's access ends after an hour and nothing arrives with Astro closed.
3. The calendar's private link: no setup at Google, but whoever has the link reads the calendar.

## How

- Each person has a Durable Object, which has its own storage and its own alarm, both in the free plan. Nothing
  runs for people who didn't connect anything.
- The web app calls the server with the Firebase ID token of the person, and the server asks Firebase whose it
  is. Only Astro's website may call it.
- Google sends the person back to Astro's own page with a code. The page checks that it started this itself (a random
  `state` in this tab), so nobody can connect their calendar to someone else's account, and the server trades
  the code for access with its secret.
- The access is encrypted with a key made from that secret, which is not in the storage. Disconnecting revokes
  it at Google and deletes it. When Google ends it, Astro says so.
- The scopes only allow reading events and the list of calendars.
