# Architecture model

The **canonical** architecture model of sdd-cash-manager, as ArchiMate 3.2
YAML. Every other form, the Open Group exchange XML and the PlantUML / C4
diagrams, is generated from these files and committed.

```text
elements.yaml + relationships.yaml + views.yaml   (canonical, hand-edited)
   └─▶ scripts/model.sh build  ─▶ sdd-cash-manager.xml (validated)
         └─▶ scripts/model.sh render ─▶ diagrams/<layer>/<view>.puml / .svg
                                       └▶ diagrams/c4/{context,container}.puml / .svg
```

The load / validate / render logic is frictionless-architect's
[`modelling-specification`](https://github.com/wolffy-au/frictionless-architect/tree/main/platform/packages/modelling-specification)
package. It is installed into its own Poetry environment under `architecture/`
(see [`../pyproject.toml`](../pyproject.toml)), so the application's
dependencies and Python range are untouched. `scripts/model.sh` points it at
this directory through `FRICTIONLESS_MODEL_DIR`, names the model
`sdd-cash-manager`, and sets the C4 system in focus to `SDD Cash Manager`.

## Regenerate

```bash
scripts/model.sh all              # build + render: the usual edit loop
scripts/model.sh build            # YAML -> sdd-cash-manager.xml, then validate
scripts/model.sh render           # XML -> every .puml / .svg
scripts/model.sh render --check   # exit 1 if a committed diagram is stale (CI)
scripts/model.sh check-derived    # advisory: explicit edges a chain already implies
scripts/model.sh viewpoints list  # standard viewpoint slugs for views.yaml
```

The first run installs the environment. The package tracks frictionless-architect's
`main` branch; `poetry.lock` pins the resolved commit, and
`poetry update --directory architecture` moves it forward. A newer
package can change the rendered output, so rerun `render` after an update
and commit the diagrams with it.

## Files

| File | Contents |
|---|---|
| `elements.yaml` | Every element: `type` / `id` / `name` / `desc?` / `context?` / `props?` |
| `relationships.yaml` | Every relationship: `type` / `source` / `target` / `label?` / `props?` |
| `views.yaml` | View scoping: `id` / `name` / `members` and/or `include_types` / `viewpoint?` / `diagram` / `exclude_elements?` |
| `sdd-cash-manager.xml` | **Generated** Open Group exchange format. Committed, never hand-edited |
| `diagrams/` | **Generated** `.puml` / `.svg`, one subdirectory per layer, plus `c4/` |
| `gh-roadmap/` | **Generated** from GitHub by `import_gh_roadmap.py`: milestones, releases and milestoned issues as an implementation & migration layer. Never hand-edited |
| `import_gh_roadmap.py` | The GitHub importer, ported from frictionless-architect. Run it through `scripts/refresh_gh_roadmap.sh` |

## GitHub roadmap layer

`scripts/refresh_gh_roadmap.sh` reads GitHub through `gh` and regenerates
`gh-roadmap/{elements,relationships,views}.yaml`, then rebuilds and re-renders.
The build merges that directory automatically. It sits alongside the
hand-authored section F; nothing links the two.

| GitHub | ArchiMate |
|---|---|
| Milestone | Plateau (`plat-<title>-<n>`), plus one `migration/plat-…` view each |
| Release | Deliverable (`del-release-<tag>`), realizing the plateaus whose work it shipped |
| Open or unreleased work in a milestone | Deliverable `del-<milestone>-<n>-unreleased` |
| Issue with a milestone | WorkPackage (`wp-<title>-gh-<n>`), realizing its deliverable |
| Sub-issue | Aggregation from the parent work package |
| Blocked by | Triggering from the blocker (lifted to plateaus across milestones) |

Issues without a milestone aren't imported, so put roadmap work in a
milestone. `scripts/refresh_gh_roadmap.sh --check` (run by
`pre_push_checks.sh`) fails when GitHub has moved on since the last import.

## Schema

- **`type`**: a bare ArchiMate 3.2 concept name (`Capability`,
  `ApplicationComponent`, `Realization`, …), case-insensitive. A typo is a
  build error.
- **`id`**: a stable kebab id, hashed to a deterministic UUID so a rebuild
  never churns identifiers or diagrams. **Never renumber a live id.**
  Prefixes say what an element is: `stk-`, `drv-`, `asm-`, `goal-`, `out-`,
  `prn-`, `con-`, `req-`, `cap-`, `vs-`, `act-`, `bp-`, `bo-`, `sys-`, `ac-`,
  `ai-`, `as-`, `do-`, `node-`, `sw-`, `art-`, `tp-`, `plat-`, `gap-`,
  `wp-`, `del-`.
- **`name` / `desc`**: top-level keys. Double-quote a value that contains
  `#`, which YAML otherwise reads as the start of a comment.
- **`context`**: the bounded context: `accounts`, `transactions`,
  `reconciliation`, or `platform` for the shared kernel (API host, `lib/`,
  technology). Required on application, technology and business-object
  elements; the generated Context Map view draws one box per context.
- **`props`**: string to string.
  - `c4`: overrides the C4 projection (`system`, `container`, `containerDb`,
    `person`, `external`, `ignore`). See the `diagram-c4` skill's mapping
    reference.
  - `status: planned`: specified but not yet on `develop`.
  - `access_type` (`Read` / `Write` / `ReadWrite`) on `Access` relationships.
  - `c4-technology` on a relationship sets the C4 edge's technology.
- **`viewpoint`** on a view: a standard viewpoint slug. The build fails on a
  concept the viewpoint doesn't allow. `custom` is a deliberate cross-layer
  escape hatch.

## Model contents

| Section | What | Views |
|---|---|---|
| **A. Motivation** | Stakeholders, drivers, assessments, the goal and outcomes, the constitution's principles, constraints from `specs/NONFUNCTIONALS.md`, and the functional requirements from `specs/PROJECT_SPECIFICATION.md` | `vision/`: stakeholder, motivation, requirements realization |
| **B. Strategy** | Capabilities realizing the requirements, and the *Keep Books Reconciled* value stream they serve | `strategy/value-stream` |
| **C. Business** | The account holder, their four processes, and the business objects those processes touch | `business/process-cooperation` |
| **D. Application** | The `SDD Cash Manager` system grouping (C4 system), the FastAPI container and its routers, services and shared library, the application services, and the data objects in `models/` | `application/`: structure, usage, information structure; `c4/` |
| **E. Technology** | The local host, Uvicorn, the SQL database and its artifact, and the CI quality gates | `technology/`: runtime, deployment, CI quality gates |
| **F. Implementation & Migration** | Baseline (API only) and target (API plus web workspace) plateaus, the UI gap, and the 006 UI makeover and tooling-migration work packages; plus the generated GitHub roadmap layer | `migration/roadmap`; `migration/plat-*` (generated) |

The `overview/` views show the layered picture and the context map.

## Reading direction

Every diagram reads top-down, from stakeholders to technology:

```text
stakeholder -> driver -> assessment -> goal <- outcome <- principle <- requirement
  <- capability / value stream <- business process <- application service
  <- application component <- artifact / node
```

The renderer draws Realization, Influence and Serving with the target above
the source, and Association with the source above the target. So:

- **Motivation spine**: Stakeholder -> Driver -> Assessment -> Goal are
  Associations, written from the more abstract element to the more concrete
  one.
- **Below the goal**: write edges from the concrete element up to what it
  realizes. Outcomes realize the goal, principles realize their outcome, and
  requirements and constraints realize their principle, or their outcome when
  no principle covers them. Don't add a requirement -> outcome edge when the
  requirement already realizes a principle above that outcome; it would be
  derived.
- **Avoid sideways Influence** (driver -> principle, principle -> requirement,
  constraint -> requirement). It is drawn upwards, which puts the more
  concrete element above the abstract one and breaks the flow.
- The layered overview includes the *Keep Books Reconciled* value stream
  because it is the strategy-layer bridge: it realizes the outcome, and the
  capabilities serve its stages.

Requirements and capabilities marked `status: planned` (reports, QIF import)
come from `specs/PROJECT_SPECIFICATION.md` and are not realized by any
component yet. That gap is deliberate and visible in the requirements view.

## Accepted exceptions

`Serving ac-api -> act-account-holder` is implied by the REST interface
chain, but C4 drops the interface. The direct edge keeps the container
diagram's user relationship. It is recorded in `check_derived.py`'s
`ACCEPTED_EXCEPTIONS`.
