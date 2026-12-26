# Desktop wizard, part 1: plan

Spec: `docs/superpowers/specs/2026-12-26-desktop-wizard-design.md`

Everything is in `desktop/`: Python 3.10 or later with PySide6, and nothing else to install.

- [x] **Shared cases**: `shared/test-cases/plan.json`, used by the Vitest tests and by `desktop/tests`.
- [x] `astro_wizard/plan.py`: `plan_track`, `is_routine_day`, `routine_streak`. Due routines are in `reminders.py`.
- [x] `astro_wizard/firebase.py`: Firestore values, token refresh, REST calls, `ConnectServer`.
- [x] `astro_wizard/astro.py`: `load_today`, `set_task_done`, `set_routine_done`, `add_to_inbox`.
      Tested on the emulator with the real rules.
- [x] **Website**: `/connect`, which comes back after signing in.
- [x] `mascot.py`, `sprites.py`, `bubble.py` moved; `today.py`, `fullscreen.py` and `app.py` new.
- [x] `run_windows.bat`, `run_linux.sh`, README.
- [x] Try it on Windows with the emulators. Xubuntu still has to be tried.

## Review focus

- No connection, or an expired sign-in: he says so and goes on walking.
- The day changes while he runs.
- A wrong `state`, a second token or a very long request to the port is refused.
- Something is ticked on the phone while the bubble is open.
- Many or very long tasks: the bubble scrolls and stays on the screen.
