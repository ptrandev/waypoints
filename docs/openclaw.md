# openclaw.md: plan from a chat app

This guide connects the planner to [OpenClaw](https://docs.openclaw.ai), an agent that runs on your own
server and answers in a chat app such as Telegram. An OpenClaw agent can follow it alone. The person does
only the steps marked **You**.

## Before you start

| Need | Check |
| --- | --- |
| OpenClaw runs, and answers in your chat app | `openclaw --version` |
| Python 3.9 or later, and git | `python3 --version`, `git --version` |
| The planner and your data folder are on the same machine | [setup.md](setup.md), steps 1 to 3 |

**Run OpenClaw in a virtual machine or a container.** It reads web pages, and it can run commands. Do not give
it the Docker socket of a server that runs other things, because that gives it control of the whole server.

## 1. Give OpenClaw the skills

OpenClaw reads extra skill folders from `skills.load.extraDirs`. A new value replaces the whole list, so read
the list first, and keep what is there.

```bash
openclaw config get skills.load.extraDirs
openclaw config patch --stdin <<'JSON'
{ skills: { load: { extraDirs: ["<what was there>", "~/trip-planner/skills"] } } }
JSON
openclaw skills list | grep trip-
```

The list must show eight `trip-` skills. If it does not, restart the gateway with
`openclaw gateway restart`, and look again.

## 2. Say who can talk to it

**You:** find your own Telegram user id. Then allow only the people that you trust.

```bash
openclaw config patch --stdin <<'JSON'
{ channels: { telegram: { dmPolicy: "allowlist", allowFrom: ["<your Telegram user id>"] } } }
JSON
```

Everyone on that list can change your trips and read your profiles. A person who only looks at the plan needs
the app, not the bot. Bot chats are not end-to-end encrypted, so keep ticket numbers and passport numbers out
of them.

## 3. Say what it can do alone

Add your choice to `<data>/AGENTS.md`. For example:

| Rule | Why |
| --- | --- |
| Save and publish a change to a trip without asking | We are often on the street |
| Ask before a change to the planner's code | A mistake there breaks the app |

## 4. Send the morning plan

The first job runs each hour, and uses no AI model. It stays silent until 07:00 at the destination. On a travel day it
sends the plan. At 14, 7, and 2 days before a trip, it sends what is still open.

```bash
openclaw cron add --name "trip morning plan" --cron "0 * * * *" --tz "UTC" --session isolated \
  --command-argv '["python3","scripts/trip.py","brief","--hour","7"]' --command-cwd "$HOME/trip-planner" \
  --announce --channel telegram --to "<your chat id>"
```

A destination with a half-hour time zone, such as India, gets the message at 07:30.

## 5. Try it

Send these messages, one at a time. Each one must give a sensible answer.

1. "Which trips do I have?"
2. "Show me the plan for the first day."
3. "Pretend that it is 11:00 on the second day. What is next?"

## When something is wrong

| Problem | Do this |
| --- | --- |
| It does not know the skills | Run `openclaw skills list`. Then read step 1 again |
| It says that you have no trips | `TRIP_DATA` is missing from `~/trip-planner/.env` |
| No morning message | Run the command from step 4 by hand, and leave out `--hour 7` |
| It cannot push | The key for your private repository can only read. See [setup.md](setup.md) |
