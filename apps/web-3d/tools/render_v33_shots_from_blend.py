import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v33_full_gallery as v33


ROOT = Path(__file__).resolve().parents[1]
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v33-full-gallery.blend"


bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
v33.render_shots()
