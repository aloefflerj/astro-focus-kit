# Lists, goals, quick capture and the phone: design

Date: 2026-12-26
Status: Anderson asked to go on without stopping for each design. The choices below are Claude's defaults.

## Lists

- For shopping, food and so on. They never block sites.
- `lists/{id}` has a name; `listItems/{id}` has the list, a text and whether it is ticked. Items are their
  own documents so that two phones can tick at once and the rules can check every field.
- Items keep their order when ticked. "Clear ticked" removes them. Deleting a list deletes its items.

## Goals

- `goals/{id}`: a name, a year, a next step, whether it is done, and links to projects, tracks and routines.
- The page shows what moves each goal forward: a project's next step, a track's progress, a routine's streak.
- A link to something that was deleted is ignored.
- In December a new goal is for the next year.

## Quick capture

- One box on Today saves a text to the inbox. Nothing to choose at that moment.
- On the Inbox page each text becomes a task for today, goes to a list, or is deleted. Moving it is one
  write, so it can't be lost or doubled halfway.
- The limit is 200 characters, the same as a task or a list item, so nothing is cut when it moves.

## Phone

- A web app manifest and icons, so that it opens full screen from the home screen. No offline mode.
- The menu becomes a bar at the bottom with Today, Inbox and Lists, and a Menu button for the rest.
- The week board shows one day under the other and starts at today.
