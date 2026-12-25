import runpy
import time
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
LOG_PATH = ROOT / "qa-screenshots" / "v21-export-only-timing.log"


def log(message):
    line = f"{time.strftime('%H:%M:%S')} {message}"
    print(line, flush=True)
    with LOG_PATH.open("a", encoding="utf-8") as handle:
        handle.write(line + "\n")


LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
LOG_PATH.write_text("", encoding="utf-8")

ns = runpy.run_path(str(ROOT / "tools" / "build_v21_full_gallery.py"))
log("loaded build script")
ns["setup_scene"]()
log("setup scene")
mats = ns["build_materials"]()
log("materials")

collections = {
    "Architecture": ns["create_collection"]("V21 visible architecture - contemporary eastern museum"),
    "Spine": ns["create_collection"]("V21 public spine system"),
    "Ceiling": ns["create_collection"]("V21 ceiling baffles and lanterns"),
    "Forum": ns["create_collection"]("V21 central shadow theatre forum"),
    "Origin": ns["create_collection"]("V21 origin sample exhibition zone"),
    "Craft": ns["create_collection"]("V21 craft process exhibition zone"),
    "Regions": ns["create_collection"]("V21 regional schools exhibition zone"),
    "Characters": ns["create_collection"]("V21 character gallery exhibition zone"),
    "Heritage": ns["create_collection"]("V21 living heritage exhibition zone"),
    "AiLab": ns["create_collection"]("V21 generative lab exhibition zone"),
    "Refinement": ns["create_collection"]("V21 final visual refinement layer"),
    "ArtifactDetail": ns["create_collection"]("V21 close-range artifact detail layer"),
    "CuratorialPolish": ns["create_collection"]("V21 curatorial polish and human scale detail layer"),
    "MaterialConstruction": ns["create_collection"]("V21 material joints and construction detail layer"),
    "ExhibitLighting": ns["create_collection"]("V21 exhibit lighting and readability layer"),
    "ContentCarrier": ns["create_collection"]("V21 backend dynamic content carrier and wayfinding layer"),
    "ArchitecturalScale": ns["create_collection"]("V21 construction scale, access, and hardware detail layer"),
    "MaterialTexture": ns["create_collection"]("V21 procedural close-range material texture detail layer"),
    "Protocol": ns["create_collection"]("V21 runtime ANCHOR ZONE COLLISION SPAWN NAV protocol"),
    "Lights": ns["create_collection"]("V21 render-only lighting"),
}
log("collections")

steps = [
    "build_architecture",
    "build_craft_zone",
    "build_regions_zone",
    "build_characters_zone",
    "build_heritage_zone",
    "build_ai_zone",
    "build_V21_refinement_layer",
    "build_V21_artifact_detail_layer",
    "build_V21_curatorial_polish_layer",
    "build_V21_material_construction_layer",
    "build_V21_content_carrier_layer",
    "build_V21_architectural_scale_layer",
    "build_V21_material_texture_layer",
    "build_protocol",
    "build_V21_exhibit_lighting_layer",
]

for step in steps:
    started = time.perf_counter()
    log(f"start {step}")
    ns[step](mats, collections)
    log(f"done {step} {time.perf_counter() - started:.2f}s")

started = time.perf_counter()
log("start build_lighting")
ns["build_lighting"](collections)
log(f"done build_lighting {time.perf_counter() - started:.2f}s")

log("before export")
ns["export_files"]()
log("exported")
