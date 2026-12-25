import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v22_full_gallery as base


ROOT = Path(__file__).resolve().parents[1]
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v29-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"


bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
SHOT_DIR.mkdir(parents=True, exist_ok=True)

cameras = {
    "regions": base.add_render_camera("V29_camera_regions_map_section", [42, 1.9, 4.5], [64, 2.65, -10], lens=25),
    "characters": base.add_render_camera("V29_camera_characters_vitrine_section", [-78, 1.9, -31], [-40, 2.4, -40], lens=22),
    "heritage": base.add_render_camera("V29_camera_heritage_archive_section", [31, 1.9, -35], [8, 2.55, -56], lens=24),
    "ai": base.add_render_camera("V29_camera_ai_lab_section", [80, 1.95, -30], [58, 2.45, -54], lens=25),
}

for key, camera in cameras.items():
    bpy.context.scene.camera = camera
    bpy.context.scene.render.filepath = str(SHOT_DIR / f"v29-full-gallery-{key}.png")
    bpy.ops.render.render(write_still=True)
