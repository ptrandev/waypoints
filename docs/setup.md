# setup.md: install the planner

This guide has two parts. Part 1 puts the planner on your computer. Part 2 puts the app on a home server, so
that your phone can open it anywhere. An agent can do the steps for you, except those marked **You**.

## Contents

- [What you need](#what-you-need)
- [Part 1: your computer](#part-1-your-computer)
- [Part 2: a server for your phone](#part-2-a-server-for-your-phone)
- [Keep it running](#keep-it-running)
- [When something is wrong](#when-something-is-wrong)

## What you need

| For | You need |
| --- | --- |
| Part 1 | Git, Python 3.9 or later, Node 22 or later, and an AI agent such as Claude Code |
| Part 2 | A machine that stays on, with Docker, and a [Tailscale](https://tailscale.com) account |
| Map pictures for offline use | Chrome or Chromium. On Linux, ImageMagick too |

## Part 1: your computer

### 1. Get the planner

```bash
git clone https://github.com/ptrandev/trip-planner.git ~/trip-planner
cd ~/trip-planner
git config core.hooksPath hooks
```

### 2. Look at the demo

```bash
cd web && npm install && npm run dev
```

Open `http://localhost:8000`. The demo is a weekend in Lisbon with two invented travelers.

### 3. Make your private data folder

Your trips never go into this repo. They go into a folder of their own, and that folder goes into a private
repository.

| You want | Do this |
| --- | --- |
| A new private repository | Run `python3 scripts/trip.py init`. It makes `data/`, and this repo ignores it |
| A folder in a private repository that you have | Run `python3 scripts/trip.py init ~/<repo>/travel` |
| The data that you already have on another machine | Clone that repository |

For the last two rows, copy `.env.example` to `.env`, and set `TRIP_DATA` to the folder.

**You:** make an empty private repository on GitHub, or on any git server. Then connect the new folder:

```bash
cd ~/trip-planner/data
git init -b main && git add . && git commit -m "Start my trips"
git remote add origin <the address of your private repository>
git push -u origin main
```

Make sure that the repository is private before you push.

### 4. Start

Open your agent in `~/trip-planner`, and type `/trip-setup`. It asks who travels, and it fills in the profiles.
Then type `/trip-start` for your first trip.

## Part 2: a server for your phone

The container shows a read-only copy of your trips. It holds no profile, no booking, and no cut place.

### 1. Copy part 1 to the server

Do steps 1 and 3 of part 1 on the server, and clone your private repository there. Give the server its own
[deploy key](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys)
for that repository. Allow write access when an agent on the server changes trips. If not, read access is enough.

### 2. Start the app

```bash
cd ~/trip-planner
python3 scripts/deploy.py start
```

The first build takes a few minutes, because it runs every test. The app then answers on
`http://127.0.0.1:8080`, on that machine only.

### 3. Give it a private address

A phone keeps a copy for offline use only when the address starts with `https`. Tailscale gives you one, and only
your own devices can open it.

**You:** install Tailscale on the server and on your phone, and sign in on both. Turn on HTTPS certificates in the
Tailscale admin page. Then run this on the server:

```bash
tailscale serve --bg 8080
tailscale serve status
```

The status shows the address. Put it in `.env` as `TRIP_APP_URL`, so that the agent's links open on your phone.

Do not use `tailscale funnel`. It puts the app on the public internet, and the app has no sign-in of its own.

### 4. Let another traveler in

**You:** [share the server](https://tailscale.com/kb/1084/sharing) with that person in the Tailscale admin page.
They need the Tailscale app and a free account. A share shows them every port of that machine, so
limit it to port 443 in your Tailscale access rules.

### 5. Get changes from your other machines

When you save from your computer, the server must fetch it. Add this line with `crontab -e`:

```
*/5 * * * * cd $HOME/trip-planner && python3 scripts/sync.py update >> /tmp/trip-planner-sync.log 2>&1
```

### 6. Put it on the home screen

Open the address on the phone. On an iPhone, tap Share, then Add to Home Screen. On Android, open the menu, then
tap Install app. Open it one time with a signal, and it opens later without one.

### 7. Test it

1. Run `python3 scripts/deploy.py status`. It must say that the app answers.
2. Open the app on the phone, away from your home Wi-Fi.
3. Turn on flight mode, and open the app again. It must show the plan.

## Keep it running

| Job | Command |
| --- | --- |
| Update the app | `python3 scripts/deploy.py update` |
| Go back to the app before that update | `python3 scripts/deploy.py rollback` |
| Go back to the plan that the phones showed before | `python3 scripts/sync.py undo` |
| See what is up, and what is not saved | `python3 scripts/deploy.py status` |

An update builds the new version and tests it first. If it does not work, the old version stays.

## When something is wrong

| Problem | Do this |
| --- | --- |
| The phone shows an old plan | Run `python3 scripts/sync.py update` on the server, and read what it prints |
| "The trip files have a problem" | Run `python3 scripts/trip.py check`. The phones keep the last good copy |
| "Both writers changed" the same file | Open the data folder, and run `git pull`. Choose the right lines, and commit |
| The app does not answer | Run `docker compose logs`, then `python3 scripts/deploy.py rollback` |
| The app does not open without a signal | The address must start with `https`. Open it one time with a signal |
