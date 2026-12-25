# Shiftboard

A weekly board for guard dispatchers. It shows which shifts are covered, who called off, and which officers can really take an open shift.

**[Open the live demo](https://nabiullahsultani28-png.github.io/shiftboard/)**

![Shiftboard with a week of guard shifts, one open night shift and the officers who can take it](docs/shiftboard.png)

## The problem

In security dispatch, a call-off at 9 PM starts a chain: find someone with the right certificate, who has had enough rest, who won't go over 40 hours, then write it all down for the next shift. This board does the checking, so the dispatcher can pick up the phone.

## What it does

- Finds officers for an open shift and says why the others can't take it: rest under 8 hours, over 40 hours, no certificate, day off, another city or already working.
- Logs each call-off with its reason and how long it took to fill.
- Writes the shift handover for any day, ready to copy.
- Shows shift times in the site's own time zone or in yours, daylight saving included.
- Exports the week as a CSV file.

## Run it

There is nothing to build or install. Serve the folder and open it in a browser:

```sh
npm start   # http://localhost:8000, needs Python 3
npm test    # needs Node 20 or newer
```

The rules are in [`src/engine.js`](src/engine.js), away from the page code, and have their own [tests](test/engine.test.js).

## Good to know

- A personal project, built with help from AI coding tools. All names, sites and shifts are invented.
- Changes are kept in your browser only. There is no server, sign-in or messaging.
- The rest and hour limits are examples. Real limits depend on the company and the state.

The Inter font is used under the [SIL Open Font License](assets/fonts/OFL-Inter.txt).
