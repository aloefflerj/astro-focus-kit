# Visiting planets

From the World page you can visit the planet of someone else, always a random one.

## What it does

- Each fence has a switch, "Open to visitors", which is off until its owner turns it on.
- "Visit a planet" goes to a random planet that has an open fence with pictures. It is never your own, and
  "Another planet" doesn't bring the same one twice in a row when there are others.
- Visitors turn the planet and open pictures, with their note and day. They can't change anything and never see
  the name, email or account id of the owner. There is no search and no list. Visitors must be signed in.
- "Report" hides a picture from all visitors right away. Its owner still has it.

## Approaches

1. **Copies in a place of their own (chosen).** `users/…` stays closed to everyone else, as it always was, so a
   mistake in the rules for visitors can't open anything private. Costs space: a copy has up to 100 KB.
2. Letting visitors read inside `users/…`: no copies, but it shows account ids and mixes private and shared.

## How

- `planets/{planet}` has a random number, the open fences and which sheep they have: one read per visit. It
  exists only while something is open.
- `planets/{planet}/pictures/{sheep id}-{time}` has the smaller picture, its note and its day, read when a visitor
  opens it.
- `planets/{planet}/private/owner` says whose it is. Only the owner can read it, and it never changes.
  `users/{uid}/planet/mine` has the planet's id, for its owner.
- `reports/{planet}_{picture}`: while it exists, the rules refuse the picture. Anyone signed in can create one, and
  only the console can read or remove it.
- `shareWorld` compares what should be shared with what is, and fixes the difference. The World page runs it
  whenever the planet loads or changes, so something that failed is fixed the next time. A picture and its place
  in the list always change together.
- A random planet is the first one after a random number, starting over at the end.

## Limits

- A report can be used to hide good pictures. That is better than a bad one staying.
- Names of fences can't be reported. Nobody is told about a report: they are in the Firebase console.
