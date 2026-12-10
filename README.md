# Jiggy skills

One catalog for independently authored agent skills. Each product owns its complete portable public skill; this repository mirrors the exact bundle at a recorded upstream revision.

## Install

Choose from the family, install all, or select a specific skill:

```sh
npx skills add jiggy/skills
npx skills add jiggy/skills --all
npx skills add jiggy/skills --skill bonsai
```

| Skill | Canonical source |
| --- | --- |
| [Bonsai](skills/bonsai/SKILL.md) — product commitments, behavior verification and retained complexity | [jiggy/bonsai](https://github.com/jiggy/bonsai/tree/main/skills/bonsai) |
| [Experience design](skills/experience-design/SKILL.md) — route consequential experience decisions to specialized disciplines | [jiggy/bonsai](https://github.com/jiggy/bonsai/tree/main/skills/experience-design) |
| [FLOW](skills/flow/SKILL.md) — portable Flows | [jiggy/flow](https://github.com/jiggy/flow/tree/main/skills/flow) |
| [Jig](skills/jig/SKILL.md) — agent workflows and application integrations | [jiggy/jig](https://github.com/jiggy/jig/tree/main/skills/jig) |
| [Sley](skills/sley/SKILL.md) — in-process workflow graphs | [jiggy/sley](https://github.com/jiggy/sley/tree/main/skills/sley) |

Direct installation from each owner remains supported, e.g. `npx skills add jiggy/bonsai --skill bonsai`. For manual installation copy the entire skill directory, including references and licenses. Skills provide guidance, not runtime installation or authorization.

## Ownership and synchronization

Edit instructions, references and product-specific generation in the owning repository. Never hand-edit a central snapshot. [sources.json](sources.json) lists approved directories; [sources.lock.json](sources.lock.json) identifies immutable upstream revisions. Multiple public skills from a single owner share one source revision and checkout. Shared tooling lives here; product repositories remain independently developable.

Use Node 22+ and Git:

```sh
npm ci --ignore-scripts
npm test
npm run sources
npm run build
npm run check
```

`npm run sources` checks out locked revisions into ignored .sources directories. `npm run build` copies complete bundles; `npm run check` is read-only and checks exact bytes and executable modes against the checked-out inputs. `npm run refresh` resolves source main branches, rebuilds and updates the lock after a successful build. Review and commit the lock and snapshots together. No upstream scripts or dependency installs execute.

The central hourly and manual refresh needs no cross-repository secret. The optional [reusable notifier](.github/workflows/notify.yml) can request an immediate refresh with a fine-grained token scoped to jiggy/skills Contents: write. Pin callers to a reviewed full commit. Dispatch payloads cannot select sources or commands.

Read-only CI also exercises the pinned skills CLI against the catalog and each locked owner checkout, comparing installed directories. Only a successful validated refresh publishes a new snapshot; failures leave the published revision unchanged. Fix invalid inputs upstream. Removing a skill from the catalog requires a reviewed change, including removal of its old generated directory. Match the guidance with the installed product version.

## Shared validation

The [portable skill validator](scripts/validate.mjs) checks the selected bundle's metadata, entry-point links, license presence, and safe file inventory. It does not execute bundled code, assess product correctness, or replace source-specific reference freshness tests.

Owners can reuse the [composite action](.github/actions/validate-skill/action.yml) in their existing read-only CI, after checkout and Node 22+ setup. Pin the action to the reviewed catalog commit:

```yaml
- uses: jiggy/skills/.github/actions/validate-skill@REVIEWED_FULL_COMMIT_SHA
  with:
    name: bonsai
```

Direct source development and installation do not depend on central synchronization.

## Licensing

Each skill retains the source repository's terms. See [LICENSE.md](LICENSE.md), [LICENSES.md](LICENSES.md) and [repository instructions](AGENTS.md).
