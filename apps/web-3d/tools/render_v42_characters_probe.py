import sys
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[1]
TOOLS = ROOT / "tools"
if str(TOOLS) not in sys.path:
    sys.path.insert(0, str(TOOLS))

import build_v37_full_gallery as v37
import build_v42_full_gallery as v42


BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v42-full-gallery.blend"
SHOT_PATH = ROOT / "qa-screenshots" / "v42-full-gallery-characters-probe.png"


def main():
    bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
    v42.v30.set_open_hours_render_settings()
    camera = v37.add_render_camera(
        "V42_camera_characters_probe_current_state",
        [-30, 1.82, -27.6],
        [-65, 2.35, -48.0],
        lens=24,
    )
    bpy.context.scene.camera = camera
    bpy.context.scene.render.filepath = str(SHOT_PATH)
    bpy.ops.render.render(write_still=True)
    print(f"PROBE_RENDER={SHOT_PATH}", flush=True)


if __name__ == "__main__":
    main()
