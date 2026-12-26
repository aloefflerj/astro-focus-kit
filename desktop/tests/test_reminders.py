import unittest
from datetime import datetime

from astro_wizard.astro import Routine, Today
from astro_wizard.reminders import Reminders


def at(time, day=26):
    return datetime.fromisoformat(f"2026-12-{day}T{time}")


def today(time="20:00", done=False, day=26):
    return Today(f"2026-12-{day}", routines=[Routine("r", "Exercise", time, done, 0)])


class RemindersTest(unittest.TestCase):
    def setUp(self):
        self.reminders = Reminders()

    def asks(self, what, when):
        return bool(self.reminders.due(what, when))

    def test_once_when_the_time_passes(self):
        self.assertFalse(self.asks(today(), at("19:59")))
        self.assertTrue(self.asks(today(), at("20:00")))
        self.assertFalse(self.asks(today(), at("20:01")))

    def test_late_when_the_computer_was_off(self):
        self.assertTrue(self.asks(today(), at("22:30")))

    def test_again_in_15_minutes_when_asked(self):
        self.asks(today(), at("20:00"))
        self.reminders.later(today().routines[0], at("20:02"))
        self.assertFalse(self.asks(today(), at("20:16")))
        self.assertTrue(self.asks(today(), at("20:17")))
        self.assertFalse(self.asks(today(), at("20:18")))

    def test_not_when_done_or_without_a_time(self):
        self.assertFalse(self.asks(today(done=True), at("21:00")))
        self.assertFalse(self.asks(today(time=""), at("21:00")))

    def test_again_when_the_time_changes_or_the_next_day(self):
        self.asks(today(), at("20:00"))
        self.assertTrue(self.asks(today("20:30"), at("20:30")))
        self.assertFalse(self.asks(today(), at("20:00", 27)))  # yesterday's data
        self.assertTrue(self.asks(today(day=27), at("20:00", 27)))
