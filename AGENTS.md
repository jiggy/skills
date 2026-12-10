# Repository instructions

Distribute canonical, portable public skill bundles from Bonsai (including standalone experience-design), FLOW, Jig and Sley. Each source repository owns its skill instructions, references, examples, behavior and license terms. This repository owns only source selection, shared tooling, verification and distribution.

- Never hand-edit files under `skills/`. Fix the owning repository and refresh.
- Mirror complete allowlisted `skills/<name>/` directories, preserving bytes and executable modes. Do not copy repository-internal skills or execute source scripts.
- Preserve source licensing and provenance; never relicense mirrored material.
- Keep exact Git revisions in `sources.lock.json`. Validate all selected input and output trees before writes; reject unsafe paths, symlinks, invalid metadata, missing licenses and invalid entry-point links.
- Use topic branches and signed-off commits; leave merging to the maintainer. Only the serialized main refresh may publish generated bundles and the lock, after validation, via a normal fast-forward push.
- Pin Actions and reusable workflow callers to reviewed full commits. Use least privilege.

Use Node 22+, `npm ci --ignore-scripts`, `npm test`, `npm run sources`, and `npm run check`. Use `npm run refresh` to resolve source main revisions, then review and commit generated bundles and lock together.
