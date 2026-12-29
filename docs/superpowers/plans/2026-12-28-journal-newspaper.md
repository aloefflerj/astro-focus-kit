# Journal newspaper Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** the Journal page becomes a weekly newspaper: your week, and a few tech headlines.

**Architecture:** a Durable Object shared by everyone reads 18 public sources at most once an hour and answers
`GET /api/news`. The site calculates the week from what it already reads, in pure functions, and draws both.

**Spec:** `docs/superpowers/specs/2026-12-28-journal-newspaper-design.md`

## Global Constraints

- Free plans: assume 10 ms of CPU and at most 50 requests per request.
- Text from outside is plain, at most 160 characters (200 for posts); links are `https` only.
- At most 5 per column, 2 per source, 14 days old.
- Weeks start on Sunday. No new Firestore fields or rules. The extension isn't resubmitted.

## Review Focus

1. A source answers with something broken, huge or slow: the others are still shown, and its last news stay.
2. A title has tags, codes such as `&amp;amp;`, quotes or line breaks: it is read as a plain title everywhere.
3. The week crosses a year, or the address has a day that isn't real or is in the future.
4. The news fail or never answer: your week is complete and says nothing alarming.
5. No partner, no lessons, no tasks: the page still makes sense.

## Task 1: the server

**Files:** create `shared/src/news.ts`, `connector/src/newsSources.ts`, `newsReader.ts`, `newsKeeper.ts`, `news.ts`
and tests; change `connector/src/{api,env,index}.ts`, `connector/wrangler.jsonc`, `shared/package.json`,
`scripts/extension-changed.mjs`.

**Produces:** `NewsItem { title, url, source, at }`, `News { readAt: number | null, columns: Record<Column, NewsItem[]> }`,
`parseNews(format, text): Omit<NewsItem, 'source'>[]`, `NewsKeeper.latest(): Promise<News>`.

- [ ] Tests for RSS, Atom, Hacker News and Bluesky samples, plain titles, refused links, limits, one reading an hour,
      one reading for several people, a broken or slow source; watch them fail; implement; commit.

## Task 2: the week

**Files:** create `web/src/services/journal/week.ts` and its test; export `weekStart` and `routinesKept` from `metrics.ts`.

**Produces:** `weekFrom(param: string | null, today: string): string`, `journalWeek(data, start, today): JournalWeek`.

- [ ] Tests for each rule in the design's "Your week"; watch them fail; implement; commit.

## Task 3: the page

**Files:** rewrite `web/src/pages/JournalPage/JournalPage.tsx` with a test; create `web/src/components/Journal/{YourWeek,World}.tsx`,
`Journal.module.scss`, `web/src/services/news/newsApi.ts`; delete `web/src/components/Timeline/` and
`web/src/common/utils/getWeekTitle.ts`; change `README.md`, `web/public/privacy.html`.

- [ ] Tests for the page, the arrows, the news, "Study this" and each failure; watch them fail; implement; commit.

## Task 4: check

- [ ] All checks, production builds in a temporary folder, by hand on computer and phone sizes with real sources,
      the server's CPU time, a review of the whole change, one fix pass, the pull request.
