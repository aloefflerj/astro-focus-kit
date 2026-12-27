# Claude connector

**Why:** to add things the moment they come to mind, by telling Claude: "quero adicionar leite à lista de
compras". Mostly from the phone, without opening Astro.

## What it does

- **Adds:** list items, lists, tasks, inbox notes, routines, tracks and goals.
- **Updates:** checks off list items, tasks, routines and goals, and logs progress on tracks.
- **Reads:** today, and everything above plus projects.
- When a list doesn't exist, Claude asks before creating it. An item that is already on the list isn't added
  twice; one that was checked off comes back.
- **Not possible:** deleting, changing blocked sites, starting a break or focus time, and opening projects on
  a computer. A misunderstanding can't erase anything or unblock a site directly.

## Approaches

- **Cloudflare Worker on the free plan (chosen):** works on the phone. Past 100,000 requests a day it stops
  until the next day and never charges.
- Cloud Functions: everything in one place, but needs Firebase's Blaze plan for the whole project, where a
  bug or a stranger could cause a charge.
- A program on the computer: no new account, but nothing from the phone.

## Sign-in

1. Claude opens the Worker's `/authorize`, which sends the browser to Astro's `/connect-claude`.
2. There the user, already signed in to Astro, sees which account it is and clicks to allow it.
3. The page sends the Firebase sign-in to the Worker in a form, never in an address. The Worker checks it
   and gives Claude its own key.

- Codes only go back to Claude's addresses, or to this computer for Claude Code. Others are refused.
- The Worker keeps the sign-in encrypted with Claude's key, which it doesn't keep: what is stored can't be read
  on its own. It expires after 90 days without use.
- Every request to Firestore is made as the user, so the same rules apply and it reaches only their data.
- `/connect-claude` also disconnects Claude, which deletes what the Worker keeps.
- The page also sends the time zone, because "today" is a local day.

## How

`connector/` is a new workspace. It uses Cloudflare's OAuth library and the functions in `shared/`, so that
nothing about the data is written twice.

The free plan allows 10 ms of processor time per request. With the official MCP SDK and Firebase's library, a
Worker that had just started took about 30 ms, so two small files do their part: `mcp.ts` answers the protocol
(the official client tests it) and `firestoreLite.ts` stands in for `firebase/firestore/lite`. Now it is about
5 ms, and 1 ms after that.
