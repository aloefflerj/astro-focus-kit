# Checkable calendar events

An event from Google Calendar can be made checkable, and then it is ticked like a task. One that repeats is
chosen once: every Monday gets its own box.

- Today, Yesterday and Week have `···` on each event, which opens the choice in words. The same menu makes the event normal
  again, and what was ticked is kept in case it comes back.
- A tick gives 20 XP, as a task does, and counts in the limit of 10 tasks a day. It also lights the sky in Metrics.
- The evening and night reminders ask about the checkable events that are over and weren't ticked.
- They never block sites: one at 18:00 would block the whole day, with no way to finish it early.

## How

- Google is still only read. The ticks are in `users/{uid}/appointments/{series}`, as `checkable` and `doneDays`.
- `series` is a hash that the server makes from the event's `iCalUID`, which all repeats share. The title and the
  rest of the event are never saved. Google adds `_R` and a date to it when "this and following events" are
  changed; that part is left out, so the series goes on being the same.
- The day that is ticked is the one the event began on. An event that is moved to another day afterwards has to be
  ticked again, and one that is deleted and created again is a new one.

## Approaches

1. **Save only a code and the days (chosen).** Nothing about the calendar is copied.
2. Turn each event into a task: it would block sites, and need something to create the ones to come.
3. Write in Google Calendar: it would need permission to change the calendar.
