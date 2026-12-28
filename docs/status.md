# Status

Paused on 2026-12-28. The standalone app at https://cirrobio.github.io/nextstrain-studio/ stays up as it is. Releasing the app in the [Cirro App Gallery](https://gallery.apps.cirro.bio) is on hold, and no gallery build exists.

## Why the gallery release is on hold

The viewer shows datasets from anyone, so Auspice runs in an `<iframe sandbox>` without `allow-same-origin` (`src/viewer/ViewerFrame.tsx`). The gallery runs each app in a sandbox of its own, and there that frame doesn't load. Tried on 2026-12-28 with Auspice 3.1.0, in Chrome only, against made-up data:

| Frame inside the gallery | Result |
| --- | --- |
| `sandbox="allow-scripts"`, a page of the app | Refused |
| `sandbox="allow-scripts"`, `srcdoc` with a script of the app's | Blank: the script doesn't load |
| `sandbox="allow-scripts"`, a `blob:` address | Refused |
| No `sandbox`, or `allow-scripts allow-same-origin` | Loads, but shares the app's origin |

In a same-origin frame the demo build's tree and controls drew. The map's background didn't, because MapLibre starts its worker from a `blob:` address, which the gallery refuses. The points on the map weren't checked.

## Decide first when picking this up

1. **Wait for the gallery to offer an isolated frame** for a page of an app's own. This keeps the rule in CLAUDE.md. The page would probably have to be a single file, so `viewer/build.cjs` would need a one-file build. Check whether the gallery has added this before anything else.
2. **Use a same-origin frame in the gallery build only.** A script that got past Auspice's sanitizing and the gallery's script rules could then act as the app. This breaks the rule in CLAUDE.md, so it needs a decision by the project's owner.

Before either, bring the dependencies up to date. The repository's Dependabot page lists alerts, nearly all in packages Auspice brings into `viewer/`, some of them in the code that sanitizes text from datasets. The isolated frame is what keeps such faults away from the app and its sign-in, which counts against choice 2.

## Then, for a gallery build

- Make it a second build mode, with relative links and a `cirro-app.json`, and leave the standalone build unchanged. `src/main.tsx` refuses to run in a frame, which the gallery build must allow.
- The viewer page's inline loader (`viewer/build.cjs`) has to be a file: the gallery refuses inline scripts.
- Take the session, uploads and outside links from the gallery's client instead of `src/auth.ts`, `uploadFiles` and new tabs.
- List the outside hosts. Known so far: `https://nextstrain.org`, `https://data.clades.nextstrain.org` and `https://tiles.openfreemap.org`. The addresses the map style loads weren't traced.
- Opening a dataset by any URL can't work, since the hosts are fixed. Every catalog entry comes from nextstrain.org today.
- The gallery passes on no request that registers or updates a pipeline, so `SetupPanel` can't work there. Pipelines set up from the standalone app should still be able to run.
- Publish gallery releases beside the Pages site, so that neither deploy removes the other's files.

Not started: a walk through the app as a new user, and a style review.

## Known issues

**Every deploy asks projects to set up again.** The app expects its pipelines at the commit it was built from (`PIPELINE_VERSION` in `vite.config.ts`, `statusOf` in `src/cirro/setup.ts`). Any push to `main` redeploys the site, so even a change to the docs marks each project's pipelines as outdated, and **New build** can't run there until a member with permission updates them. While work is paused, merge changes that don't touch the app with `[skip ci]` in the commit message.

**The demo's reference stays selected.** Found by reading the code, not reproduced. On **New build**, adding the demo data sets the Zika reference as a default (`demoParams` in `src/project/NewBuildPage.tsx`) and nothing clears it. If the user then picks another dataset, Zika is still selected and a run could use the wrong reference.

**The weekly catalog check can stop.** GitHub turns off scheduled workflows in a public repository after 60 days without activity. Turn `catalog.yml` back on from the Actions tab.
