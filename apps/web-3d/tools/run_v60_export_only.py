import time
import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v60_full_gallery as v60


ROOT = Path(__file__).resolve().parents[1]
LOG_PATH = ROOT / "qa-screenshots" / "v60-export-only-timing.log"


def log(message):
    line = f"{time.strftime('%H:%M:%S')} {message}"
    LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    with LOG_PATH.open("a", encoding="utf-8") as handle:
        handle.write(line + "\n")
    print(line, flush=True)


start = time.time()
LOG_PATH.write_text("", encoding="utf-8")
log("v60 export-only start")
v60.build_scene(render=False)
log(f"v60 build complete in {time.time() - start:.1f}s")
v60.export_files()
log(f"v60 export complete in {time.time() - start:.1f}s")
bpy.ops.wm.quit_blender()

