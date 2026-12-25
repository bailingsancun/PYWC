import math
import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v22_full_gallery as base


ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v23-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v23-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"


def create_v23_collection():
    return base.create_collection("V23 building construction, operations, and life safety detail layer")


def add_area_light(name, pos, target, energy, size, lights):
    bpy.ops.object.light_add(type="AREA", location=base.three_loc(pos))
    obj = bpy.context.object
    obj.name = name
    obj.data.energy = energy
    obj.data.size = size
    base.point_at(obj, target)
    base.link_to(lights, obj)
    return obj


def add_service_label(name, text, pos, yaw, mats, collection, size=0.12):
    return base.add_label(name, text, pos, size, mats["paper_label"], yaw=yaw, collection=collection)


def build_V23_building_operations_layer(mats, collections):
    ops = collections["BuildingOperations"]
    arch = collections["Architecture"]
    spine = collections["Spine"]
    ceiling = collections["Ceiling"]
    forum = collections["Forum"]
    origin = collections["Origin"]
    craft = collections["Craft"]
    regions = collections["Regions"]
    characters = collections["Characters"]
    heritage = collections["Heritage"]
    ai = collections["AiLab"]
    lights = collections["Lights"]

    # Wall base, shadow reveals, and service joints make the hall read like built architecture.
    for side, x in [("west", -10.18), ("east", 10.18)]:
        base.add_box(f"V23_spine_{side}_continuous_black_shadow_baseboard", [x, 0.34, 31.5], [0.08, 0.18, 52], mats["black_steel"], collection=ops, bevel=0.002)
        base.add_box(f"V23_spine_{side}_warm_plinth_light_slot", [x * 0.996, 0.62, 31.5], [0.035, 0.035, 49], mats["warm_light"], collection=ops, bevel=0.001)
    for i, z in enumerate([57.5, 50.5, 43.5, 36.5, 29.5, 22.5, 15.5, 8.5], start=1):
        base.add_box(f"V23_spine_floor_removable_stone_access_panel_{i:02d}", [0, 0.131, z], [1.28, 0.014, 0.92], mats["dark_stone"], collection=ops, bevel=0.002)
        base.add_box(f"V23_spine_access_panel_black_gasket_{i:02d}", [0, 0.143, z], [1.46, 0.012, 1.08], mats["black_steel"], collection=ops, bevel=0.001)

    # Entry: thickness, real door hardware, and security desk details.
    for side, x in [("west", -9.96), ("east", 9.96)]:
        base.add_box(f"V23_entry_{side}_portal_recess_return_shadow_line", [x, 2.82, 58.2], [0.08, 4.85, 0.16], mats["black_steel"], collection=ops, bevel=0.002)
        base.add_box(f"V23_entry_{side}_brass_pull_handle_vertical", [x * 0.92, 2.32, 57.82], [0.07, 1.05, 0.06], mats["brass"], collection=ops, bevel=0.004)
    base.add_box("V23_entry_security_counter_backlit_ticket_slot", [-5.8, 1.18, 54.66], [3.2, 0.045, 0.05], mats["warm_light"], collection=ops, bevel=0.001)
    base.add_box("V23_entry_security_counter_black_kick_recess", [-5.8, 0.28, 54.72], [4.35, 0.16, 0.08], mats["black_steel"], collection=ops, bevel=0.003)
    base.add_box("V23_entry_accessible_turning_circle_floor_inlay", [6.2, 0.152, 55.6], [2.4, 0.012, 2.4], mats["brass"], collection=ops, bevel=0.001)

    # Ceiling systems: return-air slots, cable trays, sprinkler heads, and inspection hatches.
    for i, z in enumerate([54, 48, 42, 36, 30, 24, 18, 12], start=1):
        base.add_box(f"V23_spine_ceiling_black_return_air_slot_{i:02d}", [-5.7, 5.46, z], [2.2, 0.04, 0.12], mats["black_steel"], collection=ceiling, bevel=0.001)
        base.add_box(f"V23_spine_ceiling_brass_service_hatch_{i:02d}", [5.7, 5.47, z - 1.8], [0.9, 0.035, 0.58], mats["brass"], collection=ceiling, bevel=0.002)
        base.add_cylinder(f"V23_spine_ceiling_micro_sprinkler_head_{i:02d}", [0, 5.28, z - 0.9], 0.075, 0.035, mats["brass"], vertices=18, collection=ceiling, bevel=0.001)
    for label, x, z0, z1 in [("west", -7.8, 11, 58), ("east", 7.8, 11, 58)]:
        base.add_box(f"V23_spine_{label}_overhead_black_cable_tray", [x, 5.12, (z0 + z1) * 0.5], [0.18, 0.10, z1 - z0], mats["black_steel"], collection=ceiling, bevel=0.002)

    # Gallery operations and visitor signs: deliberately small, readable at close range.
    sign_specs = [
        ("origin_exit", "EXIT", [-21.0, 3.42, 29.5], -math.pi / 2, origin),
        ("craft_service", "STAFF", [79.05, 2.45, 55.0], math.pi / 2, craft),
        ("regions_access", "ACCESS", [41.2, 1.32, 18.2], -math.pi / 2, regions),
        ("characters_exit", "EXIT", [-22.6, 3.28, -23.8], -math.pi / 2, characters),
        ("heritage_quiet", "QUIET", [-7.2, 1.45, -29.0], math.pi, heritage),
        ("ai_ethics", "NOTICE", [45.0, 1.45, -29.1], math.pi, ai),
    ]
    for key, text, pos, yaw, col in sign_specs:
        base.add_box(f"V23_{key}_small_wall_sign_plate", pos, [0.72, 0.06, 0.28], mats["black_steel"], yaw=yaw, collection=ops, bevel=0.003)
        add_service_label(f"V23_{key}_small_wall_sign_text", text, [pos[0], pos[1] + 0.02, pos[2] + 0.08], yaw, mats, ops)
        base.add_box(f"V23_{key}_pin_warm_reading_tick", [pos[0], pos[1] - 0.22, pos[2] + 0.09], [0.46, 0.026, 0.032], mats["warm_light"], yaw=yaw, collection=col, bevel=0.001)

    # Exhibit case realism: seals, hinges, locks, feet, felt pads, label rails.
    for i, z in enumerate([44, 38, 32, 26, 20], start=1):
        base.add_box(f"V23_origin_wall_case_hinged_shadow_gap_{i:02d}", [-67.29, 2.45, z + 2.16], [0.035, 2.75, 0.05], mats["black_steel"], collection=origin, bevel=0.001)
        base.add_box(f"V23_origin_wall_case_brass_security_cam_pin_{i:02d}", [-66.9, 4.18, z - 1.75], [0.12, 0.08, 0.08], mats["brass"], collection=ops, bevel=0.002)
    for i, (x, z) in enumerate([(34, 51), (42.2, 51), (50.4, 51), (58.6, 51), (66.8, 51), (34, 39), (42.2, 39), (50.4, 39)], start=1):
        base.add_box(f"V23_craft_vitrine_black_shadow_reveal_under_glass_{i:02d}", [x, 1.79, z], [4.2, 0.035, 2.0], mats["black_steel"], collection=craft, bevel=0.001)
        base.add_box(f"V23_craft_vitrine_brass_case_lock_{i:02d}", [x - 2.05, 1.52, z - 0.98], [0.12, 0.1, 0.08], mats["brass"], collection=craft, bevel=0.003)
        base.add_box(f"V23_craft_vitrine_felt_artifact_pad_{i:02d}", [x, 1.81, z], [1.38, 0.025, 0.72], mats["archive_paper"], collection=craft, bevel=0.003)
    for i, x in enumerate([48, 57, 66, 75], start=1):
        for z in [17, 9]:
            base.add_box(f"V23_regions_case_label_rail_{i:02d}_{int(z):02d}", [x, 1.12, z - 2.2], [2.8, 0.04, 0.045], mats["warm_light"], collection=regions, bevel=0.001)
    for row, z in enumerate([-22, -29, -36], start=1):
        for i, x in enumerate([-72, -61.6, -51.2, -40.8, -30.4], start=1):
            base.add_box(f"V23_characters_case_top_hanger_clip_{row:02d}_{i:02d}", [x, 2.96, z + 0.28], [0.26, 0.055, 0.04], mats["brass"], collection=characters, bevel=0.002)
            base.add_box(f"V23_characters_case_base_accession_label_{row:02d}_{i:02d}", [x, 0.98, z + 0.42], [0.7, 0.04, 0.05], mats["paper_label"], collection=characters, bevel=0.001)
    for i, x in enumerate([-6, -0.2, 5.6, 11.4, 17.2, 23.0], start=1):
        base.add_box(f"V23_heritage_archive_door_soft_close_hinge_{i:02d}_upper", [x - 1.86, 2.92, -27.63], [0.08, 0.38, 0.04], mats["brass"], collection=heritage, bevel=0.002)
        base.add_box(f"V23_heritage_archive_door_soft_close_hinge_{i:02d}_lower", [x - 1.86, 1.46, -27.63], [0.08, 0.38, 0.04], mats["brass"], collection=heritage, bevel=0.002)
    for i in range(9):
        x = 49 + (i % 3) * 10
        z = -32 - (i // 3) * 8
        base.add_box(f"V23_ai_station_black_glass_bezel_service_screw_{i+1:02d}_l", [x - 1.82, 2.55, z - 0.76], [0.08, 0.08, 0.035], mats["brass"], collection=ai, bevel=0.002)
        base.add_box(f"V23_ai_station_black_glass_bezel_service_screw_{i+1:02d}_r", [x + 1.82, 2.55, z - 0.76], [0.08, 0.08, 0.035], mats["brass"], collection=ai, bevel=0.002)

    # Life safety and real occupancy cues, small enough not to become visual noise.
    for i, (x, z) in enumerate([(-8.8, 56), (8.8, 56), (-8.8, 18), (8.8, 18), (-18, -26), (32, -26)], start=1):
        base.add_box(f"V23_life_safety_floor_recessed_uplight_{i:02d}", [x, 0.155, z], [0.34, 0.022, 0.34], mats["warm_light"], collection=ops, bevel=0.002)
    for i, (x, z) in enumerate([(-9.75, 47), (9.75, 39), (-9.75, 23), (9.75, 15)], start=1):
        add_area_light(f"V23_render_spine_low_wall_graze_{i:02d}", [x * 0.82, 1.85, z], [x, 1.0, z], 42, 2.4, lights)
    add_area_light("V23_render_entry_reception_counter_soft_fill", [-5.8, 2.7, 56.0], [-5.8, 0.9, 54.8], 48, 3.2, lights)
    add_area_light("V23_render_forum_backwall_screen_even_fill", [0, 4.6, -3.2], [0, 2.5, -7.6], 54, 6.5, lights)


def rename_scene_version():
    for collection in bpy.data.collections:
        collection.name = collection.name.replace("V22", "V23")
    for obj in bpy.data.objects:
        obj.name = obj.name.replace("V22", "V23")
        for key in list(obj.keys()):
            if key == "V22Role":
                obj["V23Role"] = obj[key]
                del obj[key]
    for mesh in bpy.data.meshes:
        mesh.name = mesh.name.replace("V22", "V23")
    for material in bpy.data.materials:
        material.name = material.name.replace("V22", "V23")
    for camera in bpy.data.cameras:
        camera.name = camera.name.replace("V22", "V23")
    for light in bpy.data.lights:
        light.name = light.name.replace("V22", "V23")


def build_scene(render=False):
    base.setup_scene()
    mats = base.build_materials()
    collections = {
        "Architecture": base.create_collection("V22 visible architecture - contemporary eastern museum"),
        "Spine": base.create_collection("V22 public spine system"),
        "Ceiling": base.create_collection("V22 ceiling baffles and lanterns"),
        "Forum": base.create_collection("V22 central shadow theatre forum"),
        "Origin": base.create_collection("V22 origin sample exhibition zone"),
        "Craft": base.create_collection("V22 craft process exhibition zone"),
        "Regions": base.create_collection("V22 regional schools exhibition zone"),
        "Characters": base.create_collection("V22 character gallery exhibition zone"),
        "Heritage": base.create_collection("V22 living heritage exhibition zone"),
        "AiLab": base.create_collection("V22 generative lab exhibition zone"),
        "Refinement": base.create_collection("V22 final visual refinement layer"),
        "ArtifactDetail": base.create_collection("V22 close-range artifact detail layer"),
        "CuratorialPolish": base.create_collection("V22 curatorial polish and human scale detail layer"),
        "MaterialConstruction": base.create_collection("V22 material joints and construction detail layer"),
        "ExhibitLighting": base.create_collection("V22 exhibit lighting and readability layer"),
        "ContentCarrier": base.create_collection("V22 backend dynamic content carrier and wayfinding layer"),
        "ArchitecturalScale": base.create_collection("V22 construction scale, access, and hardware detail layer"),
        "MaterialTexture": base.create_collection("V22 procedural close-range material texture detail layer"),
        "VisitorReadability": base.create_collection("V22 visitor readability, wayfinding, and warm bounce layer"),
        "BuildingOperations": create_v23_collection(),
        "Protocol": base.create_collection("V22 runtime ANCHOR ZONE COLLISION SPAWN NAV protocol"),
        "Lights": base.create_collection("V22 render-only lighting"),
    }
    base.build_architecture(mats, collections)
    base.build_craft_zone(mats, collections)
    base.build_regions_zone(mats, collections)
    base.build_characters_zone(mats, collections)
    base.build_heritage_zone(mats, collections)
    base.build_ai_zone(mats, collections)
    base.build_V22_refinement_layer(mats, collections)
    base.build_V22_artifact_detail_layer(mats, collections)
    base.build_V22_curatorial_polish_layer(mats, collections)
    base.build_V22_material_construction_layer(mats, collections)
    base.build_V22_content_carrier_layer(mats, collections)
    base.build_V22_architectural_scale_layer(mats, collections)
    base.build_V22_material_texture_layer(mats, collections)
    base.build_V22_visitor_readability_layer(mats, collections)
    build_V23_building_operations_layer(mats, collections)
    base.build_protocol(mats, collections)
    base.build_V22_exhibit_lighting_layer(mats, collections)
    base.build_lighting(collections)
    rename_scene_version()
    if render:
        render_shots()
    return collections


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": base.add_render_camera("V23_camera_roofcut_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": base.add_render_camera("V23_camera_entry_ritual_axis", [0, 1.72, 63.2], [0, 2.95, 23], lens=24),
        "forum": base.add_render_camera("V23_camera_forum_shadow_theatre", [7.6, 1.95, 17.0], [0, 2.65, -7.4], lens=26),
        "origin": base.add_render_camera("V23_camera_origin_sample_section", [-24, 1.85, 42], [-59, 2.5, 30], lens=22),
        "craft": base.add_render_camera("V23_camera_craft_process_section", [26, 1.9, 53], [58, 2.4, 43], lens=22),
        "regions": base.add_render_camera("V23_camera_regions_map_section", [42, 1.9, 4.5], [64, 2.65, -10], lens=25),
        "characters": base.add_render_camera("V23_camera_characters_vitrine_section", [-78, 1.9, -31], [-40, 2.4, -40], lens=22),
        "heritage": base.add_render_camera("V23_camera_heritage_archive_section", [31, 1.9, -35], [8, 2.55, -56], lens=24),
        "ai": base.add_render_camera("V23_camera_ai_lab_section", [80, 1.95, -30], [58, 2.45, -54], lens=25),
    }

    ceiling = bpy.data.collections["V23 ceiling baffles and lanterns"]
    original_ceiling_render = {obj.name: obj.hide_render for obj in ceiling.objects}
    try:
        for obj in ceiling.objects:
            obj.hide_render = True
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v23-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        for obj in ceiling.objects:
            obj.hide_render = original_ceiling_render.get(obj.name, False)

    for key in ("entry", "forum", "origin", "craft", "regions", "characters", "heritage", "ai"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v23-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def export_files():
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    BLEND_PATH.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))
    bpy.ops.export_scene.gltf(
        filepath=str(MODEL_PATH),
        export_format="GLB",
        export_extras=True,
        export_apply=False,
        export_lights=True,
    )


def main():
    build_scene(render=True)
    export_files()
    print("V23 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v23-full-gallery-roofcut.png'}")


if __name__ == "__main__":
    main()
