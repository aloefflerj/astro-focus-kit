"""What the wizard reads and writes in Astro."""
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from .firebase import Firebase, read_time
from .plan import is_routine_day, plan_text, plan_track, routine_streak
from .team import earn

REMOTE = "remote/computer"
REQUEST_LASTS = timedelta(minutes=2)  # nothing opens long after it was asked for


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


class NotChosen(Exception):
    """This computer doesn't open projects for the phone any more."""


@dataclass
class Request:
    """A project that the phone asked this computer to open."""
    project_id: str
    changed: str  # to answer only this request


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
                           if is_routine_day(routine, day)),
                          key=lambda r: (r["time"] == "", r["time"], r["name"].lower()))
        plans = [(track, plan_track(track, day)) for track in self.firebase.read_all("tracks")]
        return Today(
            day,
            [Task(t["id"], t["title"], t["status"] == "done") for t in tasks],
            [Routine(r["id"], r["name"], r["time"], day in r["doneDays"],
                     routine_streak(r, day)) for r in routines],
            [(track["name"], plan_text(track["unit"], plan)) for track, plan in plans
             if plan["logged"] > 0 or plan["status"] in ("study", "late")])

    def set_task_done(self, task_id: str, done: bool, now: datetime) -> None:
        self.firebase.update(f"tasks/{task_id}", {
            "status": "done" if done else "todo", "conclusionDate": now if done else None})
        earn(self.firebase, "task", task_id, now.date().isoformat(), done)

    def set_routine_done(self, routine_id: str, day: str, done: bool) -> None:
        self.firebase.change_list(f"routines/{routine_id}", "doneDays", day, done)
        earn(self.firebase, "routine", routine_id, day, done)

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

    def set_focus(self, until: datetime | None) -> None:
        """The extension blocks the listed sites until then. Starting ends a break."""
        ends_break = {"procrastinatingUntil": None} if until else {}
        self.firebase.update_profile({"focusUntil": until, **ends_break})

    # ---------- opening for the phone ----------
    def choose_computer(self, computer: str, name: str) -> None:
        """From now on this computer opens projects for the phone, instead of any other."""
        self.firebase.replace(REMOTE, {"computer": computer, "name": name, "projectId": "",
                                       "status": "idle", "askedAt": None})

    def forget_computer(self, computer: str) -> None:
        found = self.firebase.read(REMOTE)
        if found and found[0]["computer"] == computer:
            self.firebase.delete_unchanged(REMOTE, found[1])

    def next_request(self, computer: str) -> Request | None:
        """Takes the request, so that it opens only once. Raises NotChosen when this
        computer isn't the chosen one any more."""
        found = self.firebase.read(REMOTE)
        if not found or found[0]["computer"] != computer:
            raise NotChosen
        remote, changed, now = found
        if remote["status"] != "asked" or not remote["askedAt"]:
            return None
        if now - read_time(remote["askedAt"]) > REQUEST_LASTS:
            return None
        return Request(remote["projectId"], self.firebase.update_unchanged(REMOTE, {"status": "opening"}, changed))

    def answer_request(self, request: Request, status: str) -> None:
        self.firebase.update_unchanged(REMOTE, {"status": status}, request.changed)
