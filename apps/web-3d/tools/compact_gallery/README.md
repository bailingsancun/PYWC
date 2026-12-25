# Compact gallery production pipeline

This directory replaces the historical `build_vXX` full-scene rebuild loop.
There are six deliberately separate operations:

1. `bootstrap_scene.py` creates the compact V1 source once. It refuses to
   overwrite an existing `.blend` or clear a non-pristine scene unless
   `--force` is explicitly supplied.
2. Blender/MCP edits the saved source file one collection at a time.
3. `validate_scene.py` checks collections, semantics, UVs, applied scale,
   textures, licenses, light counts, and desktop/mobile budgets.
4. `normalize_source_scene.py` provides a narrow, idempotent repair pass for
   applied scale, transparent-texture compression markers, mobile Hero
   exclusions, and the exact 24-anchor metadata contract. Run it only against
   the canonical saved source when validation reports one of those authored
   invariants.
5. `export_gallery.py` validates, exports Shell/Details/Hero into temporary
   files, applies Meshopt/KTX2 compression, validates their GLB structure, and atomically promotes them to the
   runtime directory. `render_qa.py` renders the nine non-runtime QA cameras.
6. `refine_spatial_layers.py` is the repeatable authored density pass. It only
   replaces its own `CSG_R2_` modules, moves the five named character roots to
   their dedicated shadow theatre, adds exactly three collision boxes, and
   reframes the six zone QA cameras. It does not touch semantic nodes.
7. `refine_tech_interior.py` adds the indoor technology-museum precision
   architecture layer. It only owns `CSG_R3_ARCH_*` objects, keeps the core
   construction in Shell, routes micro-detail to Details, and creates a second
   `CSG_LIGHTMAP_UV` set plus bake metadata for every new mesh.
7. `refine_baked_lighting.py` authors the indoor technology-museum lighting
   rig and bakes the architecture's diffuse direct/indirect light to a shared
   shell atlas. Its 34 AREA/SPOT sources are tagged `runtimeExclude` and never
   enter the GLB; only the joined fixture meshes and the established small
   COMPAT runtime rig are exported.

## First bootstrap

From `apps/web-3d`, using the actual Blender executable:

```powershell
& $Blender --background --python tools/compact_gallery/bootstrap_scene.py
```

The output is:

```text
art-source/gallery/compact-v1/cloud-shadow-compact-gallery-v1.blend
```

After that first run, do not rerun the bootstrap. Open this file through
Blender MCP and edit only the current production collection. Save a versioned
snapshot before a large change; do not create another `build_v63`-style script.

The optional `refine_hero_assets.py` pass is the one exception kept as a
repeatable authored module: it replaces only direct mesh children of the eight
named puppet roots in `CSG_30_Hero_Assets`, preserving root animation and every
other collection. It creates distinct scholar, dancer, guardian, clown and
mythical-beast silhouettes and is safe to rerun after a snapshot.

```powershell
$Source = 'art-source/gallery/compact-v1/cloud-shadow-compact-gallery-v1.blend'
& $Blender --background $Source `
  --python tools/compact_gallery/refine_hero_assets.py
```

The spatial-density pass is similarly idempotent. It must also run only after
a snapshot because it saves the canonical source scene:

```powershell
& $Blender --background $Source `
  --python tools/compact_gallery/refine_spatial_layers.py
```

The technology-museum interior pass is also idempotent and must be applied
after the spatial-density pass. Save a snapshot before running it:

```powershell
& $Blender --background $Source `
  --python tools/compact_gallery/refine_tech_interior.py
```

The R6 Origin sample replaces only the two Origin furniture meshes and its
existing collision proxy. Run it on a copied R5 stage first; it preserves all
24 anchors and every other zone:

```powershell
& $Blender --background $Stage `
  --python tools/compact_gallery/refine_origin_vitrine_r6.py
```

Once the Origin sample is present, the companion R6 furniture pass replaces
only the other five R4 furniture pairs and their matching collision proxies.
It keeps Origin, all 24 anchors and every Hero transform unchanged. Base
silhouettes remain mobile-safe; pulls, fixings, tools, handsets and controls
are exported only in the desktop precision layer:

```powershell
& $Blender --background $Stage `
  --python tools/compact_gallery/refine_zone_furniture_r6.py
```

The R6 central-court pass removes the six alternating paper blades and the
oversized R2 entry light-box. It replaces them with one continuous conservation
vitrine, a thin four-post bronze frame and a compact suspended identity rail;
the three animated Hero puppets and the semantic contract remain untouched:

```powershell
& $Blender --background $Stage `
  --python tools/compact_gallery/refine_central_court_r6.py
```

