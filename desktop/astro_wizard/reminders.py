"""When to speak up about a routine: once when its time passes, and again if asked to."""
from datetime import datetime, timedelta

from .astro import Routine, Today

LATER = timedelta(minutes=15)


class Reminders:
    def __init__(self):
        self.day = ""
        self.asked: dict[tuple, datetime | None] = {}  # when to ask again, if at all

    def due(self, today: Today, now: datetime) -> list[Routine]:
        day = now.date().isoformat()
        if today.day != day:
            return []
        if self.day != day:
            self.day, self.asked = day, {}
        due = []
        for routine in today.routines:
            key = (routine.id, routine.time)  # a new time asks again
            again = self.asked.get(key)
            passed = again <= now if again else key not in self.asked
            if routine.time and not routine.done and passed and routine.time <= f"{now:%H:%M}":
                self.asked[key] = None
                due.append(routine)
        return due

    def later(self, routine: Routine, now: datetime, wait: timedelta = LATER) -> None:
        self.asked[(routine.id, routine.time)] = now + wait
