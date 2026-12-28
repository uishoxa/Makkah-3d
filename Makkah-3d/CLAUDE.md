# Masjid al-Haram 3D

The project guide, hard rules, current version and next steps are in one file, shared with other coding tools:

@AGENTS.md

Keep the other rules and the status there, not here. Details for each version are in `docs/HISTORY.md`. Read the section on a part before you change that part.

## Git workflow

The user set these rules. `AGENTS.md` repeats them for other tools. Keep both copies the same.

1. Work directly on `main`. Pull the latest `main` before starting any work.
2. Do not create other branches or pull requests unless technically required.
3. After each task is complete and tested, commit and push directly to `main`.
4. Update `AGENTS.md` and `docs/HISTORY.md` when appropriate.
5. Never force-push or overwrite existing work. If a push is rejected, fetch and merge first.
6. After pushing, verify that GitHub's `main` contains the latest changes.
7. If the environment blocks direct pushes to `main`, tell the user explicitly.
