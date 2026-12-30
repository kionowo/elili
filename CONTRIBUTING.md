# Contributing to Elili

Bug reports, documentation fixes and code are welcome. For a large change, open
an issue first.

## Set up and check

Node 22 or later.

```sh
npm ci --ignore-scripts
npm run check          # lint, tests and build of the three packages
npm run test:browser -w elili-view   # drives the built viewer in Chromium
scripts/smoke.sh       # packs them, installs them in an empty project, runs them
scripts/reproduce.sh   # two clean builds of a commit give the same tarballs
```

CI runs the same commands. `npm run bench` in `packages/graphology` and
`packages/view` measures. The browser test and the second bench use the Chromium that
`npx playwright-core install chromium` installs, or the one `CHROME` names.

## Pull requests

Say what changes and why, add a test that fails without the change, and update
the documentation it makes wrong.

- `elili-core` keeps no dependency and no word of any product's domain.
- A new dependency needs a permissive licence. The build refuses one it does not
  know in the standalone viewer, and rewrites `packages/view/THIRD_PARTY.md`:
  commit it.

By contributing, you agree that your contributions are licensed under the
Apache License 2.0 (see `LICENSE`).
