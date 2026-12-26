# Trip Planner

Plan a trip by talking to an AI agent, and see the result in an app that works on your phone without a
signal. The agent asks what you like, researches a few good places, and puts them on days that you can walk.
Your trips stay in your own private folder.

![The Plan view: the stops of one day in Lisbon, beside a map with the walking route](docs/images/plan.jpg)

## What you get

| Part | What it does |
|---|---|
| **Skills** | Teach your agent to interview you, research an area, plan a day, help on the street, and learn from each trip |
| **The app** | Shows the plan, the places to choose from, and what is next |
| **Checks** | Find a closed day, a walk that goes back on itself, or a fact that nobody confirmed |
| **A container** | Puts a read-only copy on your home server, for your phone |

It works with [Claude Code](https://claude.com/claude-code) on your computer, and with
[OpenClaw](https://docs.openclaw.ai) in a chat app. Another agent that reads `AGENTS.md` and runs commands can
use it too.

## Try the demo

You need Node 22 or later, and Python 3.9 or later.

```bash
git clone https://github.com/ptrandev/trip-planner.git
cd trip-planner/web
npm install
npm run dev
```

Open `http://localhost:8000`. The demo is three days in Lisbon with two invented travelers.

## Plan your own trip

1. Follow part 1 of [docs/setup.md](docs/setup.md). It makes your private folder.
2. Open your agent in this folder, and type `/trip-setup`. It asks who travels.
3. Type `/trip-start`, or write "plan a long weekend in Porto in May".
4. To use it on your phone, follow part 2 of [docs/setup.md](docs/setup.md).
5. To plan from Telegram, follow [docs/openclaw.md](docs/openclaw.md).

## The three views

**Plan** shows one day: each stop with its time, how to get to the next one, and the route. The picture above is
this view. Click a stop for the hours, the booking, the fallbacks, and the research.

**Choose** compares the places in one area. **Keep** and **Cut** change your files at once.

![The Choose view: places in one area by category, with the distance from the route and Keep and Cut buttons](docs/images/choose.png)

**Go** is for the street. It shows what is next, how to get there, and where to go if it is full. It also works
without a signal. On the phone, the app only reads. To change the plan, tell your agent.

<img src="docs/images/go.png" width="300" alt="The Go view on a phone: the next stop at 11:00, a Directions button, and the fallbacks">

## What to type in the chat

| Say | What happens |
|---|---|
| `/trip-setup` | It asks about each traveler, and writes the profiles |
| `/trip-start` | It asks about the trip, proposes the areas, and starts the research |
| "Swap dinner on Saturday" | It changes the day, checks it, and gives you the link |
| "Add this place", with a link | It checks the place, and says whether it fits you |
| "What is next?" or "it is full" | It answers from the plan, with the way there |
| `/trip-check` | It confirms hours, prices, and bookings before you leave |
| `/trip-debrief` | It records what you thought, so the next trip starts smarter |

## Your data stays yours

| Where | What is there |
|---|---|
| This repo | Code, rules, and the demo. Nothing about you |
| Your data folder | Profiles, trips, and notes. You keep it in a private repository of your own |
| The copy on your phone | The plan, the places, the research notes, and the map pictures. It leaves out profiles, bookings, and cut places |

Git hooks refuse a commit or a push to this repo when it holds something private:

- a person, trip, place, or hotel from your data
- a word from your own list, `private-words.txt`
- an e-mail address, a home folder path, or a key
- a photo that says where somebody took it

Your agent sends what it reads to the AI company that you chose, so its privacy terms apply too.

## Limits

- An agent can be wrong. Check hours and bookings yourself when they matter.
- The app is not a medical tool. If you have an allergy, always ask the restaurant.
- The app has no sign-in. Keep it on a private network, as the setup guide shows.
- The maps come from [OpenStreetMap](https://www.openstreetmap.org/copyright), Esri, and, in China, Amap. Each has its own
  terms, and heavy use is not allowed.

## Find your way

| To | Open |
|---|---|
| Install it, or put it on a server | [docs/setup.md](docs/setup.md) |
| Plan from a chat app | [docs/openclaw.md](docs/openclaw.md) |
| See what the agent can do | [skills/](skills/) |
| Read the rules that the agent follows | [AGENTS.md](AGENTS.md), then [docs/](docs/README.md) |
| Look at an example trip | [demo/](demo/README.md) |
| Change the app or the commands | [web/](web/), [scripts/](scripts/) |

The license is [MIT](LICENSE).
