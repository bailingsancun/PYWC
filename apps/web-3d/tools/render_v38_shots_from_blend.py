import sys
from pathlib import Path

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import bpy
import build_v38_full_gallery as v38


ROOT = Path(__file__).resolve().parents[1]
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v38-full-gallery.blend"


bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
v38.render_shots()
