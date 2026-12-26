---
name: trip-server
description: Set up, update, or fix the trip app on a server. Use for "set up the trip server", "update the trip app", or "the trip app is down".
---

# Look after the app on a server

Run every command from the top of the Waypoints repo: the folder two levels above this file. Read `AGENTS.md` there first, when you did not read it in this session.
The app runs in one container, and it only reads. `docs/setup.md` holds the steps, and `docs/openclaw.md` connects
the chat app.

**Set it up.** Follow part 2 of `docs/setup.md` in order, then `docs/openclaw.md`. Stop at each step marked **You**, say
what the user must do, and wait. The job ends when every line of "Test it" is true.

**Look after it:**

| The user wants | Do this |
| --- | --- |
| The newest version | `python3 scripts/deploy.py update`. If the build fails, the old version stays up. Report the error |
| The version before | `python3 scripts/deploy.py rollback` |
| The plan that the phones showed before | `python3 scripts/sync.py undo` |
| To know what is wrong | `python3 scripts/deploy.py status`, then `docker compose logs --tail 50` |

**Change the app's code** only when the user asks for it, or when `<data>/AGENTS.md` allows it. Run every check in section 8
of `AGENTS.md`. Then commit and push. **This repo is public.** Never put a private fact in the code, a test, or a commit
message, and never skip the git hook. Then run `deploy.py update`.

**Limits:**

- Do not touch other containers, and do not change the machine's network or firewall.
- Never run `tailscale funnel`, and never open the port to the internet. The app has no sign-in.
- Never print a key, a token, or the contents of `.env`.
