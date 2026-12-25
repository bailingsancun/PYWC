import math
import shutil
import sys
from pathlib import Path

import bpy

CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

import build_v22_full_gallery as base
import build_v28_full_gallery as v28
import build_v30_full_gallery as v30
import build_v37_full_gallery as v37
import build_v42_full_gallery as v42
import build_v54_full_gallery as v54


ROOT = Path(__file__).resolve().parents[1]
SOURCE_BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v54-full-gallery.blend"
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v55-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v55-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"
DEBUG_LOG_PATH = SHOT_DIR / "v55-build-debug.log"
V55_ASSET_DIR = ROOT / "public" / "assets" / "textures" / "gallery" / "v55"
TEXTURE_ROOT = V55_ASSET_DIR / "polyhaven"
V55_ASSET_RECORD = V55_ASSET_DIR / "EXTERNAL_ASSETS.md"

PROTECTED_PREFIXES = ("ANCHOR_", "ZONE_", "COLLISION_", "SPAWN_", "NAV_")


ZONE_SPECS = [
    ("origin", "01 ORIGIN", "west", [-34.0, 32.0], [-7.2, 32.0], [-33.0, 32.0], [26.0, 20.0]),
    ("craft", "02 CRAFT", "east", [34.0, 41.0], [7.2, 41.0], [33.0, 41.0], [26.0, 20.0]),
    ("regions", "03 REGIONS", "east", [34.0, 8.0], [7.2, 8.0], [33.0, 8.0], [24.0, 18.0]),
    ("characters", "04 CHARACTERS", "west", [-34.0, -38.0], [-7.2, -38.0], [-33.0, -38.0], [26.0, 20.0]),
    ("heritage", "05 HERITAGE", "west", [-27.0, -52.0], [-7.2, -52.0], [-27.0, -52.0], [24.0, 16.0]),
    ("ai", "06 AI LAB", "east", [34.0, -42.5], [7.2, -42.5], [33.0, -42.5], [24.0, 18.0]),
]


