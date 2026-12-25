import sys
import time
from pathlib import Path

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v57_full_gallery as v57


ROOT = Path(__file__).resolve().parents[1]
LOG_PATH = ROOT / "qa-screenshots" / "v57-export-only-timing.log"


def log(message):
    line = f"{time.strftime('%H:%M:%S')} {message}"
    print(line, flush=True)
    with LOG_PATH.open("a", encoding="utf-8") as handle:
        handle.write(line + "\n")


LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
LOG_PATH.write_text("", encoding="utf-8")

started = time.perf_counter()
log("start build_scene")
v57.build_scene(render=False)
log(f"done build_scene {time.perf_counter() - started:.2f}s")

started = time.perf_counter()
log("start export_files")
v57.export_files()
log(f"done export_files {time.perf_counter() - started:.2f}s")
