# Releasing

A release is a `vX.Y.Z` tag. It publishes the three packages to npm, at the same
version, and creates the GitHub release.

Once, in this repository: an environment `release` with a required reviewer,
limited to tags `v*`, holding the secret `NPM_TOKEN`.

1. **The version**, the same in the three `package.json` and in the `elili-*`
   dependencies between them; `npm install` writes it to the lockfile. Date it in
   `CHANGELOG.md` and write `docs/RELEASE-NOTES-X.Y.Z.md`.
2. **The rehearsal**: everything but the upload.

   ```sh
   gh workflow run release.yml
   ```
3. **The tag**. The packages wait for the reviewer, then go out.

   ```sh
   git tag -a vX.Y.Z -m "Elili X.Y.Z" && git push origin vX.Y.Z
   ```
4. **The check**: `scripts/reproduce.sh vX.Y.Z` prints the SHA-256 of each
   tarball, to compare with those of the GitHub release.

A version on npm is permanent. If an upload fails midway, run the job again: a
package already there at that version is left alone.
