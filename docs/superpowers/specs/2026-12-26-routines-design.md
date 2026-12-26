# Routines: design

Date: 2026-12-26
Status: approved (routines don't block sites)

## Why

Habits like exercise should show up on the right days on their own, without adding a task each time.

## Compared with pixel-wizard's quests

| In the wizard | In Astro |
|---|---|
| Daily, weekdays or one-time | Any weekdays. One-time quests are already tasks |
| Optional time, with a reminder | The time is shown and sorted by. Reminders come later |
| Remembers every day a quest was done | Kept, so XP can be worked out later |
| One streak for everything | A streak per routine |
| XP, levels, achievements, parties | Later |

The two apps use different Firebase projects, so the wizard shows Astro's routines only once it is connected.

## Approaches considered

| Approach | Trade-off | Result |
|---|---|---|
| A. The days done are a list inside the routine | One read per routine gives the streak too; the list grows by about 13 bytes a day | **Picked** |
| B. One document per day | Smaller writes, but a streak needs a read per day | Rejected |
| C. Create a task every day | Unfinished tasks block sites | Rejected by Anderson |

## Design

- **Routines page:** add, edit and delete. A name, the weekdays and an optional time. Deleting asks first,
  because it also deletes the history.
- **Today:** a card with today's routines, those with a time first. Tick to finish, untick to undo.
- **Streak:** counts only the chosen weekdays. Today doesn't count against it until it is over. Shown from 2.
- **Data:** `users/{uid}/routines/{id}`, readable and writable only by its owner, with every field checked.
  Up to 4,000 days done (over 10 years).

## Not included

Ticking past days, reminders, XP, and goals with an amount ("180 minutes a week"), which belong with tracks.
