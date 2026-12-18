# reel-gallery

Videos people make with [reel](https://github.com/vie-stack/reel) and share from their own public
GitHub repositories. Reel Studio's **Gallery** lists them: open one and you get a copy of the
project to edit, in the online studio or in `reel studio`.

This repository holds **links only**, never project code. Each entry is two small files in
`entries/`:

- `<slug>.json`: the title, the author (a GitHub user name), a short description, and the address
  of the project in the author's repository (the repository, a folder in it, or its `scene.ts`).
- `<slug>.jpg` (or `.png`, `.webp`): its thumbnail, 640×360 is best, at most 200 KB.

```json
{
  "title": "Title intro",
  "author": "vie-stack",
  "description": "A six-second title with a kicker, a spring and a fade to black.",
  "url": "https://github.com/vie-stack/reel/tree/main/examples/title-intro",
  "thumbnail": "vie-stack-title-intro.jpg"
}
```

`index.json` is made from the entries by `scripts/index.mjs` (the **Index** workflow does it on
`main`); the studio reads it from
`https://raw.githubusercontent.com/vie-stack/reel-gallery/main/index.json`.

## Add yours

The easy way is in Reel Studio: **Gallery → Share to gallery**. It downloads your project with a
README for your own repository, makes the entry's two files (the thumbnail from the frame you are
on) and opens this repository's upload page, where GitHub turns your upload into a pull request.
The steps by hand are in [CONTRIBUTING.md](CONTRIBUTING.md).

Every pull request is checked: the entry's shape and thumbnail, and that the linked repository is
public, holds a `scene.ts` and renders a frame with reel.

## Use another gallery

The studio takes `?gallery=owner/repo` (or `owner/repo#branch`) in its address. A fork of this
repository, with its own entries, is a gallery of its own.
