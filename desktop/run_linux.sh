#!/usr/bin/env bash
# Starts the Astro wizard. The first time, it sets him up in desktop/.venv.
# Needs: sudo apt install python3-venv libxcb-cursor0
set -e
cd "$(dirname "$(readlink -f "$0")")"
if ! .venv/bin/python -c 'import PySide6.QtWidgets' 2>/dev/null; then
    echo "Setting up the Astro wizard. This happens only once."
    python3 -m venv --clear .venv
    .venv/bin/pip install --disable-pip-version-check -q -r requirements.txt
fi
exec .venv/bin/python wizard.py "$@"
