# A team that grows with what gets done

## Why

Finishing something should feel rewarding, with something that grows over the year. Abilities that
Swampers learn on some levels come later.

## What it does

- The **Team** page has eight Swampers: Astrowizzy, Axocat, Bearish, Climzy, Monaut, Pantuck, Saevil
  and Starik.
  One is the partner, and only that one gains experience (XP). It can change at any time.
- Everyone starts at level 5. A level needs its number cubed in total XP, up to level 100.
- XP: task 20, routine 10, the day's study target 20, goal 200. Only the first 10 tasks finished in a day
  count. A track planned per week has no target for the day, so logging any amount counts once a day.
- Undoing takes the XP back from whoever got it. Nothing else ever takes XP away.
- Nothing is earned before a partner is chosen.
- It counts from the website, from Claude and from the desktop wizard.

## Approaches

- **Only the partner gains XP** (chosen by the user): the choice matters and each Swamper has its own
  story. With the whole team gaining together, all would always be at the same level.
- **Each award is saved** (chosen): `users/{uid}/xp/{kind-id[-day]}` says who got how much, so the same
  thing never pays twice and an undo knows whom to take from. Counting from the finished tasks each time
  would need no awards, but would read everything and lose XP when a task is deleted.

## Data

- `users/{uid}/team/mine`: `partner`, `xp` earned by each, and `taskDay` with `taskCount` for the limit.
- Levels are never saved: they come from the XP, so abilities added later also reach Swampers that are
  already past their level.
- The award is saved after the tick. If only that fails, the tick stands and that XP is lost.
- `shared/src/team.ts` does it for the website and the connector, `desktop/astro_wizard/team.py` for the
  wizard.
