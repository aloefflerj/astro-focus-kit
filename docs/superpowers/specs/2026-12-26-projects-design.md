# Projects: design

Date: 2026-12-26
Status: approved (next step as a note)

## Why

Sit down and start working without having to remember where you stopped in each project.

## Approaches considered

| Approach | Trade-off | Result |
|---|---|---|
| A. The next step is a note on the project, with a button that adds it to today's tasks | One more click to plan it | **Approved by Anderson** |
| B. Every next step is a task | Unfinished tasks for today block sites, so each project would add to the block | Rejected |

## Design

- **Projects page:** add, edit and delete projects. Each has a name, a next step, the last thing done, and
  optional repo and Notion links.
- **Step done** asks "What's next?". The finished step becomes "Last time" and the answer, which can be
  empty, becomes the next step.
- **Add to today** creates a normal task named "project: next step". Ticking that task doesn't change the
  project.
- **Today:** a "Pick up where you left off" card with the project updated most recently, its links, the
  same two buttons and a link to all projects.
- **Data:** `users/{uid}/projects/{id}`, readable and writable only by its owner, with every field checked.

## Details settled while writing this

- Name up to 60 characters, steps up to 130, so the task title always fits in its limit of 200.
- Links must start with `https://`. Nothing else is stored, so a link can never run a script.
- "Step done" saves the step that was on screen, so pressing it twice can't lose a step.
- While today already has a task with that title, the button says "Added to today" and is disabled.
- With no next step, "Step done" becomes "Set next step" and "Last time" is kept.

## Not included

"Open on Windows" and app lists (they need the desktop wizard), XP, and archiving projects.