def debug_log(message):
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    with DEBUG_LOG_PATH.open("a", encoding="utf-8") as handle:
        handle.write(message + "\n")
    print(message, flush=True)


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def mat_once(name, color, roughness=0.72, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    return base.mat_principled(name, color, roughness, metallic, alpha, emission, emission_strength)


def assign(obj, material):
    if obj.type == "MESH" and hasattr(obj.data, "materials"):
        obj.data.materials.clear()
        obj.data.materials.append(material)
    return obj


def active_object():
    obj = getattr(bpy.context, "object", None)
    if obj is None:
        obj = bpy.context.view_layer.objects.active
    if obj is None:
        raise RuntimeError("Blender did not expose an active object after add operation")
    return obj


def link_to(collection, obj):
    for existing in list(obj.users_collection):
        existing.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def ensure_active(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def add_box(name, pos, size, material, collection, bevel=0.0, yaw=0.0, shadow=True):
    bpy.ops.mesh.primitive_cube_add(size=1, location=base.three_loc(pos), rotation=(0, 0, 0))
    obj = active_object()
    obj.name = name
    obj.data.name = f"{name}_mesh"
    obj.dimensions = base.three_dims(size)
    ensure_active(obj)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler[2] = yaw
    assign(obj, material)
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = shadow
    elif hasattr(obj, "cast_shadow"):
        obj.cast_shadow = shadow
    if bevel > 0:
        mod = obj.modifiers.new("real museum edge bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 3 if bevel >= 0.035 else 2
        mod.affect = "EDGES"
        obj.modifiers.new("weighted museum normals", "WEIGHTED_NORMAL")
    if collection:
        link_to(collection, obj)
    return obj


def add_cylinder(name, pos, radius, height, material, collection, vertices=48, bevel=0.0, yaw=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=height, location=base.three_loc(pos), rotation=(0, 0, 0))
    obj = active_object()
    obj.name = name
    obj.data.name = f"{name}_mesh"
    obj.rotation_euler[2] = yaw
    assign(obj, material)
    if bevel > 0:
        mod = obj.modifiers.new("soft rim bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.affect = "EDGES"
        obj.modifiers.new("weighted normals", "WEIGHTED_NORMAL")
    link_to(collection, obj)
    return obj


def add_label(name, text, pos, size, material, collection, yaw=0.0, align="CENTER"):
    bpy.ops.object.text_add(location=base.three_loc(pos), rotation=(math.radians(90), 0, yaw))
    obj = active_object()
    obj.name = name
    obj.data.name = f"{name}_curve"
    obj.data.body = text
    obj.data.align_x = align
    obj.data.align_y = "CENTER"
    obj.data.size = size
    obj.data.extrude = 0.01
    assign(obj, material)
    link_to(collection, obj)
    return obj


def add_area_light(name, pos, target, energy, size, collection):
    bpy.ops.object.light_add(type="AREA", location=base.three_loc(pos))
    obj = active_object()
    obj.name = name
    obj.data.energy = energy
    obj.data.size = size
    if hasattr(obj.data, "use_shadow"):
        obj.data.use_shadow = False
    base.point_at(obj, target)
    link_to(collection, obj)
    return obj


def is_protocol_object(obj):
    return obj.name.startswith(PROTECTED_PREFIXES)


def safe_remove_object(obj):
    if is_protocol_object(obj):
        return False
    data = getattr(obj, "data", None)
    bpy.data.objects.remove(obj, do_unlink=True)
    if data and getattr(data, "users", 0) == 0:
        for bucket in (bpy.data.meshes, bpy.data.curves, bpy.data.lights, bpy.data.cameras):
            try:
                if data.name in bucket:
                    bucket.remove(data)
                    break
            except TypeError:
                pass
    return True


def three_position(obj):
    return [obj.location.x, obj.location.z, -obj.location.y]


def set_material_inputs(material, *, base_color=None, roughness=None, metallic=None, alpha=None, emission=None, emission_strength=None):
    if base_color is not None:
        material.diffuse_color = base_color
    if alpha is not None:
        material.diffuse_color = (
            material.diffuse_color[0],
            material.diffuse_color[1],
            material.diffuse_color[2],
            alpha,
        )
        material.blend_method = "BLEND" if alpha < 1 else "OPAQUE"
        material.use_screen_refraction = alpha < 1
    if not material.use_nodes:
        return
    principled = material.node_tree.nodes.get("Principled BSDF")
    if not principled:
        return
    if base_color is not None and "Base Color" in principled.inputs:
        principled.inputs["Base Color"].default_value = base_color
    if roughness is not None and "Roughness" in principled.inputs:
        principled.inputs["Roughness"].default_value = roughness
    if metallic is not None and "Metallic" in principled.inputs:
        principled.inputs["Metallic"].default_value = metallic
    if alpha is not None and "Alpha" in principled.inputs:
        principled.inputs["Alpha"].default_value = alpha
    if emission is not None and "Emission Color" in principled.inputs:
        principled.inputs["Emission Color"].default_value = emission
    if emission_strength is not None and "Emission Strength" in principled.inputs:
        principled.inputs["Emission Strength"].default_value = emission_strength


def texture_path(asset_id, suffix_candidates):
    tex_dir = TEXTURE_ROOT / asset_id / "textures"
    for suffix in suffix_candidates:
        path = tex_dir / f"{asset_id}_{suffix}_1k.jpg"
        if path.exists():
            return path
    return None


def load_texture(asset_id, suffix_candidates, non_color=False):
    path = texture_path(asset_id, suffix_candidates)
    if not path:
        return None
    image = bpy.data.images.load(str(path), check_existing=True)
    if non_color:
        image.colorspace_settings.name = "Non-Color"
    return image


def create_polyhaven_material(
    name,
    asset_id,
    color,
    *,
    normal_strength=0.12,
    roughness=0.78,
    metallic=0.0,
    alpha=1.0,
    base_suffixes=("diff", "col"),
    rough_suffixes=("rough",),
    arm_suffixes=("arm",),
):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing

    material = mat_once(name, color, roughness=roughness, metallic=metallic, alpha=alpha)
    material["assetSource"] = "Poly Haven"
    material["assetId"] = asset_id
    material["assetLicense"] = "CC0"
    material["assetUse"] = "V55 architectural cleanup material, no dynamic exhibit content baked"

    if not material.use_nodes:
        return material
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    principled = nodes.get("Principled BSDF")
    if not principled:
        return material

    base_image = load_texture(asset_id, base_suffixes, non_color=False)
    if base_image and "Base Color" in principled.inputs:
        tex = nodes.new("ShaderNodeTexImage")
        tex.name = f"{asset_id}_base_1k"
        tex.image = base_image
        tex.extension = "REPEAT"
        links.new(tex.outputs["Color"], principled.inputs["Base Color"])

    normal_image = load_texture(asset_id, ("nor_gl", "nor"), non_color=True)
    if normal_image and "Normal" in principled.inputs:
        normal_tex = nodes.new("ShaderNodeTexImage")
        normal_tex.name = f"{asset_id}_normal_1k"
        normal_tex.image = normal_image
        normal_tex.extension = "REPEAT"
        normal = nodes.new("ShaderNodeNormalMap")
        normal.inputs["Strength"].default_value = normal_strength
        links.new(normal_tex.outputs["Color"], normal.inputs["Color"])
        links.new(normal.outputs["Normal"], principled.inputs["Normal"])

    rough_image = load_texture(asset_id, rough_suffixes, non_color=True)
    if rough_image and "Roughness" in principled.inputs:
        rough_tex = nodes.new("ShaderNodeTexImage")
        rough_tex.name = f"{asset_id}_rough_1k"
        rough_tex.image = rough_image
        rough_tex.extension = "REPEAT"
        links.new(rough_tex.outputs["Color"], principled.inputs["Roughness"])

    arm_image = load_texture(asset_id, arm_suffixes, non_color=True)
    if arm_image:
        arm_tex = nodes.new("ShaderNodeTexImage")
        arm_tex.name = f"{asset_id}_arm_1k"
        arm_tex.image = arm_image
        arm_tex.extension = "REPEAT"
        sep = nodes.new("ShaderNodeSeparateColor")
        links.new(arm_tex.outputs["Color"], sep.inputs["Color"])
        if "Green" in sep.outputs and "Roughness" in principled.inputs:
            links.new(sep.outputs["Green"], principled.inputs["Roughness"])
        if "Blue" in sep.outputs and "Metallic" in principled.inputs:
            links.new(sep.outputs["Blue"], principled.inputs["Metallic"])

    return material


def build_v55_mats():
    mats = v54.build_v54_mats()
    mats.update(
        {
            "wall_pbr": create_polyhaven_material(
                "V55 PolyHaven beige_wall_001 refined warm museum plaster - CC0 PBR",
                "beige_wall_001",
                (0.86, 0.80, 0.70, 1),
                normal_strength=0.10,
                roughness=0.88,
            ),
            "concrete_panel_pbr": create_polyhaven_material(
                "V55 PolyHaven concrete_panels controlled architectural wall slabs - CC0 PBR",
                "concrete_panels",
                (0.54, 0.52, 0.48, 1),
                normal_strength=0.11,
                roughness=0.86,
            ),
            "ceiling_pbr": create_polyhaven_material(
                "V55 PolyHaven ceiling_interior unified acoustic ceiling panels - CC0 PBR",
                "ceiling_interior",
                (0.30, 0.28, 0.24, 1),
                normal_strength=0.10,
                roughness=0.90,
            ),
            "wood_pbr": create_polyhaven_material(
                "V55 PolyHaven fine_grained_wood dark oriental woodwork - CC0 PBR",
                "fine_grained_wood",
                (0.24, 0.14, 0.075, 1),
                normal_strength=0.16,
                roughness=0.62,
                base_suffixes=("col", "diff"),
            ),
            "granite_pbr": create_polyhaven_material(
                "V55 PolyHaven granite_tile honed stone plinths and route floor - CC0 PBR",
                "granite_tile",
                (0.58, 0.56, 0.52, 1),
                normal_strength=0.09,
                roughness=0.82,
            ),
            "metal_pbr": create_polyhaven_material(
                "V55 PolyHaven metal_plate satin black steel hardware - CC0 PBR",
                "metal_plate",
                (0.020, 0.019, 0.017, 1),
                normal_strength=0.08,
                roughness=0.62,
                metallic=0.42,
            ),
            "deep_black": mat_once("V55 disciplined matte black steel reveals", (0.014, 0.013, 0.011, 1), roughness=0.72, metallic=0.24),
            "warm_brass": mat_once("V55 muted brushed brass route and hardware", (0.48, 0.36, 0.18, 1), roughness=0.70, metallic=0.38),
            "warm_lens": mat_once(
                "V55 warm museum diffuser lens",
                (1.0, 0.82, 0.50, 0.46),
                roughness=0.48,
                alpha=0.46,
                emission=(1.0, 0.62, 0.32, 1),
                emission_strength=0.72,
            ),
            "lantern_glass": mat_once(
                "V55 square lantern frosted warm glass",
                (0.98, 0.86, 0.58, 0.42),
                roughness=0.56,
                alpha=0.42,
                emission=(0.92, 0.56, 0.28, 1),
                emission_strength=0.88,
            ),
            "route_cyan": mat_once(
                "V55 restrained cyan branch route glass inlay",
                (0.035, 0.28, 0.32, 0.32),
                roughness=0.42,
                alpha=0.32,
                emission=(0.018, 0.16, 0.19, 1),
                emission_strength=0.30,
            ),
            "screen_vellum": mat_once(
                "V55 translucent vellum shadow screen",
                (0.95, 0.84, 0.58, 0.38),
                roughness=0.70,
                alpha=0.38,
                emission=(0.58, 0.32, 0.12, 1),
                emission_strength=0.22,
            ),
            "transparent_proxy": mat_once("V55 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), roughness=1.0, alpha=0.0),
        }
    )
    for key in ("glass", "frosted"):
        if key in mats:
            set_material_inputs(mats[key], base_color=(0.82, 0.92, 0.88, 0.24), roughness=0.18, alpha=0.24)
    return mats


def remove_legacy_visual_noise():
    removed = 0
    remove_tokens = (
        "ceiling",
        "roof",
        "baffle",
        "lantern",
        "route",
        "wayfinding",
        "portal",
        "wallwash",
        "wall_washer",
        "washer_readability",
        "warm_wash",
        "lightbox",
        "low_washer",
        "wash_light",
        "track_rail",
        "adjustable_spot",
        "overhead",
        "cable_tray",
        "shadow_slit",
        "curatorial_rail",
        "skirting",
        "pinstripe",
        "panel_reveal",
        "visible_grain_line",
        "vertical_walnut_lattice",
        "horizontal_shadow_rail",
        "main_axis_brass_floor_line",
        "cross_brass_inlay",
        "dark_edge_line",
        "brass_threshold_inlay",
        "threshold_floor_shadow_inlay",
        "carrier_spine",
        "index_shadow_tick",
        "flush_mount_screw",
        "hanger_clip",
        "accession_label",
        "visitor_stay_point",
        "upper_shadow_reveal",
        "service_hatch",
        "return_air",
        "sprinkler",
        "brass_removable",
        "render_",
        "camera_",
        "side_vellum_depth",
        "intro_walnut_grain",
        "threshold_side_front_room",
        "low_vitrine_micro_shadow",
    )
    seat_tokens = ("seat", "bench", "chair", "stool", "backrest", "sidecrescent", "setback")
    corridor_tokens = ("vitrine", "cabinet", "artifact", "plinth", "table", "marker", "panel", "block", "pod")
    for obj in list(bpy.data.objects):
        if is_protocol_object(obj):
            continue
        lower = obj.name.lower()
        if obj.type == "LIGHT":
            if safe_remove_object(obj):
                removed += 1
            continue
        should_remove = any(token in lower for token in remove_tokens)
        if "forum" in lower and any(token in lower for token in seat_tokens):
            should_remove = True
        if "wall" in lower and not any(keep in lower for keep in ("wallcase", "case", "screen")):
            should_remove = True
        if obj.type == "MESH":
            x, y, z = three_position(obj)
            if abs(x) < 3.8 and -6.0 < z < 62.0 and any(token in lower for token in corridor_tokens):
                should_remove = True
        if should_remove and safe_remove_object(obj):
            removed += 1
    debug_log(f"V55 removed legacy visual noise objects: {removed}")


def retint_remaining_legacy_geometry(mats):
    changed = 0
    for obj in bpy.data.objects:
        if obj.type != "MESH" or is_protocol_object(obj):
            continue
        lower = obj.name.lower()
        material = None
        if "glass" in lower or "frosted" in lower:
            material = mats.get("glass")
        elif "brass" in lower or "label" in lower or "lock" in lower:
            material = mats["warm_brass"]
        elif "black" in lower or "steel" in lower or "shadow" in lower:
            material = mats["deep_black"]
        elif "wood" in lower or "walnut" in lower or "cabinet" in lower:
            material = mats["wood_pbr"]
        elif "stone" in lower or "floor" in lower or "plinth" in lower or "base" in lower:
            material = mats["granite_pbr"]
        elif "wall" in lower or "plaster" in lower:
            material = mats["wall_pbr"]
        if material:
            assign(obj, material)
            changed += 1
    debug_log(f"V55 retinted remaining legacy geometry with V55 materials: {changed}")


def route_segment(name, start, end, mats, collection, *, width=0.12, material=None, y=0.355):
    sx, sz = start
    ex, ez = end
    dx = ex - sx
    dz = ez - sz
    length = math.hypot(dx, dz)
    if length <= 0.001:
        return
    cx = (sx + ex) * 0.5
    cz = (sz + ez) * 0.5
    yaw = -math.atan2(dz, dx)
    material = material or mats["warm_brass"]
    add_box(f"{name}_black_recess_for_single_clear_route", [cx, y - 0.012, cz], [length + 0.20, 0.014, width + 0.10], mats["deep_black"], collection, bevel=0.002, yaw=yaw, shadow=False)
    add_box(f"{name}_continuous_inlaid_line", [cx, y + 0.002, cz], [length, 0.018, width], material, collection, bevel=0.002, yaw=yaw, shadow=False)


def add_nav_node(name, pos, yaw, pitch=-0.035, nav_type="v55RoutePause"):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.34
    empty.location = base.three_loc(pos)
    empty.rotation_euler[2] = yaw
    empty["yaw"] = yaw
    empty["pitch"] = pitch
    empty["navType"] = nav_type
    empty["V55Role"] = "singleSpineAndBranchRoute"
    bpy.context.scene.collection.objects.link(empty)
    return empty


def add_collision_proxy(name, pos, size, mats, collection):
    obj = add_box(name, pos, size, mats["transparent_proxy"], collection, bevel=0.0, shadow=False)
    obj.hide_render = True
    obj.hide_viewport = False
    obj.display_type = "WIRE"
    obj["runtimeRole"] = "protocolProxyHiddenByFrontend"
    obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"
    return obj


def add_clean_floor_and_route_system(mats, architecture, route):
    add_box("V55_main_spine_single_continuous_granite_floor_runner", [0, 0.305, 0], [14.6, 0.040, 116.0], mats["granite_pbr"], architecture, bevel=0.012, shadow=False)
    add_box("V55_main_spine_quiet_center_ivory_floor_field", [0, 0.328, 0], [9.6, 0.018, 112.0], mats["wall_pbr"], architecture, bevel=0.008, shadow=False)

    route_segment("V55_route_primary_spine_from_entry_to_forum_and_south", [0, 56.0], [0, -56.0], mats, route, width=0.13, material=mats["warm_brass"])
    add_label("V55_route_floor_label_primary_spine", "MAIN SPINE", [-1.10, 0.382, 49.0], 0.12, mats["warm_brass"], route, yaw=0, align="LEFT")

    for idx, z in enumerate([50, 38, 26, 14, 2, -10, -22, -34, -46], start=1):
        add_box(f"V55_main_spine_floor_ordered_decision_tick_{idx:02d}_west", [-2.25, 0.372, z], [1.15, 0.016, 0.045], mats["warm_brass"], route, bevel=0.001, shadow=False)
        add_box(f"V55_main_spine_floor_ordered_decision_tick_{idx:02d}_east", [2.25, 0.372, z], [1.15, 0.016, 0.045], mats["warm_brass"], route, bevel=0.001, shadow=False)

    for key, label, side, end, start, center, size in ZONE_SPECS:
        accent = mats["route_cyan"] if key in {"regions", "ai"} else mats["warm_brass"]
        sx, sz = start
        ex, ez = end
        length = abs(ex - sx)
        cx = (sx + ex) * 0.5
        add_box(f"V55_branch_{key}_calm_stone_floor_link", [cx, 0.318, sz], [length + 1.0, 0.032, 4.35], mats["granite_pbr"], architecture, bevel=0.010, shadow=False)
        add_box(f"V55_branch_{key}_inner_ivory_floor_field", [cx, 0.342, sz], [length + 0.4, 0.018, 2.70], mats["wall_pbr"], architecture, bevel=0.006, shadow=False)
        route_segment(f"V55_route_branch_to_{key}", start, end, mats, route, width=0.11, material=accent)
        label_x = ex + (-1.35 if side == "west" else 1.35)
        add_label(f"V55_route_floor_label_{key}", label, [label_x, 0.384, ez + 1.05], 0.115, accent, route, yaw=0, align="CENTER")
        yaw = -math.pi / 2 if side == "east" else math.pi / 2
        add_nav_node(f"NAV_V55_{key}_branch_decision_pause", [(sx + ex) * 0.5, 1.62, sz], yaw)


def add_entry_sequence(mats, architecture, lights):
    add_box("V55_entry_forecourt_black_steel_outer_portal_header", [0, 4.85, 60.8], [12.4, 0.42, 0.32], mats["metal_pbr"], architecture, bevel=0.012)
    add_box("V55_entry_forecourt_black_steel_outer_portal_west_jamb", [-6.2, 2.95, 60.8], [0.36, 4.30, 0.32], mats["metal_pbr"], architecture, bevel=0.012)
    add_box("V55_entry_forecourt_black_steel_outer_portal_east_jamb", [6.2, 2.95, 60.8], [0.36, 4.30, 0.32], mats["metal_pbr"], architecture, bevel=0.012)
    add_box("V55_entry_deep_fine_wood_lintel_under_roof", [0, 5.35, 56.5], [10.8, 0.32, 1.10], mats["wood_pbr"], architecture, bevel=0.015)
    for idx, x in enumerate([-5.35, -4.35, -3.35, 3.35, 4.35, 5.35], start=1):
        add_box(f"V55_entry_ordered_vertical_wood_screen_fin_{idx:02d}", [x, 2.75, 54.9], [0.16, 4.15, 0.26], mats["wood_pbr"], architecture, bevel=0.008)
    add_box("V55_entry_west_translucent_shadow_side_screen", [-3.75, 2.65, 53.95], [2.45, 2.45, 0.050], mats["screen_vellum"], architecture, bevel=0.006, shadow=False)
    add_box("V55_entry_east_translucent_shadow_side_screen", [3.75, 2.65, 53.95], [2.45, 2.45, 0.050], mats["screen_vellum"], architecture, bevel=0.006, shadow=False)
    add_box("V55_entry_clear_centerline_threshold_gap_marker", [0, 0.370, 53.95], [2.95, 0.016, 0.070], mats["warm_brass"], architecture, bevel=0.001, shadow=False)
    add_label("V55_entry_small_brass_museum_identity", "CLOUD SHADOW", [0, 4.15, 53.88], 0.23, mats["warm_brass"], architecture, yaw=0)
    add_area_light("V55_render_entry_soft_warm_threshold_key", [0, 5.45, 56.0], [0, 1.0, 47.5], 150, 6.5, lights)


def add_unified_walls(mats, architecture):
    for side, x, face_x in [("west", -7.2, -6.98), ("east", 7.2, 6.98)]:
        add_box(f"V55_spine_{side}_continuous_refined_plaster_wall_plane", [x, 2.92, 0], [0.34, 5.28, 116.0], mats["wall_pbr"], architecture, bevel=0.006)
        add_box(f"V55_spine_{side}_honed_granite_low_base_plinth", [face_x, 0.72, 0], [0.18, 0.62, 114.0], mats["granite_pbr"], architecture, bevel=0.006)
        add_box(f"V55_spine_{side}_continuous_black_shadow_reveal_above_base", [face_x, 1.08, 0], [0.045, 0.070, 114.0], mats["deep_black"], architecture, bevel=0.001)
        add_box(f"V55_spine_{side}_warm_low_wallwash_lens_recess", [face_x, 1.23, 0], [0.034, 0.050, 108.0], mats["warm_lens"], architecture, bevel=0.001, shadow=False)

        for idx, z in enumerate(range(-48, 49, 12), start=1):
            add_box(f"V55_spine_{side}_controlled_vertical_panel_joint_{idx:02d}", [face_x, 3.05, z], [0.052, 4.34, 0.040], mats["deep_black"], architecture, bevel=0.001)
        for idx, z in enumerate([-42, -18, 6, 30, 54], start=1):
            add_box(f"V55_spine_{side}_fine_grained_wood_curatorial_band_{idx:02d}", [face_x, 3.82, z], [0.068, 0.13, 8.40], mats["wood_pbr"], architecture, bevel=0.004)

    for key, label, side, end, start, center, size in ZONE_SPECS:
        cx, cz = center
        sx, sz = size
        wall_h = 5.15
        omit_side = "east" if side == "west" else "west"
        if omit_side != "west":
            add_box(f"V55_zone_{key}_west_refined_wall_plane", [cx - sx * 0.5, 2.85, cz], [0.32, wall_h, sz], mats["wall_pbr"], architecture, bevel=0.006)
        if omit_side != "east":
            add_box(f"V55_zone_{key}_east_refined_wall_plane", [cx + sx * 0.5, 2.85, cz], [0.32, wall_h, sz], mats["wall_pbr"], architecture, bevel=0.006)
        add_box(f"V55_zone_{key}_north_concrete_panel_wall", [cx, 2.85, cz + sz * 0.5], [sx, wall_h, 0.32], mats["concrete_panel_pbr"], architecture, bevel=0.006)
        add_box(f"V55_zone_{key}_south_concrete_panel_wall", [cx, 2.85, cz - sz * 0.5], [sx, wall_h, 0.32], mats["concrete_panel_pbr"], architecture, bevel=0.006)
        add_box(f"V55_zone_{key}_back_wall_low_black_shadow_base", [cx, 0.68, cz + sz * 0.5 - 0.18], [sx - 1.4, 0.46, 0.12], mats["deep_black"], architecture, bevel=0.002)
        add_label(f"V55_zone_{key}_threshold_wall_label", label, [end[0], 3.50, end[1]], 0.16, mats["warm_brass"], architecture, yaw=(math.pi / 2 if side == "west" else -math.pi / 2))


def add_unified_ceiling_system(mats, architecture, lights):
    add_box("V55_global_sealed_high_acoustic_roof_plane", [0, 7.12, 0], [128.0, 0.20, 136.0], mats["ceiling_pbr"], architecture, bevel=0.004)
    add_box("V55_global_black_steel_roof_edge_fascia_west", [-64.1, 6.75, 0], [0.28, 0.82, 136.0], mats["deep_black"], architecture, bevel=0.003)
    add_box("V55_global_black_steel_roof_edge_fascia_east", [64.1, 6.75, 0], [0.28, 0.82, 136.0], mats["deep_black"], architecture, bevel=0.003)
    add_box("V55_global_black_steel_roof_edge_fascia_north", [0, 6.75, 68.1], [128.0, 0.82, 0.28], mats["deep_black"], architecture, bevel=0.003)
    add_box("V55_global_black_steel_roof_edge_fascia_south", [0, 6.75, -68.1], [128.0, 0.82, 0.28], mats["deep_black"], architecture, bevel=0.003)

    add_box("V55_spine_single_flat_acoustic_ceiling_tray", [0, 6.58, 0], [11.4, 0.16, 116.0], mats["ceiling_pbr"], architecture, bevel=0.006)
    add_box("V55_spine_west_black_ceiling_cove_clean_line", [-5.92, 6.38, 0], [0.16, 0.34, 114.0], mats["deep_black"], architecture, bevel=0.003)
    add_box("V55_spine_east_black_ceiling_cove_clean_line", [5.92, 6.38, 0], [0.16, 0.34, 114.0], mats["deep_black"], architecture, bevel=0.003)

    for idx, x in enumerate([-3.90, -2.85, -1.80, -0.75, 0.75, 1.80, 2.85, 3.90], start=1):
        add_box(f"V55_spine_long_fine_wood_ceiling_slat_{idx:02d}", [x, 6.30, 0], [0.12, 0.12, 108.0], mats["wood_pbr"], architecture, bevel=0.004)

    for idx, z in enumerate([50, 38, 26, 14, 2, -10, -22, -34, -46], start=1):
        add_box(f"V55_spine_ordered_black_track_light_bar_{idx:02d}_west", [-4.90, 6.16, z], [0.18, 0.10, 3.90], mats["metal_pbr"], architecture, bevel=0.004)
        add_box(f"V55_spine_ordered_black_track_light_bar_{idx:02d}_east", [4.90, 6.16, z], [0.18, 0.10, 3.90], mats["metal_pbr"], architecture, bevel=0.004)
        add_box(f"V55_spine_square_lantern_frosted_diffuser_{idx:02d}", [0, 6.05, z], [1.05, 0.10, 1.05], mats["lantern_glass"], architecture, bevel=0.012, shadow=False)
        add_box(f"V55_spine_square_lantern_black_steel_frame_{idx:02d}_north", [0, 6.10, z + 0.59], [1.24, 0.10, 0.06], mats["deep_black"], architecture, bevel=0.002)
        add_box(f"V55_spine_square_lantern_black_steel_frame_{idx:02d}_south", [0, 6.10, z - 0.59], [1.24, 0.10, 0.06], mats["deep_black"], architecture, bevel=0.002)
        add_box(f"V55_spine_square_lantern_black_steel_frame_{idx:02d}_west", [-0.59, 6.10, z], [0.06, 0.10, 1.24], mats["deep_black"], architecture, bevel=0.002)
        add_box(f"V55_spine_square_lantern_black_steel_frame_{idx:02d}_east", [0.59, 6.10, z], [0.06, 0.10, 1.24], mats["deep_black"], architecture, bevel=0.002)
        add_area_light(f"V55_render_square_lantern_even_warm_pool_{idx:02d}", [0, 5.95, z], [0, 0.8, z], 92, 4.8, lights)

    for key, label, side, end, start, center, size in ZONE_SPECS:
        cx, cz = center
        sx, sz = size
        add_box(f"V55_zone_{key}_single_clean_acoustic_ceiling_field", [cx, 6.55, cz], [sx + 1.2, 0.14, sz + 1.2], mats["ceiling_pbr"], architecture, bevel=0.006)
        add_box(f"V55_zone_{key}_black_track_front_edge", [cx, 6.22, cz - sz * 0.35], [sx - 2.0, 0.10, 0.16], mats["metal_pbr"], architecture, bevel=0.004)
        add_area_light(f"V55_render_zone_{key}_clean_ceiling_soft_fill", [cx, 5.92, cz], [cx, 1.2, cz], 118 if key not in {"ai", "regions"} else 98, 7.2, lights)


def add_threshold_portals(mats, architecture, lights):
    for key, label, side, end, start, center, size in ZONE_SPECS:
        x, z = end
        sign = -1 if side == "west" else 1
        yaw = math.pi / 2 if side == "west" else -math.pi / 2
        accent = mats["route_cyan"] if key in {"regions", "ai"} else mats["warm_brass"]
        add_box(f"V55_threshold_{key}_black_steel_left_jamb", [x, 2.95, z - 2.25], [0.22, 4.18, 0.18], mats["metal_pbr"], architecture, bevel=0.008)
        add_box(f"V55_threshold_{key}_black_steel_right_jamb", [x, 2.95, z + 2.25], [0.22, 4.18, 0.18], mats["metal_pbr"], architecture, bevel=0.008)
        add_box(f"V55_threshold_{key}_fine_wood_lintel", [x, 5.02, z], [0.26, 0.24, 5.05], mats["wood_pbr"], architecture, bevel=0.008)
        add_box(f"V55_threshold_{key}_frosted_shadow_direction_blade", [x - sign * 0.11, 3.10, z], [0.050, 0.74, 2.35], mats["screen_vellum"], architecture, bevel=0.006, shadow=False)
        add_box(f"V55_threshold_{key}_brass_floor_decision_bar", [x - sign * 0.24, 0.370, z], [0.060, 0.018, 4.24], accent, architecture, bevel=0.001, shadow=False)
        add_label(f"V55_threshold_{key}_short_vertical_label", label, [x - sign * 0.18, 3.34, z], 0.115, accent, architecture, yaw=yaw)
        add_area_light(f"V55_render_threshold_{key}_disciplined_warm_readability", [x - sign * 1.6, 4.85, z], [x - sign * 0.2, 1.2, z], 52, 4.4, lights)


def add_forum_theater_clean_order(mats, architecture, lights):
    add_box("V55_forum_clear_open_stone_viewing_floor", [0, 0.352, 6.0], [13.2, 0.030, 11.0], mats["granite_pbr"], architecture, bevel=0.018, shadow=False)
    add_box("V55_forum_warm_ivory_inner_performance_floor", [0, 0.380, 6.0], [10.8, 0.018, 8.3], mats["wall_pbr"], architecture, bevel=0.012, shadow=False)
    add_box("V55_forum_center_brass_sightline_axis", [0, 0.404, 5.4], [0.105, 0.016, 10.2], mats["warm_brass"], architecture, bevel=0.001, shadow=False)
    for idx, z in enumerate([9.4, 7.8, 6.2, 4.6, 3.0], start=1):
        add_box(f"V55_forum_ordered_standing_pause_floor_tick_{idx:02d}_west", [-2.10, 0.415, z], [1.25, 0.014, 0.040], mats["warm_brass"], architecture, bevel=0.001, shadow=False)
        add_box(f"V55_forum_ordered_standing_pause_floor_tick_{idx:02d}_east", [2.10, 0.415, z], [1.25, 0.014, 0.040], mats["warm_brass"], architecture, bevel=0.001, shadow=False)
    add_box("V55_forum_shadow_play_wide_translucent_screen", [0, 2.62, -0.72], [9.4, 3.35, 0.070], mats["screen_vellum"], architecture, bevel=0.010, shadow=False)
    add_box("V55_forum_black_steel_screen_frame_top", [0, 4.38, -0.78], [10.1, 0.16, 0.14], mats["metal_pbr"], architecture, bevel=0.004)
    add_box("V55_forum_black_steel_screen_frame_bottom", [0, 0.86, -0.78], [10.1, 0.16, 0.14], mats["metal_pbr"], architecture, bevel=0.004)
    add_box("V55_forum_black_steel_screen_frame_west", [-5.10, 2.62, -0.78], [0.16, 3.70, 0.14], mats["metal_pbr"], architecture, bevel=0.004)
    add_box("V55_forum_black_steel_screen_frame_east", [5.10, 2.62, -0.78], [0.16, 3.70, 0.14], mats["metal_pbr"], architecture, bevel=0.004)
    add_box("V55_forum_west_acoustic_wall_panel_clean", [-6.35, 2.82, 5.4], [0.22, 4.75, 11.4], mats["concrete_panel_pbr"], architecture, bevel=0.006)
    add_box("V55_forum_east_acoustic_wall_panel_clean", [6.35, 2.82, 5.4], [0.22, 4.75, 11.4], mats["concrete_panel_pbr"], architecture, bevel=0.006)
    add_area_light("V55_render_forum_screen_soft_back_warm_glow", [0, 4.50, -1.60], [0, 2.4, 2.8], 185, 5.8, lights)
    add_area_light("V55_render_forum_viewing_floor_even_warm_fill", [0, 5.52, 6.2], [0, 0.7, 6.0], 145, 8.2, lights)
    add_nav_node("NAV_V55_forum_clear_standing_shadow_theater_pause", [0, 1.62, 8.8], 0.0, nav_type="forumStandingPause")


def add_refined_showcases(mats, architecture):
    showcase_specs = [
        ("origin", -35.5, 32.0, math.pi / 2, 4),
        ("craft", 35.5, 41.0, -math.pi / 2, 4),
        ("regions", 35.5, 8.0, -math.pi / 2, 3),
        ("characters", -35.5, -38.0, math.pi / 2, 4),
        ("heritage", -28.5, -52.0, math.pi / 2, 3),
        ("ai", 35.5, -42.5, -math.pi / 2, 3),
    ]
    for key, x, z, yaw, count in showcase_specs:
        for idx in range(count):
            offset = (idx - (count - 1) * 0.5) * 3.10
            zz = z + offset
            add_box(f"V55_{key}_refined_wallcase_black_steel_outer_frame_{idx+1:02d}", [x, 2.28, zz], [0.32, 2.80, 2.48], mats["metal_pbr"], architecture, bevel=0.006)
            add_box(f"V55_{key}_refined_wallcase_warm_linen_back_panel_{idx+1:02d}", [x - math.copysign(0.030, x), 2.32, zz], [0.050, 2.22, 2.05], mats["wall_pbr"], architecture, bevel=0.003)
            add_box(f"V55_{key}_refined_wallcase_low_iron_glass_front_{idx+1:02d}", [x - math.copysign(0.18, x), 2.32, zz], [0.030, 2.18, 2.00], mats["glass"], architecture, bevel=0.004, shadow=False)
            add_box(f"V55_{key}_refined_wallcase_granite_kick_plinth_{idx+1:02d}", [x - math.copysign(0.12, x), 0.74, zz], [0.22, 0.46, 2.34], mats["granite_pbr"], architecture, bevel=0.004)
            add_box(f"V55_{key}_refined_wallcase_warm_caption_rail_{idx+1:02d}", [x - math.copysign(0.20, x), 1.15, zz], [0.035, 0.12, 1.72], mats["warm_brass"], architecture, bevel=0.002)
            add_box(f"V55_{key}_refined_wallcase_micro_lock_pin_{idx+1:02d}", [x - math.copysign(0.22, x), 2.24, zz - 0.92], [0.035, 0.080, 0.060], mats["warm_brass"], architecture, bevel=0.002)

    for idx, (x, z) in enumerate([(-2.8, 31.0), (2.8, 41.0), (-2.8, -38.0), (2.8, -42.5)], start=1):
        add_box(f"V55_spine_edge_low_glass_vitrine_black_base_{idx:02d}", [x, 0.78, z], [2.60, 0.58, 1.26], mats["metal_pbr"], architecture, bevel=0.010)
        add_box(f"V55_spine_edge_low_glass_vitrine_frosted_case_{idx:02d}", [x, 1.30, z], [2.38, 0.86, 1.08], mats["glass"], architecture, bevel=0.012, shadow=False)
        add_box(f"V55_spine_edge_low_glass_vitrine_warm_linen_pad_{idx:02d}", [x, 1.02, z], [2.12, 0.050, 0.88], mats["wall_pbr"], architecture, bevel=0.004)


def add_runtime_collision_alignment(mats, architecture):
    add_collision_proxy("COLLISION_V55_main_spine_visible_west_wall_alignment", [-7.22, 2.70, 0], [0.28, 5.10, 116.0], mats, architecture)
    add_collision_proxy("COLLISION_V55_main_spine_visible_east_wall_alignment", [7.22, 2.70, 0], [0.28, 5.10, 116.0], mats, architecture)
    add_collision_proxy("COLLISION_V55_forum_screen_alignment_proxy", [0, 2.50, -0.78], [10.2, 3.55, 0.20], mats, architecture)


def add_v55_light_balance(lights):
    scene = bpy.context.scene
    scene.view_settings.exposure = 1.18
    scene.view_settings.gamma = 1.0
    if scene.world:
        scene.world.color = (0.22, 0.19, 0.15)

    add_area_light("V55_render_main_spine_soft_even_ambient_lift", [0, 6.35, 12.0], [0, 1.0, 0], 180, 18.0, lights)
    add_area_light("V55_render_entry_to_forum_not_dark_fill", [0, 5.85, 36.0], [0, 1.1, 26.0], 142, 12.0, lights)
    add_area_light("V55_render_south_gallery_balanced_lift", [0, 5.85, -32.0], [0, 1.1, -34.0], 128, 12.0, lights)
    for idx, z in enumerate([42, 24, 6, -12, -30, -48], start=1):
        add_area_light(f"V55_render_west_wall_washer_ordered_{idx:02d}", [-5.45, 4.20, z], [-6.95, 1.6, z], 42, 3.8, lights)
        add_area_light(f"V55_render_east_wall_washer_ordered_{idx:02d}", [5.45, 4.20, z], [6.95, 1.6, z], 42, 3.8, lights)


def add_v55_architectural_cleanup_layer():
    mats = build_v55_mats()
    architecture = create_collection("V55 architectural cleanup walls ceiling route and showcases")
    route = create_collection("V55 single spine and branch route system")
    lights = create_collection("V55 render-only disciplined museum lighting")

    remove_legacy_visual_noise()
    retint_remaining_legacy_geometry(mats)
    add_clean_floor_and_route_system(mats, architecture, route)
    add_entry_sequence(mats, architecture, lights)
    add_unified_walls(mats, architecture)
    add_unified_ceiling_system(mats, architecture, lights)
    add_threshold_portals(mats, architecture, lights)
    add_forum_theater_clean_order(mats, architecture, lights)
    add_refined_showcases(mats, architecture)
    add_runtime_collision_alignment(mats, architecture)
    add_v55_light_balance(lights)
    write_external_asset_record()
    debug_log("V55 architectural cleanup layer complete")


def write_external_asset_record():
    V55_ASSET_DIR.mkdir(parents=True, exist_ok=True)
    old_polyhaven = ROOT / "public" / "assets" / "textures" / "gallery" / "v54" / "polyhaven"
    if old_polyhaven.exists():
        TEXTURE_ROOT.mkdir(parents=True, exist_ok=True)
        for child in old_polyhaven.iterdir():
            target = TEXTURE_ROOT / child.name
            if child.is_dir() and not target.exists():
                shutil.copytree(child, target)

    V55_ASSET_RECORD.write_text(
        """# Cloud Shadow Gallery V55 External Assets

Accessed: 2026-06-13

V55 is an architectural cleanup and material upgrade pass on V54. It does not import a complete museum/gallery model. It uses CC0 PBR textures as controlled source assets for the rebuilt walls, ceiling, route floor, black steel hardware, woodwork, stone plinths, wallcases, and vitrines.

## License Evidence

Poly Haven license page: https://polyhaven.com/license

Poly Haven assets are CC0 and commercially usable.

## New V55 Assets

| Asset | Source | Local files | License | V55 use |
| --- | --- | --- | --- | --- |
| ceiling_interior | https://polyhaven.com/a/ceiling_interior | `polyhaven/ceiling_interior` | CC0 | Unified sealed acoustic ceiling panels and realistic ceiling tray material. |
| beige_wall_001 | https://polyhaven.com/a/beige_wall_001 | `polyhaven/beige_wall_001` | CC0 | Refined warm plaster wall planes and clean exhibit back panels. |
| concrete_panels | https://polyhaven.com/a/concrete_panels | `polyhaven/concrete_panels` | CC0 | Controlled architectural slab walls and forum acoustic side panels. |
| fine_grained_wood | https://polyhaven.com/a/fine_grained_wood | `polyhaven/fine_grained_wood` | CC0 | Dark wood slats, entry screen, lintels, and curatorial bands. |
| granite_tile | https://polyhaven.com/a/granite_tile | `polyhaven/granite_tile` | CC0 | Honed stone route floor, plinths, baseboards, and vitrine bases. |
| metal_plate | https://polyhaven.com/a/metal_plate | `polyhaven/metal_plate` | CC0 | Satin black steel ceiling tracks, portals, wallcase frames, and hardware. |

## Reused Prior CC0 Assets

| Asset | Source | Local files | License | V55 use |
| --- | --- | --- | --- | --- |
| wood_floor | https://polyhaven.com/a/wood_floor | `polyhaven/wood_floor` | CC0 | Legacy inherited furniture context where present. |
| grey_tiles | https://polyhaven.com/a/grey_tiles | `polyhaven/grey_tiles` | CC0 | Legacy inherited stone context where present. |
| plastered_wall_04 | https://polyhaven.com/a/plastered_wall_04 | `polyhaven/plastered_wall_04` | CC0 | Legacy inherited neutral gallery planes where present. |
| marble_01 | https://polyhaven.com/a/marble_01 | `polyhaven/marble_01` | CC0 | Legacy inherited honed stone exhibit surfaces where present. |

## Dynamic Content Boundary

V55 bakes only architectural carriers, route inlays, lights, frames, generic showcases, and short wayfinding labels. Images, video, and long exhibit text remain backend-driven through `ANCHOR_` nodes and runtime exhibit loading.
""",
        encoding="utf-8",
    )
    debug_log(f"V55 wrote external asset record: {V55_ASSET_RECORD}")


def enforce_hidden_runtime_protocol_proxies():
    mats = build_v55_mats()
    proxy_material = mats["transparent_proxy"]
    proxy_material.blend_method = "BLEND"
    proxy_material.show_transparent_back = False
    for obj in bpy.data.objects:
        if not obj.name.startswith(PROTECTED_PREFIXES):
            continue
        obj.hide_render = True
        obj.hide_viewport = False
        if obj.type == "MESH" and hasattr(obj.data, "materials"):
            assign(obj, proxy_material)
        obj["runtimeRole"] = obj.get("runtimeRole", "protocolProxyHiddenByFrontend")
        obj["renderVisibility"] = "hiddenInBlenderPreviewAndRuntime"


def hide_overhead_for_roofcut():
    original = {}
    hide_tokens = (
        "v55_global_sealed_high_acoustic_roof",
        "v55_global_black_steel_roof",
        "v55_spine_single_flat_acoustic_ceiling",
        "v55_spine_west_black_ceiling",
        "v55_spine_east_black_ceiling",
        "v55_spine_long_fine_wood_ceiling",
        "v55_spine_ordered_black_track",
        "v55_spine_square_lantern",
        "ceiling",
        "roof",
        "render_",
        "camera_",
    )
    for obj in bpy.data.objects:
        lower = obj.name.lower()
        if obj.type == "LIGHT":
            continue
        y = three_position(obj)[1] if obj.type == "MESH" else 0.0
        if y > 5.25 or any(token in lower for token in hide_tokens):
            original.setdefault(obj.name, obj.hide_render)
            obj.hide_render = True
    return original


def restore_hide_render(original):
    for name, hide_render in original.items():
        obj = bpy.data.objects.get(name)
        if obj:
            obj.hide_render = hide_render


def render_shots():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    enforce_hidden_runtime_protocol_proxies()
    cameras = {
        "roofcut": v37.add_render_camera("V55_camera_roofcut_single_spine_branch_route_overview", [0, 122, 0], [0, 0, 0], ortho=154),
        "entry": v37.add_render_camera("V55_camera_entry_refined_portal_clear_axis", [0, 1.74, 63.4], [0, 3.15, 28.0], lens=24),
        "forum": v37.add_render_camera("V55_camera_forum_clean_standing_shadow_theater", [-4.8, 1.84, 14.8], [0, 2.72, 0.8], lens=25),
        "section": v37.add_render_camera("V55_camera_origin_branch_wallcase_ceiling_detail", [-24.0, 1.86, 27.6], [-38.0, 2.62, 32.2], lens=24),
        "route": v37.add_render_camera("V55_camera_single_route_hierarchy", [0.0, 1.86, 49.0], [0.0, 2.65, -36.0], lens=24),
        "detail": v37.add_render_camera("V55_camera_ceiling_wallcase_material_detail", [-4.6, 1.55, 30.5], [-35.5, 2.25, 31.6], lens=34),
    }

    original = hide_overhead_for_roofcut()
    world = bpy.context.scene.world
    old_world_color = tuple(world.color) if world else None
    old_exposure = bpy.context.scene.view_settings.exposure
    old_camera = bpy.context.scene.camera
    roofcut_light = None
    try:
        if world:
            world.color = (0.62, 0.56, 0.45)
        bpy.context.scene.view_settings.exposure = 1.45
        roofcut_light = add_area_light(
            "V55_temp_roofcut_plan_readability_overhead_softbox",
            [0, 72, 0],
            [0, 0, 0],
            950,
            92,
            bpy.context.scene.collection,
        )
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v55-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        if roofcut_light:
            safe_remove_object(roofcut_light)
        if world and old_world_color is not None:
            world.color = old_world_color
        bpy.context.scene.view_settings.exposure = old_exposure
        bpy.context.scene.camera = old_camera
        restore_hide_render(original)

    for key in ("entry", "forum", "section", "route", "detail"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v55-full-gallery-{key}.png")
        bpy.ops.render.render(write_still=True)


def build_scene(render=False):
    DEBUG_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    DEBUG_LOG_PATH.write_text("", encoding="utf-8")
    debug_log("V55 open V54 source blend")
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE_BLEND_PATH))
    debug_log("V55 rename scene")
    v28.rename_scene_version(previous="V54", current="V55")
    debug_log("V55 apply open-hours render baseline")
    v30.set_open_hours_render_settings()
    debug_log("V55 add architectural cleanup and asset-upgrade layer")
    add_v55_architectural_cleanup_layer()
    enforce_hidden_runtime_protocol_proxies()
    if render:
        debug_log("V55 render shots")
        render_shots()
    debug_log("V55 build scene done")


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
    print("V55 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v55-full-gallery-entry.png'}")


if __name__ == "__main__":
    main()
