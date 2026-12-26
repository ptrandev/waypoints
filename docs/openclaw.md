# openclaw.md: plan from a chat app

If you'd like to plan from a chat app like Telegram, you can run [OpenClaw](https://docs.openclaw.ai) on
your own server. You can hand this guide to OpenClaw and take over for the steps marked **You**.

## Before you start

Run `openclaw --version` and make sure OpenClaw answers in your chat app. Run `python3 --version` and
`git --version` to check you have Python 3.9 or later and git. Set up Waypoints and its data folder on
the same machine by following steps 1 to 3 of part 1 in [setup.md](setup.md).

Run OpenClaw in a virtual machine or container because it can read web pages and run commands. Keep it away
from the Docker socket on a server that runs other things. That socket gives it control of the whole server.

## 1. Give OpenClaw the skills

OpenClaw reads extra skill folders from `skills.load.extraDirs`. Changing that setting replaces the whole
list, so check what's there and keep those entries when you add the Waypoints skills.

```bash
openclaw config get skills.load.extraDirs
openclaw config patch --stdin <<'JSON'
{ skills: { load: { extraDirs: ["<what was there>", "~/waypoints/skills"] } } }
JSON
openclaw skills list | grep trip-
```

You should see eight `trip-` skills. If any are missing, run `openclaw gateway restart` and check again.

## 2. Choose who can use the bot

**You:** Find your Telegram user ID and allow only people you trust.

```bash
openclaw config patch --stdin <<'JSON'
{ channels: { telegram: { dmPolicy: "allowlist", allowFrom: ["<your Telegram user id>"] } } }
JSON
```

Anyone on that list can change your trips and read your profiles. If someone only needs to see the plan,
give them access through the app. Keep ticket and passport numbers out of bot chats because they're not
end-to-end encrypted.

## 3. Decide when OpenClaw should ask you first

Write your rules in `<data>/AGENTS.md`. If you often change plans while you're out, you might let OpenClaw
save and publish trip changes without asking. You can still have it ask before changing code in the
Waypoints repo, where a mistake can break the app.

## 4. Send the morning plan

The job runs every hour without calling an AI model. You'll get the plan at 07:00 local time on travel days.
At 14, 7, and 2 days before a trip, you'll get a reminder at that hour about what's still open.

```bash
openclaw cron add --name "trip morning plan" --cron "0 * * * *" --tz "UTC" --session isolated \
  --command-argv '["python3","scripts/trip.py","brief","--hour","7"]' --command-cwd "$HOME/waypoints" \
  --announce --channel telegram --to "<your chat id>"
```

If your destination has a half-hour time zone, as India does, you'll get the message at 07:30.

## 5. Try it

Send these one at a time and make sure each reply makes sense.

1. "Which trips do I have?"
2. "Show me the plan for the first day."
3. "Pretend that it is 11:00 on the second day. What is next?"

## When something is wrong

| Problem | Do this |
| --- | --- |
| The skills are missing | Run `openclaw skills list` and revisit step 1 |
| OpenClaw says you have no trips | Check for a missing `TRIP_DATA` in `~/waypoints/.env` |
| No morning message | Run the Python command from step 4 by hand without `--hour 7` |
| OpenClaw can't push | Check if the key for your private repository has read-only access. See [setup.md](setup.md) |
