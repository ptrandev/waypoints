---
name: trip-setup
description: Set up Waypoints for the first time, or add a traveler. Use for "/trip-setup", "set up Waypoints", "set up my trips", or "add my partner".
---

# Set up Waypoints

Run every command from the top of the Waypoints repo: the folder two levels above this file. Read `AGENTS.md` there first, when you did not read it in this session.
The job ends when each traveler has a profile, and when the user knows how to start a trip.

1. **Find the data folder:** `python3 scripts/trip.py list`. If it ends in `demo`, the user has none yet.
2. **Make one.** Ask where it goes: a new folder, or a folder inside a private repository that they have.
   Run `python3 scripts/trip.py init [folder]`. If it prints a `TRIP_DATA` line, add that line to `.env`.
3. **Connect it to a private repository.** Follow step 3 of part 1 in `docs/setup.md`. The user makes the
   repository. Make sure that it is private before you push. If they do not want one, Waypoints works
   without it, on this computer only.
4. **Ask who travels.** For each person, copy `templates/profile/person/` to `<data>/profile/<name>/`.
   Ask the questions in it one at a time. Ask about allergies first, and repeat the answer to make sure.
   Record the answers in their own words. A person can skip any question.
5. **Fill in `<data>/profile/preferences.md`** the same way. Keep the default when they have no view.
6. **Write their rules for you** in `<data>/AGENTS.md`. Ask two things: can you save and push a trip change
   without asking, and which browser can you use.
7. **Ask for private words:** last names, an employer, a street. Add them to `<data>/private-words.txt`, one on each
   line. Waypoints then refuses to put them in its public repo.
8. **Check and save:** `python3 scripts/trip.py check`, then
   `python3 scripts/sync.py save "Set up the profiles"`.
9. **Finish.** Say that `/trip-start` plans a trip, and that `docs/setup.md` part 2 puts the app on a phone.

A profile is private. Never copy a fact from it into this repo.