The R6 ceiling pass runs after the R3/R5 architecture and lighting passes. It
removes the superseded coffer/recess/halo/raft/canopy/HVAC layers and the old
four-track visible rig, then creates the continuous warm-white ceiling field,
one equipment seam and the paired six-head track system. Bake-only lights and
the 1 SUN + 8 SPOT runtime contract remain unchanged:

```powershell
& $Blender --background $Stage `
  --python tools/compact_gallery/refine_ceiling_r6.py
```

After architecture has reached a stable milestone, author and bake the hybrid
indoor light rig. `preview` is intended only for UV/bake diagnostics; promotion
requires the 2048 px, 160-sample `final` profile.

```powershell
& $Blender --background $Source `
  --python tools/compact_gallery/refine_baked_lighting.py -- `
  --stage all --quality final
```

The pass creates a dated source snapshot, saves
`art-source/gallery/compact-v1/textures/baked/csg_baked_shell_light_UASTC_2k.png`,
and records the bake resolution/samples on the scene. Rerunning it restores the
original palette materials before rebuilding the atlas, so light is never
baked on top of an older bake.

## Validation, QA, and export

```powershell
$Source = 'art-source/gallery/compact-v1/cloud-shadow-compact-gallery-v1.blend'

& $Blender --background $Source `
  --python tools/compact_gallery/normalize_source_scene.py

& $Blender --background $Source `
  --python tools/compact_gallery/validate_scene.py -- `
  --profile desktop `
  --report qa-screenshots/compact-gallery-scene-report.json

& $Blender --background $Source `
  --python tools/compact_gallery/render_qa.py

& $Blender --background $Source `
  --python tools/compact_gallery/export_gallery.py -- --profile all

python tools/compact_gallery/validate_glb.py `
  public/assets/models/gallery/compact-v1 --require-complete `
  --report qa-screenshots/compact-gallery-glb-report.json
```

`--profile desktop|mobile|all` and `--asset shell|details|hero|all` allow a
targeted export. Only the explicit normalization and Hero-refinement commands
save the source scene; validation and export never do.

Run `npm install` before export so the pinned `@gltf-transform/cli` tool is
available. Textured exports additionally require KTX-Software's `toktx`; the
exporter checks `TOKTX`, then `PATH`, then the pinned project-local install at
`.local-tools/ktx/install/bin/toktx.exe`. It fails closed when compression
tooling is missing and never promotes raw GLBs into `public/`.

On Windows, install the pinned/checksummed local copy without changing the
system installation:

```powershell
$ToktxLine = powershell -NoProfile -ExecutionPolicy Bypass -File tools/compact_gallery/install_ktx.ps1
$env:TOKTX = $ToktxLine -replace '^TOKTX=', ''
```

Normal maps and textures named with `_UASTC_` use UASTC. Name every transparent
base-colour texture with that marker. Remaining Base Color/ORM textures use
ETC1S. The shared Shell retains its 2K baked-light atlas while normal maps are
selectively capped at 1K; this keeps the light read crisp without spending the
10 MiB Shell budget on two high-frequency 2K normal maps.

Details and Hero exports are joined by compatible material after texture work
to meet draw-call budgets. Shell render meshes are also joined by compatible
material, but only after ordinary architecture names are stripped; the
SPAWN/NAV/ZONE/ANCHOR/COLLISION names and empty semantic leaves are restored and
revalidated before promotion. Animated Hero targets are retained and
revalidated after joining.

## Runtime split

| Runtime file | Source collections | Required behavior |
|---|---|---|
| Shell | Contract, Architecture, Collision, Lighting | Loads first; contains all semantic nodes and remains usable alone |
| Details | Exhibit Carriers, Props | Optional progressive enhancement |
| Hero | Hero Assets, Animation | Optional authored puppets and animation |

Shell is shared by desktop and mobile. Mobile Details/Hero exports omit objects
marked with `mobileExclude = true`, and may use mobile-only replacements marked
with `runtimeProfile = "mobile"`. An object can override its collection's split
with `runtimeAsset = "shell"|"details"|"hero"`.

## MCP edit gate

For every meaningful MCP batch:

1. Open the canonical source `.blend` and save a dated snapshot outside
   `public/`.
2. Modify one `CSG_*` collection only.
3. Keep semantic names and extras defined in `contract.py` unchanged.
4. Run source validation and render the affected fixed QA cameras.
5. Export only after validation is green. Never place `.blend`, raw textures,
   source references, or licenses under `public/`.
