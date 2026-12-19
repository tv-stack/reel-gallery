# Contributing an entry

An entry links to a reel project in **your own public GitHub repository**. The gallery copies no
code: if you change your project, people who open it from the gallery get the new version.

## 1. Put the project on GitHub

The project's folder holds its composition at the top (`scene.ts`, or `scene.tsx` for JSX), the
modules and JSON files it imports, and the images, fonts and sounds it uses in `public/`:

```
my-video/
  scene.ts
  data.json
  public/
    poster.jpg
```

It can be a whole repository or a folder in one. In Reel Studio, **Gallery → Share to gallery →
Download project** gives you this folder as a zip, with a README. Create a public repository
(https://github.com/new) and push the files, or upload them on the repository's page.

Keep it small: at most 300 files and 64 MB, code and data under 2 MB. No `node_modules`.

## 2. Make the entry

Two files in `entries/`, with the same name (the *slug*: lower case letters, digits and dashes,
usually `<your-user-name>-<title>`):

- `<slug>.json`:

  | Field | What | Limit |
  | --- | --- | --- |
  | `title` | The video's name | 60 characters |
  | `author` | Your GitHub user name | |
  | `description` | One line about it (may be empty) | 200 characters |
  | `url` | `https://github.com/<you>/<repo>`, a folder (`/tree/<branch>/<path>`) or the `scene.ts` (`/blob/...`) | public |
  | `thumbnail` | `<slug>.jpg` (or `.png`, `.webp`) | |

- `<slug>.jpg`: a frame of the video, 640×360 (at most 1280×720), at most 200 KB. Reel Studio's
  share dialog makes it from the frame at the playhead; on the command line,
  `reel still scene.ts --frame 90 -o thumb.jpg` and scale it down.

Do not edit `index.json`: it is made from the entries after a merge.

## 3. Propose it

Open https://github.com/vie-stack/reel-gallery/upload/main/entries, drop both files, and choose
**Propose changes**: GitHub forks the repository for you and opens a pull request. (Or fork, commit
the two files and open the pull request yourself.)

The pull request's checks:

- `npm run lint`: the scripts pass oxlint.
- `node scripts/index.mjs --check --entries`: every entry has the right fields, and its thumbnail
  is a JPEG, PNG or WebP of the right name, size and dimensions.
- `node scripts/validate.mjs --since origin/main`: for each entry you add or change, the repository
  is public and reachable, the address holds a `scene.ts` (or `scene.tsx`), and that scene renders
  a frame with reel (the folder is fetched as Reel Studio pulls it, and `reel still` draws frame 0).

A maintainer then looks at it and merges. Entries whose repositories disappear or stop rendering
may be removed.

## Run the checks yourself

```sh
npm install
npm run lint
npm run check                      # the entries, and that index.json is up to date
node scripts/index.mjs             # make index.json again
REEL_BIN="npx --yes @js-stack/reel" node scripts/validate.mjs entries/<slug>.json
```

`validate.mjs` needs a Chrome for reel (`REEL_CHROME=/path/to/chrome`, or Playwright's) and runs
reel with `REEL_BIN` (by default `npx --yes @js-stack/reel`; until that package is on npm, point it
at a checkout: `REEL_BIN="node /path/to/reel/packages/reel/bin/reel.js"`). `GITHUB_TOKEN` raises
GitHub's API limit for it; nothing else needs a token.

By opening a pull request you confirm that you may share the thumbnail and that the linked
project is yours to share.
