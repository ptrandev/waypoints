# Waypoints

Waypoints is a kit for planning trips with a coding agent. You plan a trip by chatting with the agent,
then open the plan in the web app. You can see each day's stops beside a map of the route, even on
your phone without a signal. Your trip files live in a private folder.

https://github.com/user-attachments/assets/288622d8-76fc-404b-aac8-537cbbce5bd0

## Try the Lisbon demo

You'll need Node 22 or later and Python 3.9 or later.

```bash
git clone https://github.com/ptrandev/waypoints.git
cd waypoints/web
npm install
npm run dev
```

Open `http://localhost:8000` to see a three-day Lisbon trip for two invented travelers.

![The Plan view: the stops of one day in Lisbon, beside a map with the walking route](docs/images/plan.webp)

## Plan your own trip

Use [Claude Code](https://claude.com/claude-code) on your computer or
[OpenClaw](https://docs.openclaw.ai) in a chat app. Any agent that can read `AGENTS.md` and run commands can use the kit.

1. Follow part 1 of [docs/setup.md](docs/setup.md) to set up your private data folder.
2. Open your agent in this folder and type `/trip-setup` so it can ask who's traveling.
3. Type `/trip-start`, or write "plan a long weekend in Porto in May".
4. Follow part 2 of [docs/setup.md](docs/setup.md) to run the read-only container on your home server for your phone.
5. To plan from Telegram, follow [docs/openclaw.md](docs/openclaw.md).

## Follow the trip in the app

In Plan, you'll see when to be at each stop and how to get to the next one, alongside the route shown above.
Click a stop to see its hours, how to book, where else you could go, and the research behind it.

Open Choose to compare places in one area. When you click Keep or Cut, the app updates your files right away.

![The Choose view: places in one area by category, with the distance from the route and Keep and Cut buttons](docs/images/choose.webp)

When you're out, open Go to see what's next and get directions. If the place is full, you'll see where else to go.
Go works without a signal. The phone app is read-only, so tell your agent when you want to change the plan.

<img src="docs/images/go.webp" width="300" alt="The Go view on a phone: the next stop at 11:00, a Directions button, and the fallbacks">

## What to type in the chat

Tell your agent what you like and use the skills to plan walkable days with a few good places to choose from in each area.
The checks flag visits on days a place is closed, walks that double back, and facts nobody has confirmed.

| Say | What happens |
|---|---|
| `/trip-setup` | Answer questions about each traveler to fill in their profiles |
| `/trip-start` | Talk through the trip and get a shortlist of areas before research starts |
| "Swap dinner on Saturday" | Get a link to the revised day after the agent checks it |
| "Add this place", with a link | Have the agent look up the place and tell you if it fits |
| "What is next?" or "it is full" | Get directions to the next stop or a fallback from your plan |
| `/trip-check` | Confirm hours, prices, and bookings before you leave |
| `/trip-debrief` | Save what you thought of the trip for next time |

## Where your trip files go

Keep your profiles, trips, and notes in your own private repository. This public repo holds the code, rules, and demo.

Your phone gets the plan, places, research notes, and map pictures. Traveler profiles, your booking records, and cut places stay in your private folder.

The Git hooks block commits and pushes to this repo if they find private details. They check names and IDs from your data for travelers, trips, places, and hotels, plus anything you add to `private-words.txt`.
They also look for email addresses, home folder paths, keys, and photos that record where they were taken.

Your agent sends what it reads to the AI company you choose, so that company's privacy terms apply too.

## What to watch for

Check hours and bookings yourself when they matter, since an agent can get them wrong. If you have an allergy,
always ask the restaurant. The app can't give medical advice.

Keep the app on a private network as the setup guide shows, since it has no sign-in. The maps come from
[OpenStreetMap](https://www.openstreetmap.org/copyright), Esri, and, in China, Amap. Each has its own terms, and they don't allow heavy use.

## Find a guide or a folder

| To | Open |
|---|---|
| Install it, or put it on a server | [docs/setup.md](docs/setup.md) |
| Plan from a chat app | [docs/openclaw.md](docs/openclaw.md) |
| See what the agent can do | [skills/](skills/) |
| Read the rules that the agent follows | [AGENTS.md](AGENTS.md), then [docs/](docs/README.md) |
| Look at an example trip | [demo/](demo/README.md) |
| Change the app or the commands | [web/](web/), [scripts/](scripts/) |
| Rebuild the demo video | [video/](video/README.md) |

The license is [MIT](LICENSE).
