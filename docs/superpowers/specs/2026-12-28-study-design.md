# Study

## Why

Growing into a new role takes more than reading: you need to find out whether you understood. Study is a place
in Astro to read a short lesson, answer from memory, and see what was right and what was missing. Each person
says what they are studying for, so the subjects and lessons fit them.

It works if someone can go from "I don't know what I don't know" to a finished subject, a few short sittings at
a time, without leaving gaps they never hear about.

**Goals**

- Lessons made for one person's needs, checked with real feedback.
- What was weak comes back later.
- Finishing gives XP to the partner.
- Nothing to pay: no AI key, only the free plans.

**Not in this part:** a digest of technology news, and suggestions of courses, certifications and degrees. Each
gets its own design later. Also not here: running code, notifications, and links with goals or metrics.

**It fails if** studying becomes another list of overdue things, if XP comes without learning, or if private
information about someone's work ends up in it.

## What it does

### The path

1. **Profile.** What you are studying for, what is expected of you, what feels weak, minutes per week, and the
   language for lessons. Filled in on the page or by talking to Claude.
2. **Subjects.** Claude suggests them from the profile and adds the ones you agree to. They can also be added on
   the page.
3. **Starting check.** For each subject, up to 5 questions to find what you already know. Then either the subject
   is marked as known, or Claude plans 3 to 12 lessons for what is missing.
4. **Lessons.** Claude writes one at a time, using how the earlier ones went. Each has a reading of about 10
   minutes with its sources, then 1 to 5 questions. An answer can be text or code, or a decision to explain.
5. **Feedback.** You say "check my answers" to Claude. It replies in the chat and saves in Astro what was right,
   what was missing, and an example of a good answer when that helps.
   - With the main points right, the lesson is done.
   - Otherwise it says what to look at again, and you change your answers and try again. No limit, nothing lost.
6. **Review.** When a lesson is done but something was weak, Claude can leave one review: 1 to 3 new questions
   that show up 2 to 30 days later. A review never makes another review.
7. **Subject done** when all its planned lessons are done. Pending reviews don't hold it back.

### What you see

**Study** is a new page, in the sidebar after Tracks:

```
Study                                        [Edit profile]
Studying for: my first role leading a team · 120 min per week

To do now
  Lesson  When is a story too big?      10 min   [Open]
  Review  Estimating with ranges         3 min   [Open]
Waiting for Claude
  Lesson  Splitting by user value       Say to Claude: "Check my answers in Astro"  [Copy]

Subjects
  Sizing work             3 of 8 lessons   ███░░░░░
  Testing                 Starting check to do
  Security                Known
  [Add a subject]
```

A lesson opens on its own page: the reading, the sources, a box for each question, and **Save** and **Ready to
check**. Questions about code get a box with fixed-width letters. Under the boxes: "Use invented examples. Don't
write private information about your work." The feedback appears above the answers.

- With no profile, the page explains Study in two sentences, with the form and a sentence to copy for Claude.
- **Next to write:** when a subject has a planned lesson and none open, its card shows "Say to Claude: Write my
  next lesson".
- **Today** gets a Study card with the lessons and reviews that can be done now. It doesn't appear for people who
  have nothing there. It never says "late", and nothing in Study blocks sites.
- Reviews appear from their day on, and wait without a deadline.
- A finished lesson can be read but not changed.
- A subject can be renamed or deleted, with its lessons, after a confirmation. XP already earned stays.

### XP

| Finished | XP |
|---|---|
| Lesson | 20 |
| Review | 20 |
| Subject, with all its planned lessons | 200 |

- Only Claude's check finishes something. Each pays once. The last lesson pays for itself and for the subject.
- Starting checks and subjects marked as known pay nothing.
- As with everything else, nothing is earned before a partner is chosen.

### Private information

Study keeps what the person says about their own plans, and nothing about their employer or clients.

- Claude's instructions say: never save names, code, tickets, data or internal details of a company or its clients;
  use invented companies and products; if an answer has such details, tell the user and don't repeat them in the
  feedback. This holds even when Claude can see that information through other tools.
- Astro can't recognize such information in what someone types, so the page asks too.
- Everything is under `users/{uid}`, which only that person can read. Nobody's profile or lessons go in this
  repository: tests and made-up data use invented ones.

## Approaches

**Where it lives**

- **In Astro (chosen):** the sign-in, the connector, XP and Today are already here.
- A separate system, joined later: free to be different, but all of that would be built twice.

**Who checks the answers**

- **Claude, in a chat, saving in Astro (chosen by the user):** free, and the user can discuss the feedback. It
  takes one more step.
- An AI key used by the page: instant, but every answer costs money and the key needs a server to guard it.
- Comparing with a model answer yourself: free and instant, but it is easy to be too kind to yourself.

**How a lesson is saved**

- **In two documents (chosen):** a small one for lists and a large one with the texts. Lists stay light, which
  matters in the connector: it has 10 ms of processor time per request.
- In one document: simpler, but every list would carry every reading.

## Data

All under `users/{uid}`. Days are local `YYYY-MM-DD` text.

