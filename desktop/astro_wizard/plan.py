"""What there is to do on a day. Same rules as shared/src/trackPlan.ts and
routineStreak.ts: all of them run the cases in shared/test-cases/plan.json."""
from calendar import monthrange
from datetime import date


def _day(day: str) -> date:
    return date.fromisoformat(day)


def _weekday(number: int) -> int:
    """0 is Sunday, as in the website."""
    return number % 7


def count_study_days(from_day: str, to_day: str, study_days: list) -> int:
    start = _day(from_day).toordinal()
    length = _day(to_day).toordinal() - start + 1
    if length <= 0:
        return 0
    extra = sum(_weekday(start + i) in study_days for i in range(length % 7))
    return length // 7 * len(study_days) + extra


def _logged_in_week(track: dict, today: str) -> int:
    if not track["logDay"]:
        return 0
    same = _day(track["logDay"]).isocalendar()[:2] == _day(today).isocalendar()[:2]
    return track.get("weekAmount", track["logAmount"]) if same else 0


def plan_track(track: dict, today: str) -> dict:
    logged = track["logAmount"] if track["logDay"] == today else 0
    days_left = count_study_days(today, track["dueDay"], track["studyDays"])
    plan = {"daysLeft": days_left, "target": 0, "logged": logged, "week": None, "left": 0}
    if track["done"] >= track["total"]:
        return {**plan, "status": "finished"}

    if track.get("weekTarget"):
        week = _logged_in_week(track, today)
        target = min(track["weekTarget"], track["total"] - track["done"] + week)
        return {**plan, "status": "study", "target": target, "week": week,
                "left": max(0, target - week)}

    late = track["dueDay"] < today
    # With no study day left before the due day, every remaining day counts
    study_day = days_left == 0 or _weekday(_day(today).toordinal()) in track["studyDays"]
    if not late and not study_day:
        return {**plan, "status": "rest"}

    this_morning = track["total"] - track["done"] + logged
    target = -(-this_morning // max(1, days_left))
    return {**plan, "status": "late" if late else "study", "target": target,
            "left": max(0, target - logged)}


def plan_text(unit: str, plan: dict) -> str:
    """The same words as the website (planText.ts)."""
    if plan["status"] == "finished":
        return "Finished"
    if plan["week"] is not None:
        if plan["left"] == 0:
            return f"Done for this week, {unit}: {plan['week']}"
        return f"This week, {unit}: {plan['week']} of {plan['target']}"
    if plan["left"] == 0:
        return f"Done for today, {unit}: {plan['logged']}"
    if plan["status"] == "late":
        return f"Past the due date, {unit} left: {plan['left']}"
    if plan["daysLeft"] <= 1:
        return f"Last day, {unit} left: {plan['left']}"
    if plan["logged"]:
        return f"Today, {unit}: {plan['logged']} of {plan['target']}"
    return f"Today, {unit}: {plan['target']}"


def _turn_start(month: int, day: int) -> str:
    """Months are counted from year 0. Day 31 is the last one of a shorter month."""
    year, index = divmod(month, 12)
    return f"{year:04}-{index + 1:02}-{min(day, monthrange(year, index + 1)[1]):02}"


def _turn_of(day: str, monthly: dict) -> int:
    """The month in which the turn that is open on `day` started."""
    month = int(day[:4]) * 12 + int(day[5:7]) - 1
    return month if _turn_start(month, monthly["day"]) <= day else month - 1


def _done_in(routine: dict, month: int) -> bool:
    start, end = (_turn_start(m, routine["monthly"]["day"]) for m in (month, month + 1))
    return any(start <= done < end for done in routine["doneDays"])


def is_routine_day(routine: dict, day: str) -> bool:
    """A monthly one stays from the start of its turn until the day it is done."""
    monthly = routine.get("monthly")
    if not monthly:
        return _weekday(_day(day).toordinal()) in routine["days"]
    start = _turn_start(_turn_of(day, monthly), monthly["day"])
    return start >= monthly["from"] and not any(start <= done < day for done in routine["doneDays"])


def routine_streak(routine: dict, today: str) -> int:
    monthly = routine.get("monthly")
    if monthly:
        month = _turn_of(today, monthly)
        if not _done_in(routine, month):
            month -= 1
        count = 0
        while _turn_start(month, monthly["day"]) >= monthly["from"] and _done_in(routine, month):
            count += 1
            month -= 1
        return count
    days, done = routine["days"], set(routine["doneDays"])
    start = _day(today).toordinal()
    count = 0
    # Going back over as many weeks as days done always finds a missed day
    for back in range(7 * (len(done) + 1) + 1):
        if _weekday(start - back) not in days:
            continue
        if date.fromordinal(start - back).isoformat() in done:
            count += 1
        elif back > 0:
            break
    return count
