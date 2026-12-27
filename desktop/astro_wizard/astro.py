"""What the wizard reads and writes in Astro."""
from dataclasses import dataclass, field
from datetime import datetime

from .firebase import Firebase
from .plan import is_routine_day, plan_text, plan_track, routine_streak


@dataclass
class Task:
    id: str
    title: str
    done: bool


@dataclass
class Routine:
    id: str
    name: str
    time: str
    done: bool
    streak: int


@dataclass
class Project:
    id: str
    name: str
    next: str
    last: str


@dataclass
class Today:
    day: str
    tasks: list[Task] = field(default_factory=list)
    routines: list[Routine] = field(default_factory=list)
    tracks: list[tuple[str, str]] = field(default_factory=list)

    @property
    def left(self) -> int:
        return sum(not item.done for item in [*self.tasks, *self.routines])


class Astro:
    def __init__(self, firebase: Firebase):
        self.firebase = firebase

    @property
    def uid(self) -> str:
        return self.firebase.session["uid"]

    def load_today(self, day: str) -> Today:
        tasks = sorted(self.firebase.find("tasks", "day", day), key=lambda task: task["order"])
        routines = sorted((routine for routine in self.firebase.read_all("routines")
                           if is_routine_day(routine["days"], day)),
                          key=lambda r: (r["time"] == "", r["time"], r["name"].lower()))
        plans = [(track, plan_track(track, day)) for track in self.firebase.read_all("tracks")]
        return Today(
            day,
            [Task(t["id"], t["title"], t["status"] == "done") for t in tasks],
            [Routine(r["id"], r["name"], r["time"], day in r["doneDays"],
                     routine_streak(r["days"], r["doneDays"], day)) for r in routines],
            [(track["name"], plan_text(track["unit"], plan)) for track, plan in plans
             if plan["logged"] > 0 or plan["status"] in ("study", "late")])

    def set_task_done(self, task_id: str, done: bool, now: datetime) -> None:
        self.firebase.update(f"tasks/{task_id}", {
            "status": "done" if done else "todo", "conclusionDate": now if done else None})

    def set_routine_done(self, routine_id: str, day: str, done: bool) -> None:
        self.firebase.change_list(f"routines/{routine_id}", "doneDays", day, done)

    def add_to_inbox(self, text: str, now: datetime) -> None:
        self.firebase.create("inbox", {"text": text, "createdAt": now})

    def load_projects(self) -> list[Project]:
        """The project that was updated last comes first."""
        projects = sorted(self.firebase.read_all("projects"), key=lambda p: p["updatedAt"], reverse=True)
        return [Project(p["id"], p["name"], p["next"], p["last"]) for p in projects]

    def finish_step(self, project_id: str, finished: str, next_step: str, now: datetime) -> None:
        """Like finishStep in shared/src/projects.ts: with nothing finished, the last step is kept."""
        last = {"last": finished} if finished else {}
        self.firebase.update(f"projects/{project_id}", {**last, "next": next_step, "updatedAt": now})
