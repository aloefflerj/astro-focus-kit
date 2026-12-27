"""What there is to do on a day. Same rules as shared/src/trackPlan.ts and
routineStreak.ts: all of them run the cases in shared/test-cases/plan.json."""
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


def plan_track(track: dict, today: str) -> dict:
    logged = track["logAmount"] if track["logDay"] == today else 0
    days_left = count_study_days(today, track["dueDay"], track["studyDays"])
    plan = {"daysLeft": days_left, "target": 0, "logged": logged, "left": 0}
    if track["done"] >= track["total"]:
        return {**plan, "status": "finished"}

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
    if plan["left"] == 0:
        return f"Done for today, {unit}: {plan['logged']}"
    if plan["status"] == "late":
        return f"Past the due date, {unit} left: {plan['left']}"
    if plan["daysLeft"] <= 1:
        return f"Last day, {unit} left: {plan['left']}"
    if plan["logged"]:
        return f"Today, {unit}: {plan['logged']} of {plan['target']}"
    return f"Today, {unit}: {plan['target']}"


def is_routine_day(days: list, day: str) -> bool:
    return _weekday(_day(day).toordinal()) in days


def routine_streak(days: list, done_days: list, today: str) -> int:
    done = set(done_days)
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
