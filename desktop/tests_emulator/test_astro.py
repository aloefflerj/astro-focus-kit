"""Against the Firestore emulator, with the real rules. Run by `npm run test:emulator`."""
import base64
import json
import unittest
import urllib.error
import uuid
from datetime import datetime, timedelta, timezone

from astro_wizard.astro import REMOTE, Astro, NotChosen, Project, Routine, Task
from astro_wizard.firebase import Firebase, from_fields, to_fields

DAY = "2026-12-26"
EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]


def signed_in(uid: str) -> Firebase:
    """The emulator takes tokens that nobody signed."""
    def part(data):
        return base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip("=")

    firebase = Firebase({"refreshToken": "", "uid": uid, "apiKey": "demo",
                         "projectId": "demo-astro-focus-kit"}, emulators=True)
    firebase.id_token = f"{part({'alg': 'none'})}.{part({'sub': uid, 'user_id': uid})}."
    firebase.expires = 1e12
    return firebase


class AstroData(unittest.TestCase):
    def setUp(self):
        self.firebase = signed_in(uuid.uuid4().hex)
        self.astro = Astro(self.firebase)

    def add_task(self, title, order, day=DAY):
        self.firebase.create("tasks", {
            "title": title, "description": "", "type": "binary", "status": "onCourse", "urgent": False,
            "important": False, "order": order, "day": day, "conclusionDate": None})

    def add_routine(self, name, time="", days=EVERY_DAY, done=()):
        self.firebase.create("routines", {"name": name, "time": time, "days": days, "doneDays": list(done)})

    def test_an_empty_day(self):
        today = self.astro.load_today(DAY)
        self.assertEqual((today.tasks, today.routines, today.tracks, today.left), ([], [], [], 0))

    def test_only_today_in_order(self):
        self.add_task("second", 5)
        self.add_task("first", 0)
        self.add_task("tomorrow", 0, "2026-12-27")
        self.add_routine("Water", done=["2026-12-24", "2026-12-25"])
        self.add_routine("Exercise", "20:00")
        self.add_routine("Work", "09:00", [1, 2, 3, 4, 5])
        for name, day in (("Rent", 24), ("Phone", 28)):  # the turn of the 28th hasn't come yet
            self.firebase.create("routines", {"name": name, "time": "", "days": EVERY_DAY, "doneDays": [],
                                              "monthly": {"day": day, "from": "2026-12-01"}})
        self.firebase.create("tracks", {
            "name": "Book", "unit": "pages", "total": 600, "done": 200, "dueDay": "2027-01-14",
            "studyDays": EVERY_DAY, "logDay": None, "logAmount": 0})
        today = self.astro.load_today(DAY)
        self.assertEqual([task.title for task in today.tasks], ["first", "second"])
        self.assertEqual([(r.name, r.time, r.streak) for r in today.routines],
                         [("Exercise", "20:00", 0), ("Rent", "", 0), ("Water", "", 2)])
        self.assertEqual(today.tracks, [("Book", "Today, pages: 20")])
        self.assertEqual(today.left, 5)

    def test_ticks_and_unticks(self):
        self.add_task("Dentist", 0)
        self.add_routine("Water", done=["2026-12-25"])
        today = self.astro.load_today(DAY)
        task, routine = today.tasks[0], today.routines[0]
        for done in (True, True, False):
            self.astro.set_task_done(task.id, done, datetime.now().astimezone())
            self.astro.set_routine_done(routine.id, DAY, done)
            today = self.astro.load_today(DAY)
            self.assertEqual(today.tasks, [Task(task.id, "Dentist", done)])
            self.assertEqual(today.routines, [Routine(routine.id, "Water", "", done, 1 + done)])

    def test_ticking_gives_xp_to_the_partner(self):
        for order in range(12):
            self.add_task(f"task {order}", order)
        self.add_routine("Water")
        today = self.astro.load_today(DAY)
        now = datetime.fromisoformat(f"{DAY}T12:00:00-03:00")

        def team():
            data = self.firebase.read("team/mine")[0]
            return data["xp"], data["taskCount"]

        self.astro.set_task_done(today.tasks[0].id, True, now)  # no partner yet
        self.firebase.replace("team/mine", {"partner": "monaut", "xp": {}, "taskDay": "", "taskCount": 0})
        for _ in range(2):  # the second time gives nothing
            self.astro.set_task_done(today.tasks[1].id, True, now)
            self.astro.set_routine_done(today.routines[0].id, DAY, True)
        self.assertEqual(team(), ({"monaut": 30}, 1))
        self.firebase.update("team/mine", {"partner": "saevil"})
        self.astro.set_task_done(today.tasks[1].id, False, now)
        self.assertEqual(team(), ({"monaut": 10}, 0))
        for task in today.tasks:
            self.astro.set_task_done(task.id, True, now)
        self.assertEqual(team(), ({"monaut": 10, "saevil": 200}, 10))

    def test_does_not_bring_back_what_was_deleted(self):
        with self.assertRaises(urllib.error.HTTPError):
            self.astro.set_task_done("deleted", True, datetime.now().astimezone())
        with self.assertRaises(urllib.error.HTTPError):
            self.astro.set_routine_done("deleted", DAY, True)
        self.assertEqual(self.firebase.read_all("tasks") + self.firebase.read_all("routines"), [])

    def add_project(self, name, updated_at, next_step="step"):
        self.firebase.create("projects", {"name": name, "next": next_step, "last": "before", "repoUrl": "",
                                          "notionUrl": "", "updatedAt": datetime.fromisoformat(updated_at)})

    def test_projects(self):
        self.add_project("old", "2026-12-01T10:00:00+00:00", "")
        self.add_project("new", "2026-12-20T10:00:00+00:00")
        new, old = self.astro.load_projects()
        self.assertEqual((new.name, new.next, new.last, old.name), ("new", "step", "before", "old"))
        now = datetime.now().astimezone()
        self.astro.finish_step(old.id, "", "café 🐜", now)
        self.assertEqual(self.astro.load_projects(), [Project(old.id, "old", "café 🐜", "before"), new])
        self.astro.finish_step(old.id, "café 🐜", "x" * 130, now)
        self.assertEqual(self.astro.load_projects()[0], Project(old.id, "old", "x" * 130, "café 🐜"))
        with self.assertRaises(urllib.error.HTTPError):
            self.astro.finish_step("deleted", "", "step", now)

    def test_writes_to_the_inbox(self):
        self.astro.add_to_inbox("Café às 8 🧙", datetime.now().astimezone())
        self.assertEqual([item["text"] for item in self.firebase.read_all("inbox")], ["Café às 8 🧙"])

    def test_focus(self):
        now = datetime.now(timezone.utc).replace(microsecond=0)
        with self.assertRaises(urllib.error.HTTPError):  # doesn't create half a profile
            self.astro.set_focus(now)
        self.firebase._request("PATCH", f"{self.firebase.root}/{self.firebase.user}", {"fields": {
            **to_fields({"name": "Ana", "procrastinationMinutes": 20, "procrastinatingUntil": now}),
            "sites": {"mapValue": {"fields": to_fields({"yt": "youtube.com"})}}}})

        def profile():
            raw = self.firebase._request("GET", f"{self.firebase.root}/{self.firebase.user}")
            return from_fields(raw["fields"])
        self.astro.set_focus(now)
        self.assertEqual(profile(), {"name": "Ana", "procrastinationMinutes": 20, "sites": {"yt": "youtube.com"},
                                     "procrastinatingUntil": None, "focusUntil": f"{now:%Y-%m-%dT%H:%M:%SZ}"})
        self.astro.set_focus(None)
        self.assertIsNone(profile()["focusUntil"])

    def ask(self, project_id, ago=timedelta()):
        self.firebase.update(REMOTE, {"projectId": project_id, "status": "asked",
                                      "askedAt": datetime.now(timezone.utc) - ago})

    def status(self):
        return self.firebase.read(REMOTE)[0]["status"]

    def test_opens_once_for_the_phone(self):
        self.astro.choose_computer("c1", "DESKTOP")
        self.assertIsNone(self.astro.next_request("c1"))
        self.ask("p1")
        request = self.astro.next_request("c1")
        self.assertEqual((request.project_id, self.status()), ("p1", "opening"))
        self.assertIsNone(self.astro.next_request("c1"))
        self.astro.answer_request(request, "opened")
        self.assertEqual(self.status(), "opened")

    def test_does_not_open_what_was_asked_long_ago(self):
        self.astro.choose_computer("c1", "DESKTOP")
        self.ask("p1", timedelta(minutes=3))
        self.assertIsNone(self.astro.next_request("c1"))
        self.assertEqual(self.status(), "asked")

    def test_an_old_answer_does_not_replace_a_new_request(self):
        self.astro.choose_computer("c1", "DESKTOP")
        self.ask("p1")
        request = self.astro.next_request("c1")
        self.ask("p2")
        with self.assertRaises(urllib.error.HTTPError):
            self.astro.answer_request(request, "opened")
        self.assertEqual(self.astro.next_request("c1").project_id, "p2")

    def test_only_the_chosen_computer_opens(self):
        with self.assertRaises(NotChosen):
            self.astro.next_request("c1")
        self.astro.choose_computer("c1", "DESKTOP")
        self.astro.choose_computer("c2", "LAPTOP")
        self.ask("p1")
        with self.assertRaises(NotChosen):
            self.astro.next_request("c1")
        self.astro.forget_computer("c1")  # not the chosen one any more, so nothing changes
        self.assertEqual(self.astro.next_request("c2").project_id, "p1")
        self.astro.forget_computer("c2")
        self.assertIsNone(self.firebase.read(REMOTE))

    def test_cannot_read_another_user(self):
        other = signed_in(uuid.uuid4().hex)
        other.user = self.firebase.user
        with self.assertRaises(urllib.error.HTTPError) as caught:
            other.read_all("tasks")
        self.assertEqual(caught.exception.code, 403)
