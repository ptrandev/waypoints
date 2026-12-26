# writing.md: how to write a note, and where to put it

A person reads these notes on a phone, on the street, in front of the place. This guide holds the rules for
every markdown file in your data folder. `python3 scripts/lint-notes.py` is the test for them.

## Where a note goes

Research goes to `trips/<id>/research/<city>/<category>/`. **The category is the one that the place carries in
`places.json`**, so the folder matches the filter in the app. The list is in
[trip-files.md](trip-files.md#category-icons). Use `shopping` only when no other category fits.

A fact about a person goes in `profile/`, and a fact about a region goes in `regions/<region>/`. Link to it. Do not
copy it.

A subject starts as one file. Make it a folder when it holds a second kind of table, or when its prose passes 900
words. Then split it by the reader's job:

| File | The reader wants to |
| --- | --- |
| `README.md` | **Decide.** The shortlist, and which file answers what. Every folder has one |
| `shops.md`, `places.md` | **Look up.** One row per place |
| A named topic, such as `sizing.md` | **Understand.** What holds for every place |
| `closed.md` | **Rule out.** Closed or rejected places, one line each, with the reason |

Name a file for its subject, never for its date or its order. A later pass edits the same file. It never opens
`food-more.md` beside `food.md`.

## The shape of a note

1. **Open with the answer.** A note opens with `## Bottom line`: 3 to 5 bullets, 25 words or fewer each. Every other
   file opens with one paragraph that says what it holds.
2. **Put facts in tables.** Prose only supports them.
3. **Mark each fact** that can change: `confirmed May 2, 2027`, `unverified`, or `sources conflict`.
4. **End with the sources.** Give the address of each page.

## Words

1. One idea per sentence, in 25 words or fewer.
2. Use the common word: "use", not "utilize". Use "but", not "however".
3. Explain a term the first time, in under ten words.
4. Write two sentences, not one with a semicolon.
5. Leave out filler, and leave out the story of the search.

An open question goes in a list at the end. When you get the answer, move it into the note, and delete the question.

## Length

The limits count prose only, so a long table never forces a split.

| File | Prose | In total |
| --- | --- | --- |
| A research or prep note | 900 words | 3,000 words |
| Any other file | 1,400 words | 4,000 words |

Never delete a fact to meet a limit. After you move facts between files, run
`python3 scripts/check-fact-loss.py <commit>`. It lists each address, price, and name that is gone.
