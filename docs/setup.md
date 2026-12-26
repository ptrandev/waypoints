# setup.md: install Waypoints

You plan trips by chatting with a coding agent and use the web app to see the plan. Start on your computer in
part 1, then follow part 2 to open the app on your phone from anywhere. Your agent can handle both parts
except the steps marked **You**.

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
| Part 2 | An always-on machine with Docker and a [Tailscale](https://tailscale.com) account |
| Offline map pictures | Chrome or Chromium, plus ImageMagick on Linux |

## Part 1: your computer

### 1. Get Waypoints

```bash
git clone https://github.com/ptrandev/waypoints.git ~/waypoints
cd ~/waypoints
git config core.hooksPath hooks
```

### 2. Look at the demo

```bash
cd web && npm install && npm run dev
```

Open `http://localhost:8000` to see a demo weekend in Lisbon with two fictional travelers.

### 3. Make your private data folder

Never put trip data in the Waypoints repo. Back at its root, choose a separate folder in a private repository.

| Where you want your trip data | What to do |
| --- | --- |
| A new private repository | Run `python3 scripts/trip.py init` to create `data/`, which this repo ignores |
| A folder in a private repository you already have | Run `python3 scripts/trip.py init ~/<repo>/travel` |
| A copy of your data from another machine | Clone the private repository |

If you used an existing repository, copy `.env.example` to `.env` and point `TRIP_DATA` at your data folder.

**You:** If you picked a new repository, create an empty private one on GitHub or any git server. Check
that it's private before you run these commands to connect the folder and push.

```bash
cd ~/waypoints/data
git init -b main && git add . && git commit -m "Start my trips"
git remote add origin <the address of your private repository>
git push -u origin main
```

### 4. Plan your first trip

Open your agent in `~/waypoints` and type `/trip-setup` to fill in the travelers' profiles. Then type
`/trip-start` to plan your first trip.

## Part 2: a server for your phone

The container serves a read-only copy of your trips. Profiles, booking records, and cut places stay private.

### 1. Set up Waypoints and your data on the server

Follow steps 1 and 3 of part 1 on the server, choosing to clone your private repository. Give the server its own
[deploy key](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys)
for that repository. Read access is enough unless an agent on the server will also change trips.

### 2. Start the app

```bash
cd ~/waypoints
python3 scripts/deploy.py start
```

The first build takes a few minutes to run all the tests. Once it's up, open `http://127.0.0.1:8080`
from the server itself.

### 3. Give it a private address

Your phone needs an address that starts with `https` to save an offline copy. Tailscale gives you one that
only your devices can open.

If you're running the app in a VM, install Tailscale inside the VM because the app only accepts connections
from its own machine. You can keep Tailscale running on the host, and the VM will show up as its own device.

**You:** Install Tailscale on the machine running the app and on your phone, then sign in on both. Turn on HTTPS certificates in
the Tailscale admin page and run this on the server.

```bash
tailscale serve --bg 8080
tailscale serve status
```

Set `TRIP_APP_URL` in `.env` to the address from the status output so your agent's links open on your phone.

Do not use `tailscale funnel`. It puts the app on the public internet, and the app has no sign-in of its own.

### 4. Let another traveler in

**You:** [Share the server](https://tailscale.com/kb/1084/sharing) from the Tailscale admin page. The other traveler
needs the Tailscale app and a free account. Sharing gives them access to every port, so limit access to port 443
in your Tailscale access rules.

### 5. Get changes from your other machines

Add this line with `crontab -e` so the server picks up changes you save from your computer.

```
*/5 * * * * cd $HOME/waypoints && python3 scripts/sync.py update >> /tmp/waypoints-sync.log 2>&1
```

### 6. Put it on the home screen

Open the address on your phone. On iPhone, tap Share and then Add to Home Screen. On Android, open the menu
and tap Install app. Open the app once while you're online so it'll work offline later.

### 7. Test it

1. Run `python3 scripts/deploy.py status` and check that it says the app answers.
2. Open the app on your phone away from your home Wi-Fi.
3. Turn on flight mode, then reopen the app and check that you can still see the plan.

## Keep it running

| Job | Command |
| --- | --- |
| Update the app | `python3 scripts/deploy.py update` |
| Restore the previous app version | `python3 scripts/deploy.py rollback` |
| Restore the previous plan on the phones | `python3 scripts/sync.py undo` |
| Check if the app is up and see unsaved changes | `python3 scripts/deploy.py status` |

An update builds and tests the new version first. If the update fails, you stay on the old version.

## When something is wrong

| Problem | Do this |
| --- | --- |
| The phone shows an old plan | Run `python3 scripts/sync.py update` on the server and read the output |
| "The trip files have a problem" | Run `python3 scripts/trip.py check`. The phones keep the last good copy |
| "Both writers changed" the same file | Run `git pull` in the data folder. Choose the right lines and commit |
| The app doesn't answer | Run `docker compose logs`, then `python3 scripts/deploy.py rollback` |
| The app won't open offline | Check that the address starts with `https` and open it once while you're online |
