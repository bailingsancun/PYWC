"""Render every fixed compact-gallery QA camera without exporting it."""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

import bpy


SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from contract import project_root  # noqa: E402


ROOT = project_root(__file__)
DEFAULT_OUTPUT = ROOT / "qa-screenshots" / "compact-v1"


def parse_args():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--width", type=int, default=1600)
    parser.add_argument("--height", type=int, default=900)
    parser.add_argument("--camera", action="append", help="Render only this exact camera name; repeatable")
    return parser.parse_args(args)


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def main():
    args = parse_args()
    qa = bpy.data.collections.get("CSG_90_QA")
    if qa is None:
        raise RuntimeError("Missing CSG_90_QA collection")
    cameras = sorted((obj for obj in qa.all_objects if obj.type == "CAMERA"), key=lambda obj: obj.name)
    if args.camera:
        allowed = set(args.camera)
        cameras = [camera for camera in cameras if camera.name in allowed]
    if not cameras:
        raise RuntimeError("No matching QA cameras")

    output_dir = args.output_dir.resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.resolution_x = args.width
    scene.render.resolution_y = args.height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    for camera in cameras:
        scene.camera = camera
        output = output_dir / f"{slug(camera.name)}.png"
        scene.render.filepath = str(output)
        bpy.ops.render.render(write_still=True)
        print(f"QA_RENDER={output}")


if __name__ == "__main__":
    main()
