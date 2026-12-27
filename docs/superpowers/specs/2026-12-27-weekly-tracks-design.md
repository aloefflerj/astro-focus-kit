# Weekly targets on tracks

**Why:** some things fit a week better than a day: 10 drawings a week, on whichever days there is time.

- A track is planned per day (as today) or per week, with an amount the user chooses.
- Weeks go from Monday to Sunday. What is missing isn't carried over: the next week asks for the same
  amount again, or for what is left when that is less.
- Today shows "This week, drawings: 3 of 10", and "Done for this week" after that. The box to log suggests 1.
- The track says by when it ends at this pace. When that is in a week after the due date, it also says how
  much a week would be needed. This counts on meeting this week's target.
- The wizard shows the same words, from the same test cases.

**Data:** two more optional fields in a track. `weekTarget` is the amount, or null when it is planned per
day. `weekAmount` is what was logged in the week of `logDay`; without it, only `logAmount` counts.

## Approaches

- **An amount the user chooses (chosen):** it is what was asked for, and it doesn't move by itself.
- Splitting what is left over the weeks: it would change every week, like the daily share does.
- Two study days a week: works without changes, but only on fixed days.
