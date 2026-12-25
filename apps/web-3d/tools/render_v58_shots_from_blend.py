import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v58_full_gallery as v58


ROOT = Path(__file__).resolve().parents[1]
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v58-full-gallery.blend"

bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
v58.render_shots()
bpy.ops.wm.quit_blender()
