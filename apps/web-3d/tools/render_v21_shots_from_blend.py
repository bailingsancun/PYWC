import runpy
from pathlib import Path

import bpy


ROOT = Path(__file__).resolve().parents[1]
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v21-full-gallery.blend"


ns = runpy.run_path(str(ROOT / "tools" / "build_v21_full_gallery.py"))
bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))

collections = {
    "Ceiling": bpy.data.collections["V21 ceiling baffles and lanterns"],
}
ns["render_shots"](collections)
