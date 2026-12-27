# Monthly routines and percentages on goals

**Why:** rent, bills and a monthly date come back once a month, but routines only know weekdays. Goals
say how far their tracks are, but not as a percentage.

## Monthly routines

- A routine comes back on weekdays (as today) or once a month, from a day between 1 and 31. In a shorter
  month, 31 means its last day.
- It shows on Today from that day until it is ticked, even if the next month has started. The turn ends
  when the next one begins. On the day it is ticked it stays there, ticked.
- A new one waits for its next day: adding "day 5" on the 26th shows nothing until the 5th.
- The streak counts months. It never blocks sites.
- The wizard follows the same rules. With a time, he speaks up every day at that time until it is ticked.

**Data:** one more optional field in a routine, `monthly: { day, from } | null`, where `from` is the day it
became monthly. `days` keeps all seven weekdays. Older routines don't have the field.

## Percentages on goals

- Each track and monthly routine of a goal shows its own bar and percentage. A monthly routine counts the
  turns done out of those in the goal's year.
- Percentages round down, so 100% always means finished.
- A track counted in `%` out of 100 shows only "35%".

## Approaches

- **One optional field on routines (chosen):** Today, goals and the wizard already use routines.
- A separate "reminders" collection: another page and another read for almost the same thing.
- One percentage for the whole goal: visiting 3 apartments out of 12 isn't 25% of buying one, so each
  line keeps its own.