| Path | Fields |
|---|---|
| `study/mine` | `role` (1–200), `expectations` (0–3000), `gaps` (0–3000), `weekMinutes` (int, 10–3000), `language` (1–40) |
| `studySubjects/{id}` | `name` (1–100), `why` (0–500), `status` (`new`, `learning`, `known`, `done`), `plan` (list of up to 12 lesson titles), `createdAt` |
| `studyLessons/{id}` | `subjectId`, `kind` (`check`, `lesson`, `review`), `title` (1–150), `minutes` (int, 1–60), `step` (place in `plan` from 0, or null), `status` (`todo`, `waiting`, `done`), `openDay`, `doneDay` (or null), `createdAt` |
| `studySheets/{same id}` | `reading` (0–20000), `sources` (up to 5 of `title`, `url`), `questions` (1–5 of `ask` up to 2000, `code` bool), `answers` (as many texts as questions, up to 10000 each), `answeredAt` (or null), `feedback` (null, or `right`, `missing`, `example`, each 0–4000) |

- A `todo` lesson that has feedback is one to try again.
- A subject's progress is counted from its lessons, not saved.
- Both documents of a lesson are always saved together, all or nothing.
- Rules check every field. They can't loop over a list, so the entries of `sources`, `questions` and `answers` are
  checked one by one up to 5, and each title in `plan` up to 12. If that goes over the limit of expressions in
  rules, check only the size of `plan`.
- `xp/` accepts three more kinds in its ids: `lesson`, `review` and `subject`. The amounts 20 and 200 already exist.

### Changes of status

| When | Lesson | Subject |
|---|---|---|
| Claude adds a starting check | `todo` | stays `new` |
| The user presses Ready to check (all boxes filled) | `waiting`, sets `answeredAt` | |
| The user changes an answer while waiting | back to `todo` | |
| Claude passes it | `done`, sets `doneDay` | a check: `known` or `learning`. The last planned lesson: `done` |
| Claude doesn't pass a lesson or review | `todo`, with feedback | |
| Claude plans a subject marked as known | | `learning` |

A starting check always ends as `done`: there is nothing to fail.

## Claude's tools

New tools in `connector/src/tools.ts`, in the style of the others. None deletes anything.

| Tool | What it does |
|---|---|
| `read_study` | Without an id: profile, subjects with plans and progress, and lessons that aren't done, without texts. With `lesson_id`: everything in that lesson |
| `set_study_profile` | Creates or changes the profile. Fields left out stay |
| `add_study_subject` | Adds a subject, unless one with the same name exists |
| `plan_study_subject` | Sets the 3 to 12 lesson titles of a `learning` subject, or of a `known` one the user wants to study anyway, which becomes `learning`. Lessons already written keep their place and title, and at least one step must be left to do |
| `add_study_lesson` | Adds a starting check, or the lesson for the next step of the plan. Refuses if that subject already has a check or lesson that isn't done; a review doesn't count |
| `give_study_feedback` | For a `waiting` lesson: `passed`, `right`, `missing`, `example`, and `answered_at` as it was read. For a check, `known` instead of `passed`. Optionally a review, with its day and questions. Gives the XP and returns it |

- `give_study_feedback` refuses when `answered_at` isn't the current one: the answers changed after Claude read them.
- Status, feedback and the new review are saved in one transaction. XP comes after, as with everything else in
  Astro: if only that fails, the lesson stays done and that XP is lost.
- The server's instructions gain a short part on Study: the path above, questions that ask for reasoning and
  decisions instead of definitions, pass on the main points and not on wording, be honest about what is missing,
  only cite sources it has opened, and the rule on private information. Lessons use the profile's language.

## Code

- `shared/src/study.ts` has the types and all Firestore access, exported as `@afk/shared/study` and **not** from
  `index.ts` or `types.ts`. It goes in the excluded list of `scripts/extension-changed.mjs`. This way, Study doesn't
  send the extension to the store again.
- `shared/src/team.ts` gets the three kinds. The wizard's `team.py` doesn't change, because it doesn't tick them.
- `web/`: pages at `/study` and `/study/:lessonId`, `services/study`, and components in `components/Study`.
- Readings are Markdown, shown with `react-markdown`, without raw HTML or images. Links open in a new tab, and only
  `https` ones work.
- Answers are saved with Save or Ready to check, not on every key. Until then, what is typed is kept in this browser,
  so that closing the page or a save that fails loses nothing. The router in use can't ask before leaving a page.
- **Reads:** Today reads only the lessons with status `todo`. Opening a lesson reads two documents. No listeners.

## Tests

- **Rules:** each collection accepts a good document, refuses each bad or extra field, and refuses other people.
- **Data, with the emulator:** every change of status in the table, try again, a review that appears on its day,
  the last lesson finishing the subject, and XP paid only once.
- **Connector:** each tool, the refusals above, and the processor time of a cold start with the new tools, which
  must stay under 10 ms.
- **Web:** Ready to check needs every box, waiting and feedback are shown, a finished lesson can't be changed, and
  a Markdown reading can't run scripts.
- **By hand, before the pull request:** the whole path once with the emulators, on a desktop and a phone size.

After it is live, Claude may need the connector to be refreshed or connected again before it sees the new tools.

## Left to the builder

The look of the pages within Astro's style, the exact texts, how components are split, and the tools' wording.
