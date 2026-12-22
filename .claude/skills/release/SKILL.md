---
name: release
description: Prepare and publish a new version of this app as a GitHub release. Use when the user asks to release, publish or ship a version.
---
1. Raise `version` in `app.config.json`, `package.json` and the first lines of `package-lock.json` (only the app's own two entries).
2. Rewrite `docs/release-notes.md` for this version, in plain words.
3. Run `npm run check`, `npm test` and `npm run test:app` (on Linux, inside `xvfb-run`). Fix what fails.
4. Run `python3 docs/guide.py` and `python3 docs/checklist.py`, and make the PDF files in `docs/` again.
5. Commit. Push only if the user has agreed.
6. The user starts the release: Actions, Publish release, Run workflow. Give them the link. Do not start it for them or create the release another way unless they ask and this session is allowed to.
7. If a machine fails, ask the user for the summary shown on the run's page. The release stays a hidden draft until every machine passes, so the button can be pressed again after a fix.
