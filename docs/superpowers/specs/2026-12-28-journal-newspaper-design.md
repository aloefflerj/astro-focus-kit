# The Journal as a weekly newspaper

## Why

The Journal page has two timelines, with how many tasks and reasons each week had. There is little to read
and nothing to come back for. News about AI, tech and security are also missing: they are part of what
people study for, and there is no place for them in Astro.

One page answers both: a newspaper with your week on top and the world below.

## Goals

- Opening the Journal tells, in a few seconds, how the week went, with the things themselves and not only counts.
- Past weeks can be read the same way.
- A few headlines a day, with nothing to ask or set up.
- A headline can become something to study.
- It stays free and adds almost no reads.

## Not in this version

- News chosen for your goals, with why they matter. It would need Claude and can come later.
- Twitter/X: reading it costs money.
- Choosing your own sources or people.
- Old news. Only what is current is shown.
- Writing your own text about the week.

**It must not become a new way to procrastinate**: a few headlines per column, no pictures, no endless
list, no counters of what is new.

## The page

```
             THE ASTRO TIMES
  ‹   27 December – 2 January   ›     This week

  [Swamper]  12 tasks done and 2 lessons passed
             3 more tasks than the week before.

  FINISHED               LEARNED
  Mon  Task, task        Lesson passed
  Tue  Task              Review passed
                         ROUTINES
  STILL OPEN             85% kept
  Task                   GAVE IN 3 TIMES
                         "tired" · site.example

  THE WORLD                           read at 21:00
  AI          Tech         Security     People
  Headline    Headline     Headline     Post
  OpenAI, 2h  InfoQ, 1h    Krebs, 5h    Name, 3h
  Study this  Study this   Study this
```

### Your week

- Weeks start on Sunday, as in Week and Metrics. The address keeps the week (`/journal?week=2026-12-27`), so
  the browser's back button works. Any other day shows its week; a day that isn't real, or a future one,
  shows this week.
- **The headline** is written by rules, from what there is most to tell: tasks and lessons done, then
  routines. A week with nothing says so kindly ("A quiet week"). Below it, one line compares the tasks with
  the week before. For the current week, it compares the same days.
- The partner from Team is the reporter, beside the headline. Without a partner, there is no picture.
- **Finished**: tasks per day, by title. More than 8 on a day are "and 4 more".
- **Still open**: unfinished tasks of that week, only for weeks that ended and up to today in this one.
- **Learned**: lessons, reviews and checks done that week, linked to them. Hidden when there are none.
- **Routines**: how many were kept, by the same rules as Metrics.
- **Gave in**: the reasons written, with the site. Hidden when there are none.
- Calendar events ticked that week count as finished.
- Tracks and goals aren't here: Astro doesn't save on which days they moved.

### The world

- Only in the current week. Four columns: **AI**, **Tech**, **Security** and **People**, with up to 5 each,
  newest first, at most 2 from one source (1 from each person), and nothing older than 14 days.
- Each shows its title, source and age, and opens in a new tab. A post shows its first 200 characters.
- **Study this** shows a sentence to copy for Claude: `Help me study this in Astro: "title" (link)`.
- If a source doesn't answer, the others are shown. If none do, or there is no server, the part says that the
  news couldn't be loaded, and your week isn't affected.
- On a phone the columns are one below the other.

## Sources

All were tried on 28 December 2026 and are free to read without an account.

| Column | Sources |
|---|---|
| AI | OpenAI, Hugging Face, Google AI, Simon Willison |
| Tech | Hacker News (front page), InfoQ, GitHub changelog |
| Security | The Hacker News, BleepingComputer, Krebs on Security, Schneier on Security |
| People | On Bluesky: Martin Fowler, Armin Ronacher, Simon Willison, Troy Hunt, Ethan Mollick, antirez, Jason Gorman. Only their own posts, no replies or very short ones |

They are a list in one file, easy to change. Twitter/X charges for each post read, and Anthropic has no
feed.

## How the news arrive

- `GET /api/news` on the connector, for whoever is signed in, as the other routes there.
- One Durable Object, the same for everyone, keeps the last news. When they are over an hour old, the next
  person to open the page makes it read the sources again. Several people at once cause one reading.
- If a reading fails, that source's last news stay.
- **Limits**: 18 requests of the 50 allowed per request. The free plan may allow only 10 ms of work, so only
  the start of each feed is read (48 KB; OpenAI's whole feed is 900 KB) and searched with simple patterns.
  With the real feeds, reading all 18 took about 9 ms on a fresh start and 3 ms after that, on a computer. A
  source has 8 seconds to answer.
- Nothing about the person is sent to the sources.
- Nothing goes to Firestore, so there are no new rules and no reads or writes from the quota.

**What comes from outside isn't trusted.** Titles become plain text, without tags or control characters,
cut at 160 characters. Only `https` links are kept, and they open without telling where from. In "Study
this", quotes and line breaks are removed from the title, so that it stays a title for Claude.

## Data that is read

Tasks only of the two weeks (`listTasksBetween`, today it reads all of them), and reasons, routines, lessons,
ticked events and the team as other pages do, kept for 5 minutes. No new fields.

The privacy page gets a line: opening a headline takes you to another site.

## Approaches considered

1. **Astro's server reads the sources** (chosen): always there, free, the same for everyone. Headlines only.
2. **Claude picks the news** for your goals, and says why. Better chosen, but only when asked or scheduled.
3. **A separate News page**: the Journal stays only about you, but it is one more page to remember.

## What changes

- `connector/`: the news object with its migration, the reader, the list of sources, one route.
- `shared/src/news.ts`: the types, left out of what counts as an extension change, so it isn't submitted again.
- `web/`: the page and its parts, and the week's calculations with their tests. The two old timelines
  (`components/Timeline`) and `getWeekTitle` are deleted, since nothing else uses them.
- `README.md` and `web/public/privacy.html`.

## How we know it works

- Tests for each rule of the week: empty week, this week against past ones, the change of year, a day that isn't real.
- Tests for the reader with saved samples of each format, a broken feed, a slow source, a dangerous title or link.
- Tried by hand with the emulators, on computer and phone sizes, and once with the real sources.
- The time the server takes is measured and written in the pull request.
