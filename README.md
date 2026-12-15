# Pursuit, Relationship and Forecast

A working prototype of a replacement for the firm's Salesforce instance, built on
Power Platform. Everything here runs on **invented data** — there is no client,
matter or person in this repository, and none should ever be added to it.

Nothing needs installing to look at it. The front ends are single HTML files with
no build step; open one in a browser and it works.

```bash
python3 -m http.server 8000      # then open http://localhost:8000
```

`index.html` is a landing page that links to everything below; it is also what
GitHub Pages serves.

## What is in here

| Path | What it is |
|---|---|
| `crm/index.html` | **The demo.** The system as somebody would meet it at work: an imitation Microsoft sign-in, then one of three home screens depending on who signed in — a manager's own book, a practice leader's practice, a business group leader's four practices. Pipeline and backlog as a coloured status bar on every view, project forecasts by cost centre and month, account pages with their people and the relationship graph, buying-role tags you can set and filter the graph by, and pursuits, accounts and contacts you can create by hand. **Goals and attainment** by month, quarter or year — invoiced, signed-not-yet-delivered and not-won-yet as three bands against the goal, weighted or at full value, filterable to one person. A **person filter in the header** narrows every list in the application at once — pipeline, accounts, contacts, campaigns, the forecast, goals and the relationship map — under four readings: the matters they are liaison on, the matters they are staffed on, what they have actually been in touch about, or all of it. `?f=<person>&fm=<reading>` opens on a filtered view, so one can be sent as a link.

The forecast view takes **several cost centres at once**, and a **Count** setting that switches between *our share* — the money those cost centres earn, which is what a goal is set against — and *whole matter*, which counts every cost centre on the work including ones outside your scope. In whole-matter mode each row is a matter; open it to see what each cost centre contributes, with the ones belonging to the other business group marked. Eight of the 31 matters here are shared across the two groups, and on those the two numbers differ a lot. It is a reading, never a licence: a line outside your scope has no editable cell and no fill handle, and a matter row has nothing to type on it at all.

In the forecast grid, a figure can be **dragged along the row** by the handle in the corner of a cell, or carried to December with a double-click — the spreadsheet gesture, because a forecast is often flat for months at a stretch and typing the same number nine times is nine chances to mistype it. Closed months in the run are skipped, and each month filled is its own entry in the edit log. **Start here.** Data and queries live in `shared/crm-data.js`; the screens are `crm/app.js` and `crm/records.js`. |
| `app/index.html` | **The workbench.** The main prototype: pursuits, the relationship graph, and the project × cost-centre × month forecast grid with a source inspector on every figure. The same ideas with the explanation left in — useful for judging the design, not what a user would be handed. |
| `alt/index.html` | **The Ask.** A second, deliberately different front end. The workbench assumes a leader at a desk interrogating numbers; this one assumes nobody will come and read, so it brings a short queue of small decisions to them instead. Same engine, opposite bet. |
| `first-cut/index.html` | The first cut. Kept because it is small enough to read in one sitting, which makes it the easiest way to see the data model. |
| `enterprise/` | The TypeScript the prototype is pretending to be: domain logic with **122 passing tests**, connector shapes for HubSpot / Intapp / Workday, the Dataverse table and security-role design, the Power BI measures and a Bicep skeleton. Read `enterprise/docs/OPEN-QUESTIONS.md` before estimating anything. |
| `film/index.html` | **The demo.** 29 screenshots of the running prototype with a narration track, 3:46. Every frame is a photograph taken by a headless browser that clicked the real buttons. |
| `film/business-case.html` | The earlier cut, which argues the case: costs, the migration requirements, the parallel-trial setup. Separate on purpose — the demo shows, this one argues. |
| `build/` | Generates a browsable, syntax-highlighted copy of the source: `python3 build/make-code-browser.py`. |

## Running the tests

The demo has two suites of its own, neither of which needs a browser you have to
look at:

```bash
node build/tests/data.test.js                                   # the dataset's invariants
NODE_PATH=$(npm root -g) node build/tests/app.test.js           # the application, in jsdom
```

`data.test.js` checks the things every screen relies on without saying so: every
reference resolves, each matter's monthly curve accounts for every dollar of its
value with nothing lost before or after the window, a closed month refuses a
write, and a group's figure never exceeds the sum of its practices — the
over-count that a roll-up invites, because a matter run out of one practice with
a line in another belongs partly to each.

`app.test.js` signs in as each of the three accounts and walks every route,
checking that a member is refused the pages a leader gets, that the drill from
group to practice to person works, that creating a record by hand puts it on the
relationship map, and that a closed month cannot be typed over through the
interface either.

## Running the engine

```bash
cd enterprise/functions && npm install && npm test
```

The tests encode the invariants the prototype is checked against, so the engine
and the demo cannot quietly disagree: forecast lines sum exactly to their
estimate, a closed month refuses a write and says where the number lives
instead, weighting rounds per cell so a column adds up when checked by hand,
home-room attribution moves the distribution and never the firm total, and a
practice leader asking for firm scope gets nothing rather than something.

## Rebuilding the film

The film renders itself: the page exposes the duration of each shot, a headless
browser screenshots it, and ffmpeg holds each frame for exactly that long. One
source drives the page, the MP4 and the audio.

Narration is generated locally — see `film/tts/README.md`. The voice models are
not in this repository, because they are 85 MB each and one command away.

## What this is not

It is a prototype, and it lies to you about how hard some things are. The
connector bodies throw. `dataverse/tables.json` is a design, not an export. The
Bicep has correct services and placeholder sizing. Every one of those lies is
named in `enterprise/README.md` and `enterprise/docs/OPEN-QUESTIONS.md`, which
exist so that nobody costs this work off the demo.

## Licence

Copyright (c) 2026 pmotschall. All rights reserved. See [LICENSE](LICENSE).

**Source-available, not open source.** You may read it, clone it, run it locally
and form your own opinion of it. You may not reuse any part of it in other work,
redistribute it, use it commercially, or train a model on it, without written
permission — which you are welcome to ask for.

A public repository with no licence file is already "all rights reserved" by
default, but many readers assume otherwise and act on the assumption. This file
removes the guesswork in both directions: it says plainly what is allowed, so
nobody has to ask permission to simply look at it.

Every organisation, person, matter, figure, date and news item in this
repository is invented for illustration. It contains no client data and no
confidential information of any firm. The cost figures and vendor licence prices
are estimates from public sources at the time of writing — not quotations, and
not advice.
