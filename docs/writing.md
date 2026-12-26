# writing.md: how to write a note, and where to put it

Write for someone who's standing outside the place and reading on a phone. These rules apply
to every Markdown file in your data folder. To check your work, run `python3 scripts/lint-notes.py`.

## Where a note goes

Put research in `trips/<id>/research/<city>/<category>/`. Use the place's category from `places.json`
so the folder matches the app's filter. Use `shopping` only when no other category fits.
For the category list, see [trip-files.md](trip-files.md#category-icons).

Put facts about people in `profile/` and facts about a region in `regions/<region>/`.
Link to the fact wherever you need it and keep the text in one place.

Start with one file per subject. Make it a folder if you add a second kind of table or go over
900 words of prose. Split the files by what the reader needs to do.

| File | What goes in it |
| --- | --- |
| `README.md` | The shortlist and which file answers each question. Every folder has one |
| `shops.md`, `places.md` | A lookup table with one row per place |
| A named topic, such as `sizing.md` | What the reader needs to know about all the places |
| `closed.md` | Closed or rejected places, one line each with the reason |

Name files for their subject and keep dates and sequence out of the name. Edit the same file on
later passes. If you have `food.md`, never open a second file named `food-more.md`.

## Put the answer first

1. Open a note with `## Bottom line` and give the answer in 3 to 5 bullets of up to 25 words each.
   For every other file, open with one paragraph that says what's inside.
2. Put the facts in tables and use prose only to support them.
3. Mark each fact that can change with `confirmed May 2, 2027`, `unverified`, or `sources conflict`.
4. End with the sources and give the address of each page.

## Keep sentences short

Keep each sentence to one idea and 25 words or fewer. Use "use" and "but" in place of "utilize" and
"however". Explain a term the first time it comes up, in fewer than ten words.

If you're reaching for a semicolon, write two sentences. Cut filler and leave out the story of the search.

Put open questions in a list at the end. Once you have an answer, move it into the note and delete the question.

## How long a file can be

Use the prose count when you decide whether to split a file. A long table never forces a split.

| File | Prose | In total |
| --- | --- | --- |
| A research or prep note | 900 words | 3,000 words |
| Any other file | 1,400 words | 4,000 words |

Never delete a fact to meet a limit. If you move facts between files, run
`python3 scripts/check-fact-loss.py <commit>` to see each address, price, and name that went missing.
