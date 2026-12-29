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

## The pipelines' version

A project can run pipelines only while they are registered at the version the app was built with. That version is the last commit that changed `pipelines/`, `src/cirro/pipelines.ts` or `src/cirro/setup.ts`, which together make up what the app registers in Cirro. `vite.config.ts` finds it in the git history when the app is built, and the build fails if the history is shallow or has no such commit.

- A deploy that changes none of the three leaves every project's pipelines ready.
- Any change to one of them, even to a comment, marks the pipelines in every project as outdated. **New build** can't run there until a member with permission updates them, so make such changes together. Comments in the two source files, and CLAUDE.md, still say the code comes from the commit the app was built from; correct those comments along with the next real change.
- If something else makes the app need newer pipelines, change a file in `pipelines/` in the same commit.

## Known issues

**The demo's reference stays selected.** Found by reading the code, not reproduced. On **New build**, adding the demo data sets the Zika reference as a default (`demoParams` in `src/project/NewBuildPage.tsx`) and nothing clears it. If the user then picks another dataset, Zika is still selected and a run could use the wrong reference.

**The weekly catalog check can stop.** GitHub turns off scheduled workflows in a public repository after 60 days without activity. Turn `catalog.yml` back on from the Actions tab.
