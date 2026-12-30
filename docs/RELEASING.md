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

## npm without a token

npm plans to stop tokens like `NPM_TOKEN` from publishing in early 2027. Its
replacement, a trusted publisher, is dropped if it has not published within two
days of its creation: create it when a release is ready to be tagged. As an owner
of the packages, with npm 11.15 or later:

```sh
npm login
for package in elili-core elili-graphology elili-view; do
  npm trust github "$package" --repo kionowo/elili --file release.yml --env release --allow-publish
done
```

The workflow needs no change: npm uses the trusted publisher first, and the token
only if that fails. Once a release has gone out this way, delete the secret and
its line in `release.yml`, revoke the token, and in each package's settings choose
*Require two-factor authentication and disallow tokens*.

## If something fails

A version on npm is permanent. If an upload fails midway, run the job again: a
package already there at that version is left alone.
