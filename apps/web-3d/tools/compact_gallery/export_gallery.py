"""Validate and non-destructively export compact gallery runtime GLBs.

The source ``.blend`` is never saved or rebuilt by this script.  Runtime files
are exported into a temporary directory, structurally validated, and then
promoted into ``public/assets/models/gallery/compact-v1`` only after every
requested file has passed validation.

Example::

    blender -b art-source/gallery/compact-v1/cloud-shadow-compact-gallery-v1.blend \
      --python tools/compact_gallery/export_gallery.py -- --profile all
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import bpy


SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from contract import OUTPUT_FILENAMES, RUNTIME_COLLECTIONS, project_root, runtime_model_dir  # noqa: E402
from optimize_glb import optimize_glb  # noqa: E402
from validate_glb import validate_file, validate_paths  # noqa: E402
from validate_scene import validate_scene  # noqa: E402


ROOT = project_root(__file__)
DEFAULT_OUTPUT_DIR = runtime_model_dir(ROOT)
DEFAULT_REPORT = ROOT / "qa-screenshots" / "compact-gallery-export-report.json"


def parse_args() -> argparse.Namespace:
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", choices=("desktop", "mobile", "all"), default="all")
    parser.add_argument("--asset", choices=("shell", "details", "hero", "all"), default="all")
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIR)
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    parser.add_argument("--skip-source-validation", action="store_true")
    return parser.parse_args(args)


def applies_to_profile(obj, profile: str) -> bool:
    declared = str(obj.get("runtimeProfile", "all")).lower()
    if profile == "desktop" and declared == "mobile":
        return False
    if profile == "mobile" and (declared == "desktop" or bool(obj.get("mobileExclude", False))):
        return False
    return True


def objects_for(asset: str, profile: str):
    objects = set()
    missing = []
    for collection_name in RUNTIME_COLLECTIONS[asset]:
        collection = bpy.data.collections.get(collection_name)
        if collection is None:
            missing.append(collection_name)
            continue
        for obj in collection.all_objects:
            # Cycles-only area/track lights remain in the authored lighting
            # collection so QA renders match the light-map bake.  They are not
            # part of the glTF runtime light budget.
            if bool(obj.get("runtimeExclude", False)):
                continue
            override = str(obj.get("runtimeAsset", asset)).lower()
            if override not in {asset, "all"}:
                continue
            if applies_to_profile(obj, profile):
                objects.add(obj)

    # An explicit split override may intentionally move an object across the
    # default collection-to-file mapping.
    for obj in bpy.data.objects:
        if (
            not bool(obj.get("runtimeExclude", False))
            and str(obj.get("runtimeAsset", "")).lower() == asset
            and applies_to_profile(obj, profile)
        ):
            objects.add(obj)
    if missing:
        raise RuntimeError(f"Missing runtime collections for {asset}: {', '.join(missing)}")

    # Preserve an animated hierarchy when a selected object has a parent inside
    # one of the same runtime collections.
    pending = list(objects)
    while pending:
        obj = pending.pop()
        if obj.parent and obj.parent not in objects and applies_to_profile(obj.parent, profile):
            objects.add(obj.parent)
            pending.append(obj.parent)
    return sorted(objects, key=lambda obj: obj.name)


def select_only(objects):
    if bpy.context.active_object and bpy.context.active_object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.hide_set(False)
        obj.hide_viewport = False
        obj.select_set(True)
    if objects:
        bpy.context.view_layer.objects.active = objects[0]


def export_one(asset: str, profile: str, destination: Path) -> dict:
    selected = objects_for(asset, profile)
    if not selected:
        raise RuntimeError(f"No objects selected for {asset}/{profile} export")
    select_only(selected)
    destination.parent.mkdir(parents=True, exist_ok=True)
    raw_destination = destination.with_name(f"raw-{destination.name}")
    if raw_destination.exists():
        raw_destination.unlink()
    bpy.ops.export_scene.gltf(
        filepath=str(raw_destination),
        check_existing=False,
        export_format="GLB",
        use_selection=True,
        export_extras=True,
        export_yup=True,
        # Export evaluated meshes so authored bevel detail reaches runtime.
        # Gallery animation is object-transform based, not armature based.
        export_apply=True,
        export_cameras=False,
        export_lights=asset == "shell",
        # Blender's default SPEC conversion multiplies authored watt values by
        # 683 (and divides local lights by 4*pi).  The gallery light rig was
        # art-directed in Blender's unitless energy range, so SPEC turns a
        # 0.72 sun into a 491.76 directional light and 1,000 W spots into
        # roughly 55,000 cd in Three.js.  COMPAT preserves the authored ratios
        # without that luminous-efficacy multiplier and avoids clipping the
        # pale museum surfaces to white at runtime.
        export_import_convert_lighting_mode="COMPAT",
        export_animations=asset == "hero",
        export_frame_range=True,
        export_force_sampling=False,
    )
    try:
        # The architectural Shell alone may retain selected 2K surfaces.
        # Optional Details/Hero packs stay at 1K to protect their independent
        # transfer budgets and mobile GPU memory.
        if profile == "desktop" and asset == "shell":
            texture_size = 2048
        elif profile == "mobile":
            texture_size = 512
        else:
            texture_size = 1024
        optimization = optimize_glb(
            raw_destination,
            destination,
            profile,
            texture_size,
            join_secondary=asset != "shell",
            # The 2K light atlas carries the large-space illumination read;
            # 1K normal maps retain enough surface frequency while keeping the
            # shared Shell under its independent 10 MiB transfer budget.
            normal_texture_size=1024 if asset == "shell" else texture_size,
            # Keep the five named runtime-contract families intact, but join
            # ordinary architectural render meshes by compatible material.
            join_shell=asset == "shell",
        )
        result = validate_file(destination)
        result["asset"] = asset
        result["profile"] = profile
        result["selectedObjects"] = len(selected)
        result["optimization"] = optimization
        return result
    finally:
        if raw_destination.exists():
            raw_destination.unlink()


def export_jobs(profile: str, asset: str):
    profiles = ("desktop", "mobile") if profile == "all" else (profile,)
    assets = ("shell", "details", "hero") if asset == "all" else (asset,)
    jobs = []
    filenames = set()
    for current_profile in profiles:
        for current_asset in assets:
            # Shell is a single shared contract file. Even a targeted mobile
            # export must use the desktop/shared filter and 1K texture policy,
            # otherwise it would silently overwrite the common file at 512px.
            effective_profile = "desktop" if current_asset == "shell" else current_profile
            filename = OUTPUT_FILENAMES[(current_asset, effective_profile)]
            # Desktop/mobile intentionally share Shell.
            if filename in filenames:
                continue
            filenames.add(filename)
            jobs.append((current_asset, effective_profile, filename))
    return jobs


def write_report(report, path: Path):
    path = path.resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    args = parse_args()
    output_dir = args.output_dir.resolve()
    report_path = args.report.resolve()
    source_results = {}
    if not args.skip_source_validation:
        profiles = ("desktop", "mobile") if args.profile == "all" else (args.profile,)
        for profile in profiles:
            result = validate_scene(profile)
            source_results[profile] = result
            if not result["ok"]:
                report = {"ok": False, "stage": "source-validation", "source": source_results, "exports": []}
                write_report(report, report_path)
                print(json.dumps(report, ensure_ascii=False, indent=2))
                raise SystemExit(1)

    temp_dir = output_dir / ".compact-gallery-export-tmp"
    temp_dir.mkdir(parents=True, exist_ok=True)
    export_results = []
    staged_exports = []
    promoted = []
    aggregate_result = None
    try:
        for asset, profile, filename in export_jobs(args.profile, args.asset):
            temp_path = temp_dir / filename
            if temp_path.exists():
                temp_path.unlink()
            result = export_one(asset, profile, temp_path)
            export_results.append(result)
            if not result["ok"]:
                raise RuntimeError(f"Export validation failed for {asset}/{profile}")

            # Keep the currently deployed set untouched until every requested
            # asset has exported and validated successfully.  In particular,
            # a late Hero failure must not leave a newly generated Shell paired
            # with yesterday's Details/Hero files.
            staged_exports.append((temp_path, output_dir / filename))

        # A full release is one runtime unit: shared Shell plus desktop/mobile
        # Details and Hero packs.  Validate completeness and aggregate transfer,
        # draw-call and triangle budgets while every candidate still lives in
        # the staging directory.  Nothing in ``public`` is replaced unless the
        # complete five-file set passes together.
        if args.profile == "all" and args.asset == "all":
            aggregate_result = validate_paths([temp_dir], require_complete=True)
            if not aggregate_result["ok"]:
                raise RuntimeError("Aggregate validation failed for the staged five-file runtime set")

        for temp_path, destination in staged_exports:
            temp_path.replace(destination)
            promoted.append(str(destination))
    except Exception as exc:
        report = {
            "ok": False,
            "stage": "export",
            "error": str(exc),
            "source": source_results,
            "exports": export_results,
            "aggregate": aggregate_result,
            "promoted": promoted,
        }
        write_report(report, report_path)
        print(json.dumps(report, ensure_ascii=False, indent=2))
        raise
    finally:
        for temporary in temp_dir.glob("*"):
            if temporary.is_file():
                temporary.unlink()
        try:
            temp_dir.rmdir()
        except OSError:
            pass

    report = {
        "ok": True,
        "stage": "complete",
        "source": source_results,
        "exports": export_results,
        "aggregate": aggregate_result,
        "promoted": promoted,
    }
    write_report(report, report_path)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
