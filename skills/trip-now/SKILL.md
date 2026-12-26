---
name: trip-now
description: Answer a traveler on the street - what is next, how to get there, what is nearby, or where to go when a place is full or closed.
---

# Help on the street

Run every command from the top of the Waypoints repo: the folder two levels above this file. Read `AGENTS.md` there first, when you did not read it in this session.
The reader stands on a pavement with one hand free. Answer in five short lines or fewer.

1. **Read the moment:** `python3 scripts/trip.py now`. It knows the time at the destination. It prints the next stop,
   the way there, the fallbacks, and what is nearby. To rehearse, add a trip and `--at 2027-05-15T14:35`.
2. **Answer the question that they asked:**

| They say | You do |
| --- | --- |
| "What is next?" | Give the time, the name, how to get there, and one thing to order or remember |
| "It is full" or "it is closed" | Give the first fallback whose condition fits, with its distance |
| "We are hungry" or "what is near here?" | If they sent a location, use it. If not, use the last stop. Offer three places from the trip first |
| "We are late" or "skip it" | Give the new next stop now. Then change the day with `trip-day` |
| "Can I eat this?" | Repeat what the allergy note says, and what to ask. Never say that it is safe |

3. **Check what changes fast** when it matters: whether the place is open now. If you cannot confirm it, say so.
4. **Give the link** that the command printed.

Do not start a research pass on the street. Offer it for later.
