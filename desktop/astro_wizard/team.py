"""XP for what gets ticked here. The same rules as shared/src/team.ts, with the same numbers."""
import urllib.error

from .firebase import Firebase

XP = {"task": 20, "routine": 10}
MAX_TASKS_A_DAY = 10
TRIES = 3


def earn(firebase: Firebase, kind: str, item_id: str, day: str, done: bool) -> None:
    """Gives the partner the XP, or takes it back from whoever got it. The tick is already saved,
    so failing here only loses the XP."""
    for _ in range(TRIES):
        try:
            _earn(firebase, kind, item_id, day, done)
            return
        except urllib.error.HTTPError as error:
            if error.code not in (400, 409):  # 400 and 409: something else changed it meanwhile
                return
        except OSError:
            return


def _earn(firebase: Firebase, kind: str, item_id: str, day: str, done: bool) -> None:
    team = firebase.read("team/mine")
    if not team:
        return
    data, team_changed, _ = team
    path = f"xp/{kind}-{item_id}" + (f"-{day}" if kind == "routine" else "")
    award = firebase.read(path)
    if bool(award) == done:
        return

    to = award[0]["to"] if award else data["partner"]
    amount = -award[0]["amount"] if award else XP[kind]
    changes = {}
    if kind == "task":
        count = data["taskCount"] if data["taskDay"] == day else 0
        if done and count >= MAX_TASKS_A_DAY:
            return
        if done:
            changes = {"taskDay": day, "taskCount": count + 1}
        elif award[0]["day"] == data["taskDay"]:
            changes = {"taskCount": max(0, data["taskCount"] - 1)}
    changes["xp"] = {**data["xp"], to: max(0, data["xp"].get(to, 0) + amount)}
    firebase.commit([
        firebase.changing("team/mine", changes, team_changed),
        firebase.creating(path, {"to": to, "amount": amount, "day": day}) if done
        else firebase.deleting(path, award[1]),
    ])
