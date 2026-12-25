import math
from pathlib import Path

import bpy
import mathutils


ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = ROOT / "public" / "assets" / "models" / "cloud-shadow-v22-full-gallery.glb"
BLEND_PATH = ROOT / "public" / "assets" / "blender" / "cloud-shadow-v22-full-gallery.blend"
SHOT_DIR = ROOT / "qa-screenshots"


def three_loc(value):
    x, y, z = value
    return (x, -z, y)


def three_dims(value):
    x, y, z = value
    return (x, z, y)


def three_vec(value):
    return mathutils.Vector(three_loc(value))


def create_collection(name):
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def link_to(collection, obj):
    for existing in obj.users_collection:
        existing.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def mat_principled(name, color, roughness=0.72, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.diffuse_color = color
    material.blend_method = "BLEND" if alpha < 1 else "OPAQUE"
    material.use_screen_refraction = alpha < 1
    material.show_transparent_back = True

    principled = material.node_tree.nodes.get("Principled BSDF")
    if principled:
        if "Base Color" in principled.inputs:
            principled.inputs["Base Color"].default_value = color
        if "Alpha" in principled.inputs:
            principled.inputs["Alpha"].default_value = alpha
        if "Roughness" in principled.inputs:
            principled.inputs["Roughness"].default_value = roughness
        if "Metallic" in principled.inputs:
            principled.inputs["Metallic"].default_value = metallic
        if emission:
            if "Emission Color" in principled.inputs:
                principled.inputs["Emission Color"].default_value = emission
            if "Emission Strength" in principled.inputs:
                principled.inputs["Emission Strength"].default_value = emission_strength
    return material


def assign(obj, material):
    obj.data.materials.clear()
    obj.data.materials.append(material)
    return obj


def add_box(name, pos, size, material, yaw=0.0, bevel=0.0, collection=None, shadow=True):
    bpy.ops.mesh.primitive_cube_add(size=1, location=three_loc(pos), rotation=(0, 0, 0))
    obj = bpy.context.object
    obj.name = name
    obj.data.name = f"{name}_mesh"
    obj.dimensions = three_dims(size)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler[2] = yaw
    assign(obj, material)
    if hasattr(obj, "visible_shadow"):
        obj.visible_shadow = shadow
    elif hasattr(obj, "cast_shadow"):
        obj.cast_shadow = shadow
    obj.hide_select = False
    if bevel > 0:
        mod = obj.modifiers.new("small real edge bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 3 if bevel > 0.06 else 2
        mod.affect = "EDGES"
        obj.modifiers.new("weighted museum normals", "WEIGHTED_NORMAL")
    if collection:
        link_to(collection, obj)
    return obj


def add_cylinder(name, pos, radius, height, material, vertices=96, bevel=0.0, collection=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=height, location=three_loc(pos))
    obj = bpy.context.object
    obj.name = name
    obj.data.name = f"{name}_mesh"
    assign(obj, material)
    if bevel > 0:
        mod = obj.modifiers.new("soft cylinder rim", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.affect = "EDGES"
        obj.modifiers.new("weighted normals", "WEIGHTED_NORMAL")
    if collection:
        link_to(collection, obj)
    return obj


def add_torus(name, pos, major_radius, minor_radius, material, collection=None, major_segments=160, minor_segments=10):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=major_segments,
        minor_segments=minor_segments,
        major_radius=major_radius,
        minor_radius=minor_radius,
        location=three_loc(pos),
    )
    obj = bpy.context.object
    obj.name = name
    obj.data.name = f"{name}_mesh"
    assign(obj, material)
    obj.modifiers.new("soft ring normals", "WEIGHTED_NORMAL")
    if collection:
        link_to(collection, obj)
    return obj


def add_plane_mesh(name, three_points, material, collection=None, double_sided=True):
    mesh = bpy.data.meshes.new(f"{name}_mesh")
    verts = [three_loc(p) for p in three_points]
    mesh.from_pydata(verts, [], [tuple(range(len(verts)))])
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    assign(obj, material)
    if double_sided:
        material.use_nodes = True
    if collection:
        link_to(collection, obj)
    return obj


def add_empty(name, pos, yaw=0.0, collection=None, extras=None, empty_type="PLAIN_AXES", size=0.7):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = empty_type
    empty.empty_display_size = size
    empty.location = three_loc(pos)
    empty.rotation_euler = (0, 0, yaw)
    if extras:
        for key, value in extras.items():
            empty[key] = value
    bpy.context.collection.objects.link(empty)
    if collection:
        link_to(collection, empty)
    return empty


def add_anchor(name, pos, yaw, zone_id, slot_type, slot_index, collection):
    return add_empty(
        name,
        pos,
        yaw=yaw,
        collection=collection,
        size=0.42,
        extras={
            "zoneId": zone_id,
            "slotType": slot_type,
            "slotIndex": slot_index,
            "V22Role": "backendDynamicContentAnchor",
        },
    )


def add_nav(name, pos, yaw, pitch, nav_type, collection):
    return add_empty(
        name,
        pos,
        yaw=yaw,
        collection=collection,
        size=0.62,
        extras={"yaw": yaw, "pitch": pitch, "navType": nav_type, "V22Role": "runtimeNavigationPoint"},
    )


def add_zone(name, zone_id, center, size, collection, material):
    obj = add_box(name, center, size, material, collection=collection, shadow=False)
    obj["zoneId"] = zone_id
    obj["preloadRadius"] = 45
    obj["activeRadius"] = 20
    obj["releaseRadius"] = 70
    obj["V22Role"] = "runtimeZoneProxy"
    return obj


def add_collision(name, center, size, collection, material):
    obj = add_box(name, center, size, material, collection=collection, shadow=False)
    obj["collisionType"] = "box"
    obj["V22Role"] = "runtimeCollisionProxyHiddenByFrontend"
    return obj


def add_label(name, text, pos, size, material, yaw=0.0, collection=None, align="CENTER"):
    bpy.ops.object.text_add(location=three_loc(pos), rotation=(math.radians(90), 0, yaw))
    obj = bpy.context.object
    obj.name = name
    obj.data.name = f"{name}_curve"
    obj.data.body = text
    obj.data.align_x = align
    obj.data.align_y = "CENTER"
    obj.data.size = size
    obj.data.extrude = 0.01
    assign(obj, material)
    if collection:
        link_to(collection, obj)
    return obj


def point_at(obj, target):
    direction = three_vec(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def setup_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()

    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.render.resolution_x = 1600
    bpy.context.scene.render.resolution_y = 900
    bpy.context.scene.render.film_transparent = False
    for engine in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "CYCLES"):
        try:
            bpy.context.scene.render.engine = engine
            break
        except Exception:
            continue
    if hasattr(bpy.context.scene, "eevee"):
        if hasattr(bpy.context.scene.eevee, "taa_render_samples"):
            bpy.context.scene.eevee.taa_render_samples = 64
        if hasattr(bpy.context.scene.eevee, "use_bloom"):
            bpy.context.scene.eevee.use_bloom = True
    bpy.context.scene.view_settings.view_transform = "Filmic"
    bpy.context.scene.view_settings.look = "Medium High Contrast"
    bpy.context.scene.view_settings.exposure = 0.16
    bpy.context.scene.view_settings.gamma = 1


def build_materials():
    return {
        "stone_floor": mat_principled("V22 warm grey stone floor - procedural", (0.42, 0.42, 0.39, 1), 0.86),
        "dark_stone": mat_principled("V22 honed readable dark stone - procedural", (0.19, 0.19, 0.175, 1), 0.78),
        "cream_wall": mat_principled("V22 warm ivory plaster wall - procedural", (0.78, 0.73, 0.64, 1), 0.82),
        "shadow_wall": mat_principled("V22 deep umber shadow wall - procedural", (0.17, 0.13, 0.1, 1), 0.8),
        "wood": mat_principled("V22 smoked walnut dark wood - procedural", (0.24, 0.13, 0.07, 1), 0.62),
        "wood_light": mat_principled("V22 oiled warm wood edge - procedural", (0.48, 0.25, 0.11, 1), 0.55),
        "black_steel": mat_principled("V22 satin readable black steel - procedural", (0.04, 0.043, 0.043, 1), 0.46, 0.72),
        "brass": mat_principled("V22 brushed brass inlay - procedural", (0.88, 0.62, 0.28, 1), 0.34, 0.72),
        "glass": mat_principled("V22 frosted museum glass - procedural", (0.76, 0.92, 0.92, 0.40), 0.18, 0, 0.40),
        "screen": mat_principled("V22 translucent shadow screen - procedural", (0.96, 0.88, 0.68, 0.40), 0.48, 0, 0.40, (1.0, 0.74, 0.38, 1), 0.12),
        "lantern": mat_principled("V22 warm square lantern diffuser - procedural", (1.0, 0.82, 0.48, 0.78), 0.32, 0, 0.78, (1.0, 0.64, 0.28, 1), 1.6),
        "cyan": mat_principled("V22 restrained cyan projection glass - procedural", (0.08, 0.78, 0.88, 0.16), 0.34, 0, 0.16, (0.0, 0.62, 0.82, 1), 0.18),
        "warm_light": mat_principled("V22 warm integrated light strip - procedural", (1.0, 0.80, 0.48, 1), 0.24, 0, 1, (1.0, 0.60, 0.28, 1), 2.65),
        "cyan_light": mat_principled("V22 low cyan media glow - procedural", (0.04, 0.72, 0.86, 1), 0.28, 0, 1, (0.0, 0.62, 0.82, 1), 0.95),
        "craft_clay": mat_principled("V22 craft clay leather warm exhibit backing - procedural", (0.52, 0.27, 0.13, 1), 0.68),
        "regions_teal": mat_principled("V22 muted regional teal lacquer - procedural", (0.05, 0.24, 0.25, 1), 0.62),
        "characters_plum": mat_principled("V22 deep plum character gallery fabric - procedural", (0.18, 0.055, 0.11, 1), 0.76),
        "archive_paper": mat_principled("V22 archive warm paper and linen - procedural", (0.66, 0.56, 0.42, 1), 0.82),
        "ai_dark": mat_principled("V22 quiet black glass AI station - procedural", (0.052, 0.09, 0.092, 1), 0.38, 0.24),
        "vellum_panel": mat_principled("V22 warm vellum curatorial panel - procedural", (0.86, 0.77, 0.58, 0.64), 0.62, 0, 0.64, (1.0, 0.62, 0.30, 1), 0.18),
        "paper_label": mat_principled("V22 archive paper label block - procedural", (0.72, 0.62, 0.45, 1), 0.78),
        "soft_teal_glass": mat_principled("V22 muted teal translucent media glass - procedural", (0.10, 0.42, 0.42, 0.42), 0.42, 0, 0.42, (0.02, 0.30, 0.32, 1), 0.08),
        "transparent_proxy": mat_principled("V22 transparent runtime proxy material", (0.0, 0.0, 0.0, 0.0), 1, 0, 0.0),
    }


def add_wall_display_bay(prefix, pos, width, height, material_panel, mats, collection, yaw=0.0, index=1):
    add_box(f"{prefix}_black_steel_frame_{index:02d}", pos, [width + 0.38, height + 0.34, 0.28], mats["black_steel"], yaw=yaw, collection=collection, bevel=0.018)
    add_box(f"{prefix}_media_shadow_panel_{index:02d}", [pos[0], pos[1], pos[2] - 0.04], [width, height, 0.08], material_panel, yaw=yaw, collection=collection, bevel=0.012)
    add_box(f"{prefix}_warm_caption_rail_{index:02d}", [pos[0], pos[1] - height * 0.42, pos[2] + 0.12], [width * 0.72, 0.08, 0.08], mats["warm_light"], yaw=yaw, collection=collection, bevel=0.004)
    return pos


def add_table_vitrine(prefix, pos, size, mats, collection, yaw=0.0, index=1):
    add_box(f"{prefix}_walnut_plinth_{index:02d}", [pos[0], 0.62, pos[2]], [size[0], 0.95, size[1]], mats["wood"], yaw=yaw, collection=collection, bevel=0.05)
    add_box(f"{prefix}_frosted_glass_case_{index:02d}", [pos[0], 1.35, pos[2]], [size[0] - 0.44, 0.82, size[1] - 0.42], mats["glass"], yaw=yaw, collection=collection, bevel=0.045)
    add_box(f"{prefix}_brass_case_lip_{index:02d}", [pos[0], 1.82, pos[2]], [size[0] - 0.3, 0.08, size[1] - 0.3], mats["brass"], yaw=yaw, collection=collection, bevel=0.01)


def add_track_lights(prefix, positions, mats, ceiling, yaw=0.0):
    for i, pos in enumerate(positions):
        add_box(f"{prefix}_black_track_rail_{i+1:02d}", pos, [5.4, 0.08, 0.12], mats["black_steel"], yaw=yaw, collection=ceiling)
        for j in range(3):
            add_box(
                f"{prefix}_adjustable_spot_{i+1:02d}_{j+1}",
                [pos[0] - 1.7 + j * 1.7, pos[1] - 0.24, pos[2] - 0.44],
                [0.26, 0.2, 0.26],
                mats["warm_light"],
                yaw=yaw + 0.28,
                collection=ceiling,
                bevel=0.028,
            )


def add_floor_stop(prefix, points, mats, collection):
    for i, p in enumerate(points):
        add_cylinder(f"{prefix}_brass_stopping_point_{i+1:02d}", [p[0], 0.096, p[1]], 0.46, 0.024, mats["brass"], vertices=40, collection=collection)


def add_zone_portal(prefix, center, width, depth, title, number, mats, collection, yaw=0.0):
    x, y, z = center
    add_box(f"{prefix}_threshold_dark_stone_sill", [x, 0.12, z], [width, 0.22, depth], mats["dark_stone"], yaw=yaw, collection=collection, bevel=0.018)
    add_box(f"{prefix}_portal_black_steel_header", [x, 4.98, z], [width, 0.42, 0.38], mats["black_steel"], yaw=yaw, collection=collection, bevel=0.018)
    add_box(f"{prefix}_portal_walnut_left_jamb", [x - width * 0.5, 2.55, z], [0.34, 4.8, 0.42], mats["wood"], yaw=yaw, collection=collection, bevel=0.018)
    add_box(f"{prefix}_portal_walnut_right_jamb", [x + width * 0.5, 2.55, z], [0.34, 4.8, 0.42], mats["wood"], yaw=yaw, collection=collection, bevel=0.018)
    add_box(f"{prefix}_portal_frosted_direction_panel", [x, 3.55, z - 0.08], [width * 0.58, 1.25, 0.08], mats["screen"], yaw=yaw, collection=collection, bevel=0.012)
    add_box(f"{prefix}_portal_warm_low_reveal", [x, 0.86, z - 0.13], [width * 0.72, 0.06, 0.06], mats["warm_light"], yaw=yaw, collection=collection, bevel=0.004)
    add_label(f"{prefix}_portal_number", number, [x - width * 0.32, 3.82, z - 0.22], 0.52, mats["brass"], yaw=yaw, collection=collection)
    add_label(f"{prefix}_portal_title", title, [x + width * 0.08, 3.28, z - 0.22], 0.28, mats["brass"], yaw=yaw, collection=collection)


def add_ceiling_cloud(prefix, center, span, depth, mats, ceiling, z_values, yaw=0.0):
    x, y, z = center
    add_box(f"{prefix}_floating_black_steel_ceiling_field", [x, y, z], [span, 0.18, depth], mats["black_steel"], yaw=yaw, collection=ceiling, bevel=0.012)
    for i, dz in enumerate(z_values):
        add_box(f"{prefix}_parallel_walnut_ceiling_baffle_{i+1:02d}", [x, y - 0.26, z + dz], [span + 2.2, 0.16, 0.22], mats["wood"], yaw=yaw, collection=ceiling, bevel=0.008)
    for i, dx in enumerate([-span * 0.34, 0, span * 0.34]):
        add_box(f"{prefix}_warm_pin_lantern_{i+1:02d}", [x + dx, y - 0.68, z], [0.62, 0.42, 0.62], mats["lantern"], yaw=yaw, collection=ceiling, bevel=0.035)


def add_case_objects(prefix, centers, mats, collection, material_key="brass"):
    for i, p in enumerate(centers):
        x, y, z = p
        add_box(f"{prefix}_artifact_shadow_base_{i+1:02d}", [x, y, z], [0.72, 0.08, 0.46], mats["black_steel"], yaw=0.18 * (i % 3 - 1), collection=collection, bevel=0.012)
        add_box(f"{prefix}_artifact_profile_cutout_{i+1:02d}", [x, y + 0.26, z], [0.46, 0.52, 0.055], mats[material_key], yaw=0.18 * (i % 3 - 1), collection=collection, bevel=0.01)


def add_scroll_artifact(prefix, center, mats, collection, yaw=0.0, index=1):
    x, y, z = center
    add_box(f"{prefix}_linen_scroll_sheet_{index:02d}", [x, y, z], [1.18, 0.035, 0.62], mats["paper_label"], yaw=yaw, collection=collection, bevel=0.006)
    for side, dx in [("left", -0.68), ("right", 0.68)]:
        roller = add_cylinder(f"{prefix}_brass_scroll_roller_{side}_{index:02d}", [x + dx, y + 0.035, z], 0.055, 0.72, mats["brass"], vertices=18, collection=collection)
        roller.rotation_euler[1] = math.radians(90)
        roller.rotation_euler[2] = yaw


def add_shadow_puppet_artifact(prefix, center, mats, collection, yaw=0.0, index=1, scale=1.0):
    x, y, z = center
    add_box(f"{prefix}_puppet_torso_cut_leather_{index:02d}", [x, y + 0.28 * scale, z], [0.38 * scale, 0.58 * scale, 0.045], mats["brass"], yaw=yaw, collection=collection, bevel=0.006)
    add_box(f"{prefix}_puppet_head_cut_leather_{index:02d}", [x, y + 0.68 * scale, z], [0.25 * scale, 0.25 * scale, 0.045], mats["black_steel"], yaw=yaw + 0.05, collection=collection, bevel=0.012)
    for side, sx in [("left", -1), ("right", 1)]:
        add_box(f"{prefix}_puppet_{side}_arm_link_{index:02d}", [x + sx * 0.34 * scale, y + 0.42 * scale, z], [0.14 * scale, 0.46 * scale, 0.035], mats["brass"], yaw=yaw + sx * 0.28, collection=collection, bevel=0.005)
        add_box(f"{prefix}_puppet_{side}_control_rod_{index:02d}", [x + sx * 0.52 * scale, y + 0.12 * scale, z], [0.035 * scale, 0.86 * scale, 0.025], mats["black_steel"], yaw=yaw + sx * 0.08, collection=collection, bevel=0.003)
    add_box(f"{prefix}_puppet_clear_mount_{index:02d}", [x, y - 0.12 * scale, z - 0.02], [0.72 * scale, 0.045, 0.28 * scale], mats["glass"], yaw=yaw, collection=collection, bevel=0.006)


def add_tool_artifact(prefix, center, mats, collection, yaw=0.0, index=1):
    x, y, z = center
    add_box(f"{prefix}_carving_knife_handle_{index:02d}", [x - 0.22, y, z], [0.42, 0.075, 0.105], mats["wood_light"], yaw=yaw, collection=collection, bevel=0.012)
    add_box(f"{prefix}_carving_knife_blade_{index:02d}", [x + 0.18, y + 0.006, z], [0.46, 0.04, 0.06], mats["brass"], yaw=yaw, collection=collection, bevel=0.006)
    add_box(f"{prefix}_knife_shadow_mount_{index:02d}", [x, y - 0.045, z], [1.05, 0.026, 0.34], mats["black_steel"], yaw=yaw, collection=collection, bevel=0.004)


def add_paint_palette(prefix, center, mats, collection, yaw=0.0, index=1):
    x, y, z = center
    add_cylinder(f"{prefix}_round_pigment_palette_{index:02d}", [x, y, z], 0.36, 0.045, mats["paper_label"], vertices=32, collection=collection)
    colors = [mats["craft_clay"], mats["regions_teal"], mats["characters_plum"], mats["brass"]]
    for i, (dx, dz) in enumerate([(-0.15, -0.08), (0.12, -0.1), (-0.02, 0.12), (0.18, 0.1)]):
        add_cylinder(f"{prefix}_pigment_well_{index:02d}_{i+1}", [x + dx, y + 0.035, z + dz], 0.07, 0.018, colors[i], vertices=18, collection=collection)


def add_specimen_mount(prefix, center, mats, collection, yaw=0.0, index=1):
    x, y, z = center
    add_box(f"{prefix}_angled_specimen_mount_{index:02d}", [x, y, z], [0.82, 0.055, 0.36], mats["glass"], yaw=yaw, collection=collection, bevel=0.01)
    add_box(f"{prefix}_tiny_archive_label_{index:02d}", [x, y + 0.052, z - 0.28], [0.48, 0.025, 0.13], mats["paper_label"], yaw=yaw, collection=collection, bevel=0.003)
    add_box(f"{prefix}_dark_artifact_fragment_{index:02d}", [x + 0.06, y + 0.09, z + 0.02], [0.42, 0.11, 0.16], mats["black_steel"], yaw=yaw + 0.2, collection=collection, bevel=0.01)


def build_craft_zone(mats, collections):
    craft = collections["Craft"]
    ceiling = collections["Ceiling"]

    add_box("V22_craft_workshop_dark_stone_floor", [50, 0.022, 42], [56, 0.06, 38], mats["dark_stone"], collection=craft, bevel=0.018)
    add_box("V22_craft_north_ivory_process_wall", [50, 2.55, 60.4], [54, 5.1, 0.72], mats["cream_wall"], collection=craft, bevel=0.02)
    add_box("V22_craft_east_walnut_tool_wall", [78.4, 2.45, 42], [0.72, 4.9, 32], mats["wood"], collection=craft, bevel=0.02)
    add_box("V22_craft_entry_black_steel_threshold", [22.8, 2.2, 42], [0.62, 4.4, 18], mats["black_steel"], collection=craft, bevel=0.02)
    add_label("V22_craft_zone_number", "03", [25.0, 3.85, 53.2], 1.1, mats["brass"], yaw=math.pi / 2, collection=craft)
    add_label("V22_craft_zone_title", "CRAFT PROCESS", [25.0, 2.55, 53.2], 0.45, mats["brass"], yaw=math.pi / 2, collection=craft)
    add_zone_portal("V22_craft_entry_curated_gate", [25.0, 0, 42], 8.8, 3.0, "CRAFT PROCESS", "03", mats, craft, yaw=math.pi / 2)

    steps = ["SELECT", "PREP", "DRAFT", "TRANSFER", "CARVE", "PAINT", "FINISH", "ASSEMBLE"]
    for i, label in enumerate(steps):
        row = i // 4
        col = i % 4
        x = 34 + col * 8.2
        z = 51 - row * 12
        add_table_vitrine("V22_craft_step_vitrine", [x, 0, z], [5.0, 2.5], mats, craft, yaw=0.02 * (col - 1.5), index=i + 1)
        add_wall_display_bay("V22_craft_wall_process_panel", [x, 2.75, 59.88], 5.6, 3.0, mats["craft_clay"], mats, craft, yaw=math.pi, index=i + 1)
        add_label(f"V22_craft_step_label_{i+1:02d}", label, [x, 1.15, z - 1.55], 0.26, mats["brass"], collection=craft)

    for i in range(6):
        x = 34 + (i % 3) * 10
        z = 36 - (i // 3) * 7
        add_box(f"V22_craft_material_drawer_cabinet_{i+1:02d}", [x, 0.72, z], [4.6, 1.15, 2.0], mats["wood"], collection=craft, bevel=0.04)
        add_box(f"V22_craft_material_frosted_sample_lid_{i+1:02d}", [x, 1.38, z], [4.2, 0.12, 1.64], mats["glass"], collection=craft, bevel=0.025)

    for i, z in enumerate([55, 49, 43, 37, 31]):
        add_box(f"V22_craft_tool_wall_black_pinrail_{i+1:02d}", [77.93, 2.1 + i * 0.34, z], [0.08, 0.08, 4.4], mats["black_steel"], collection=craft)
    add_case_objects("V22_craft_vitrine_small_tools", [[34, 1.92, 51], [42.2, 1.92, 51], [50.4, 1.92, 51], [58.6, 1.92, 51], [66.8, 1.92, 51], [34, 1.92, 39], [42.2, 1.92, 39], [50.4, 1.92, 39]], mats, craft, "brass")
    add_ceiling_cloud("V22_craft_layered_workshop_ceiling", [50, 5.72, 42], 42, 26, mats, ceiling, [-8, -3, 2, 7])
    add_track_lights("V22_craft", [[36, 5.22, 56], [50, 5.22, 56], [64, 5.22, 56], [50, 5.22, 36]], mats, ceiling)
    add_floor_stop("V22_craft", [(34, 49), (48, 49), (62, 49), (42, 36), (58, 36)], mats, craft)


def build_regions_zone(mats, collections):
    regions = collections["Regions"]
    ceiling = collections["Ceiling"]

    add_box("V22_regions_muted_teal_map_floor", [62, 0.022, 6], [45, 0.06, 32], mats["regions_teal"], collection=regions, bevel=0.018)
    add_box("V22_regions_curved_map_black_backwall", [62, 2.65, -10.8], [37, 5.3, 0.72], mats["black_steel"], collection=regions, bevel=0.02)
    add_box("V22_regions_large_frosted_china_map_screen", [62, 2.85, -10.22], [25, 4.0, 0.08], mats["glass"], collection=regions, bevel=0.02)
    add_box("V22_regions_warm_map_lower_light", [62, 0.86, -9.96], [22, 0.08, 0.08], mats["warm_light"], collection=regions)
    add_label("V22_regions_zone_number", "02", [42.5, 3.6, 19.7], 1.05, mats["brass"], yaw=-math.pi / 2, collection=regions)
    add_label("V22_regions_zone_title", "REGIONAL SCHOOLS", [42.5, 2.4, 19.7], 0.42, mats["brass"], yaw=-math.pi / 2, collection=regions)
    add_zone_portal("V22_regions_entry_lacquer_gate", [42.6, 0, 6.5], 8.6, 3.2, "REGIONAL SCHOOLS", "02", mats, regions, yaw=-math.pi / 2)
    add_box("V22_regions_side_walnut_lattice_screen_west", [40.2, 2.35, 6], [0.26, 4.3, 25], mats["wood"], collection=regions, bevel=0.014)
    add_box("V22_regions_side_walnut_lattice_screen_east", [83.8, 2.35, 6], [0.26, 4.3, 25], mats["wood"], collection=regions, bevel=0.014)
    for side, x in [("west", 40.05), ("east", 83.95)]:
        for i, z in enumerate([-4, 1, 6, 11, 16]):
            add_box(f"V22_regions_{side}_vertical_lattice_fin_{i+1:02d}", [x, 2.6, z], [0.18, 4.05, 0.22], mats["black_steel"], collection=regions, bevel=0.006)
            add_box(f"V22_regions_{side}_warm_wall_washer_{i+1:02d}", [x, 0.82, z], [0.055, 0.08, 1.9], mats["warm_light"], collection=regions, bevel=0.002)

    branch_positions = [
        [48, 2.45, 17], [57, 2.45, 17], [66, 2.45, 17], [75, 2.45, 17],
        [48, 2.45, 9], [57, 2.45, 9], [66, 2.45, 9], [75, 2.45, 9],
    ]
    for i, pos in enumerate(branch_positions):
        add_wall_display_bay("V22_regions_branch_school_lightbox", pos, 5.6, 3.0, mats["screen"], mats, regions, yaw=math.pi, index=i + 1)
        add_box(f"V22_regions_branch_low_artifact_case_{i+1:02d}", [pos[0], 0.72, pos[2] - 2.25], [4.6, 0.9, 1.45], mats["wood"], collection=regions, bevel=0.035)

    for i, angle in enumerate([-55, -35, -15, 10, 30, 50]):
        rad = math.radians(angle)
        x = 62 + math.sin(rad) * 13.5
        z = 2 + math.cos(rad) * 8.5
        add_box(f"V22_regions_low_topographic_display_slab_{i+1:02d}", [x, 0.64, z], [3.7, 0.58, 1.6], mats["dark_stone"], yaw=-rad * 0.5, collection=regions, bevel=0.035)
        add_box(f"V22_regions_cyan_school_path_line_{i+1:02d}", [x, 1.0, z], [3.1, 0.035, 0.06], mats["cyan_light"], yaw=-rad * 0.5, collection=regions)
        add_box(f"V22_regions_topographic_brass_school_pin_{i+1:02d}", [x, 1.08, z + 0.42], [0.2, 0.38, 0.2], mats["brass"], yaw=-rad * 0.5, collection=regions, bevel=0.02)

    add_plane_mesh(
        "V22_regions_subtle_cyan_map_projection",
        [[51, 0.8, -9.6], [73, 0.8, -9.6], [68, 3.8, 11.5], [56, 3.8, 11.5]],
        mats["cyan"],
        collection=regions,
    )
    add_case_objects("V22_regions_branch_artifact_layers", [[48, 1.22, 14.75], [57, 1.22, 14.75], [66, 1.22, 14.75], [75, 1.22, 14.75], [48, 1.22, 6.75], [57, 1.22, 6.75], [66, 1.22, 6.75], [75, 1.22, 6.75]], mats, regions, "brass")
    add_ceiling_cloud("V22_regions_layered_map_ceiling", [62, 5.7, 6], 35, 22, mats, ceiling, [-7, -2, 3, 8])
    add_track_lights("V22_regions", [[50, 5.28, 15], [62, 5.28, 15], [74, 5.28, 15], [62, 5.28, -4]], mats, ceiling)
    add_floor_stop("V22_regions", [(62, 3), (50, 14), (62, 14), (74, 14), (56, -3), (68, -3)], mats, regions)


def build_characters_zone(mats, collections):
    characters = collections["Characters"]
    ceiling = collections["Ceiling"]

    add_box("V22_characters_deep_plum_gallery_floor", [-52, 0.022, -40], [58, 0.06, 40], mats["characters_plum"], collection=characters, bevel=0.018)
    add_box("V22_characters_north_shadow_wall", [-52, 2.55, -20.6], [56, 5.1, 0.72], mats["shadow_wall"], collection=characters, bevel=0.02)
    add_box("V22_characters_west_ivory_archive_wall", [-81.0, 2.45, -40], [0.72, 4.9, 36], mats["cream_wall"], collection=characters, bevel=0.02)
    add_label("V22_characters_zone_number", "04", [-76.2, 3.65, -22.2], 1.05, mats["brass"], yaw=math.pi, collection=characters)
    add_label("V22_characters_zone_title", "CHARACTER GALLERY", [-76.2, 2.45, -22.2], 0.42, mats["brass"], yaw=math.pi, collection=characters)
    add_zone_portal("V22_characters_entry_mask_gate", [-22.8, 0, -30], 8.6, 3.2, "CHARACTER GALLERY", "04", mats, characters, yaw=-math.pi / 2)

    for i in range(36):
        col = i % 9
        row = i // 9
        x = -72 + col * 5.2
        z = -22 - row * 7
        add_box(f"V22_characters_vitrine_black_frame_{i+1:03d}", [x, 1.58, z], [2.15, 2.9, 0.28], mats["black_steel"], collection=characters, bevel=0.018)
        add_box(f"V22_characters_vitrine_frosted_front_{i+1:03d}", [x, 1.58, z + 0.16], [1.72, 2.52, 0.06], mats["glass"], collection=characters, bevel=0.012)
        add_box(f"V22_characters_inner_warm_pinlight_{i+1:03d}", [x, 2.92, z + 0.22], [1.35, 0.05, 0.05], mats["warm_light"], collection=characters)
        add_box(f"V22_characters_shadow_puppet_silhouette_insert_{i+1:03d}", [x, 1.55, z + 0.24], [0.82, 1.18, 0.04], mats["brass" if i % 4 == 0 else "screen"], yaw=0.05 * (col - 4), collection=characters, bevel=0.008)
        if row == 3:
            add_box(f"V22_characters_low_collection_drawer_{col+1:02d}", [x, 0.54, z + 2.25], [2.25, 0.55, 1.1], mats["wood"], collection=characters, bevel=0.026)

    add_box("V22_characters_central_catalog_table", [-52, 0.62, -41.5], [16.5, 0.95, 4.6], mats["wood"], collection=characters, bevel=0.055)
    for i, x in enumerate([-58, -54, -50, -46]):
        add_box(f"V22_characters_catalog_glass_leaf_{i+1:02d}", [x, 1.35, -41.5], [3.4, 0.16, 3.5], mats["glass"], collection=characters, bevel=0.03)
    add_box("V22_characters_black_steel_overhead_grid", [-52, 5.5, -40], [48, 0.18, 0.16], mats["black_steel"], collection=ceiling)
    add_ceiling_cloud("V22_characters_archive_ceiling_rhythm", [-52, 5.74, -40], 44, 26, mats, ceiling, [-9, -4, 1, 6, 11])
    add_track_lights("V22_characters", [[-70, 5.22, -24], [-57, 5.22, -24], [-44, 5.22, -24], [-31, 5.22, -24], [-52, 5.22, -43]], mats, ceiling)
    add_floor_stop("V22_characters", [(-68, -32), (-56, -32), (-44, -32), (-32, -32), (-52, -46)], mats, characters)


def build_heritage_zone(mats, collections):
    heritage = collections["Heritage"]
    ceiling = collections["Ceiling"]

    add_box("V22_heritage_warm_archive_floor", [12, 0.022, -42], [47, 0.06, 36], mats["archive_paper"], collection=heritage, bevel=0.018)
    add_box("V22_heritage_archive_case_wall", [12, 2.55, -27.5], [44, 5.1, 0.72], mats["cream_wall"], collection=heritage, bevel=0.02)
    add_box("V22_heritage_deep_shadow_performance_wall", [12, 2.75, -61.0], [36, 5.5, 0.72], mats["shadow_wall"], collection=heritage, bevel=0.02)
    add_label("V22_heritage_zone_number", "05", [-7.5, 3.55, -29.2], 1.05, mats["brass"], yaw=math.pi, collection=heritage)
    add_label("V22_heritage_zone_title", "LIVING HERITAGE", [-7.5, 2.35, -29.2], 0.42, mats["brass"], yaw=math.pi, collection=heritage)
    add_zone_portal("V22_heritage_entry_archive_gate", [0, 0, -28.5], 10.2, 3.2, "LIVING HERITAGE", "05", mats, heritage, yaw=math.pi)
    add_box("V22_heritage_center_walnut_memory_table", [12, 0.66, -43.5], [15.6, 0.82, 3.8], mats["wood"], collection=heritage, bevel=0.055)
    add_box("V22_heritage_center_frosted_oral_history_glass", [12, 1.34, -43.5], [14.6, 0.14, 3.05], mats["glass"], collection=heritage, bevel=0.035)
    for i, x in enumerate([5.2, 9.8, 14.2, 18.8]):
        add_box(f"V22_heritage_memory_table_brass_document_edge_{i+1:02d}", [x, 1.46, -43.5 + (0.45 if i % 2 else -0.45)], [2.4, 0.045, 1.15], mats["brass"], yaw=0.1 * (i - 1.5), collection=heritage, bevel=0.006)

    for i in range(6):
        x = -4 + i * 6.4
        add_box(f"V22_heritage_archive_tall_cabinet_{i+1:02d}", [x, 2.2, -28.1], [4.5, 3.9, 0.36], mats["wood"], collection=heritage, bevel=0.022)
        add_box(f"V22_heritage_archive_frosted_door_{i+1:02d}", [x, 2.2, -27.85], [3.9, 3.35, 0.06], mats["glass"], collection=heritage, bevel=0.012)
        add_box(f"V22_heritage_archive_warm_label_line_{i+1:02d}", [x, 0.82, -27.75], [3.2, 0.06, 0.06], mats["warm_light"], collection=heritage)
        for j, yy in enumerate([1.35, 2.05, 2.75]):
            add_box(f"V22_heritage_archive_internal_shelf_{i+1:02d}_{j+1}", [x, yy, -27.72], [3.45, 0.045, 0.055], mats["brass"], collection=heritage, bevel=0.002)

    for i in range(10):
        col = i % 5
        row = i // 5
        x = -10 + col * 8
        z = -43 - row * 8
        add_wall_display_bay("V22_heritage_person_portrait_lightbox", [x, 2.4, z], 4.5, 2.85, mats["screen"], mats, heritage, yaw=math.pi, index=i + 1)
        add_box(f"V22_heritage_person_low_archive_drawer_{i+1:02d}", [x, 0.62, z - 2.0], [3.8, 0.55, 1.15], mats["wood"], collection=heritage, bevel=0.026)

    add_box("V22_heritage_performance_black_frame", [12, 3.0, -60.45], [18, 4.6, 0.38], mats["black_steel"], collection=heritage, bevel=0.02)
    add_box("V22_heritage_performance_translucent_screen", [12, 3.0, -60.16], [16.8, 4.0, 0.08], mats["screen"], collection=heritage, bevel=0.015)
    add_box("V22_heritage_performance_warm_lower_glow", [12, 0.9, -59.94], [15.2, 0.08, 0.08], mats["warm_light"], collection=heritage)
    for i, x in enumerate([4, 8, 12, 16, 20]):
        add_box(f"V22_heritage_shadow_screen_hanging_puppet_{i+1:02d}", [x, 2.65 + (i % 2) * 0.22, -59.86], [0.52, 1.55, 0.045], mats["black_steel"], yaw=0.1 * (i - 2), collection=heritage, bevel=0.006)
    add_ceiling_cloud("V22_heritage_archive_ceiling_cloud", [12, 5.72, -42], 36, 25, mats, ceiling, [-9, -4, 1, 6, 11])
    add_track_lights("V22_heritage", [[-2, 5.24, -31], [12, 5.24, -31], [26, 5.24, -31], [12, 5.24, -50]], mats, ceiling)
    add_floor_stop("V22_heritage", [(0, -36), (12, -36), (24, -36), (4, -48), (20, -48), (12, -56)], mats, heritage)


def build_ai_zone(mats, collections):
    ai = collections["AiLab"]
    ceiling = collections["Ceiling"]

    add_box("V22_ai_quiet_black_glass_floor", [62, 0.022, -42], [44, 0.06, 34], mats["ai_dark"], collection=ai, bevel=0.018)
    add_box("V22_ai_ivory_context_wall", [62, 2.5, -27.8], [40, 5.0, 0.72], mats["cream_wall"], collection=ai, bevel=0.02)
    add_box("V22_ai_back_wall_black_media_band", [62, 2.75, -58.5], [34, 4.8, 0.72], mats["black_steel"], collection=ai, bevel=0.02)
    add_label("V22_ai_zone_number", "06", [45, 3.55, -29.2], 1.05, mats["brass"], yaw=math.pi, collection=ai)
    add_label("V22_ai_zone_title", "GENERATIVE LAB", [45, 2.35, -29.2], 0.42, mats["brass"], yaw=math.pi, collection=ai)
    add_zone_portal("V22_ai_entry_quiet_lab_gate", [34.5, 0, -29.2], 9.2, 3.0, "GENERATIVE LAB", "06", mats, ai, yaw=math.pi / 2)
    add_box("V22_ai_walnut_context_bench", [62, 0.62, -28.7], [22.0, 0.68, 1.45], mats["wood"], collection=ai, bevel=0.045)
    add_box("V22_ai_frosted_ethics_note_band", [62, 2.42, -27.42], [26.0, 1.35, 0.08], mats["screen"], collection=ai, bevel=0.012)
    add_box("V22_ai_warm_context_caption_line", [62, 1.28, -27.35], [23.0, 0.06, 0.06], mats["warm_light"], collection=ai, bevel=0.003)

    for i in range(9):
        col = i % 3
        row = i // 3
        x = 49 + col * 10
        z = -32 - row * 8
        add_box(f"V22_ai_station_black_steel_desk_{i+1:02d}", [x, 0.75, z], [5.8, 1.1, 2.4], mats["black_steel"], collection=ai, bevel=0.045)
        add_box(f"V22_ai_station_frosted_interaction_screen_{i+1:02d}", [x, 2.35, z - 1.35], [4.8, 2.45, 0.08], mats["glass"], collection=ai, bevel=0.02)
        add_box(f"V22_ai_station_cyan_lower_prompt_line_{i+1:02d}", [x, 1.04, z - 1.23], [4.2, 0.055, 0.055], mats["cyan_light"], collection=ai)
        add_box(f"V22_ai_station_walnut_privacy_fin_left_{i+1:02d}", [x - 3.08, 1.85, z], [0.18, 2.55, 2.4], mats["wood"], collection=ai, bevel=0.016)
        add_box(f"V22_ai_station_walnut_privacy_fin_right_{i+1:02d}", [x + 3.08, 1.85, z], [0.18, 2.55, 2.4], mats["wood"], collection=ai, bevel=0.016)
        add_box(f"V22_ai_station_brass_control_knob_{i+1:02d}", [x - 1.8, 1.36, z - 0.55], [0.22, 0.12, 0.22], mats["brass"], collection=ai, bevel=0.018)
        add_box(f"V22_ai_station_warm_keyboard_line_{i+1:02d}", [x + 0.65, 1.34, z - 0.55], [2.5, 0.05, 0.055], mats["warm_light"], collection=ai, bevel=0.002)

    add_box("V22_ai_main_generation_screen_black_frame", [62, 2.95, -58.05], [18, 4.2, 0.34], mats["black_steel"], collection=ai, bevel=0.02)
    add_box("V22_ai_main_generation_screen_cyan_glass", [62, 2.95, -57.82], [16.8, 3.55, 0.08], mats["cyan"], collection=ai, bevel=0.018)
    add_box("V22_ai_main_screen_inner_shadow_theatre_band", [62, 3.0, -57.72], [13.8, 2.15, 0.045], mats["screen"], collection=ai, bevel=0.01)
    for i, x in enumerate([56, 59, 62, 65, 68]):
        add_box(f"V22_ai_generated_shadow_variant_{i+1:02d}", [x, 2.95 + 0.18 * math.sin(i), -57.66], [0.58, 1.3, 0.04], mats["black_steel"], yaw=0.08 * (i - 2), collection=ai, bevel=0.006)
    add_plane_mesh(
        "V22_ai_subtle_cyan_table_projection",
        [[51, 0.84, -34], [73, 0.84, -34], [69, 2.8, -55], [55, 2.8, -55]],
        mats["cyan"],
        collection=ai,
    )
    add_ceiling_cloud("V22_ai_quiet_lab_ceiling_cloud", [62, 5.72, -42], 36, 24, mats, ceiling, [-8, -3, 2, 7])
    add_track_lights("V22_ai", [[50, 5.22, -31], [62, 5.22, -31], [74, 5.22, -31], [62, 5.22, -50]], mats, ceiling)
    add_floor_stop("V22_ai", [(50, -34), (62, -34), (74, -34), (50, -42), (62, -42), (74, -42), (62, -54)], mats, ai)


def build_architecture(mats, collections):
    arch = collections["Architecture"]
    spine = collections["Spine"]
    forum = collections["Forum"]
    origin = collections["Origin"]
    ceiling = collections["Ceiling"]

    # Ground and overall spatial plinth.
    add_box("V22_continuous_warm_grey_stone_floor", [0, -0.06, 0], [138, 0.12, 134], mats["stone_floor"], collection=arch)
    add_box("V22_entry_dark_threshold_stone", [0, 0.015, 59], [22, 0.08, 18], mats["dark_stone"], collection=arch, bevel=0.02)
    add_box("V22_spine_ivory_stone_runner", [0, 0.025, 31], [13.2, 0.06, 58], mats["cream_wall"], collection=spine, bevel=0.02)

    # Brass floor inlay, axis, and directional rhythm.
    add_box("V22_main_axis_brass_floor_line", [0, 0.08, 31], [0.22, 0.035, 58], mats["brass"], collection=spine, bevel=0.012)
    for i, z in enumerate([54, 46, 38, 30, 22, 14, 6]):
        add_box(f"V22_spine_cross_brass_inlay_{i+1:02d}", [0, 0.085, z], [10.8, 0.032, 0.13], mats["brass"], collection=spine)
    for x in [-7.2, 7.2]:
        add_box(f"V22_spine_dark_edge_line_{'west' if x < 0 else 'east'}", [x, 0.09, 31], [0.16, 0.03, 56], mats["black_steel"], collection=spine)

    # Entrance: layered contemporary ritual portal.
    add_box("V22_entry_outer_black_steel_portal_header", [0, 6.45, 65.4], [24, 1.1, 1.2], mats["black_steel"], collection=arch, bevel=0.05)
    add_box("V22_entry_outer_black_steel_portal_left", [-12.2, 3.1, 65.4], [1.1, 6.2, 1.2], mats["black_steel"], collection=arch, bevel=0.05)
    add_box("V22_entry_outer_black_steel_portal_right", [12.2, 3.1, 65.4], [1.1, 6.2, 1.2], mats["black_steel"], collection=arch, bevel=0.05)
    add_box("V22_entry_inner_walnut_gate_header", [0, 5.2, 59.0], [18.4, 0.65, 0.75], mats["wood"], collection=arch, bevel=0.035)
    add_box("V22_entry_inner_walnut_gate_left", [-9.6, 2.7, 59.0], [0.56, 5.4, 0.75], mats["wood"], collection=arch, bevel=0.035)
    add_box("V22_entry_inner_walnut_gate_right", [9.6, 2.7, 59.0], [0.56, 5.4, 0.75], mats["wood"], collection=arch, bevel=0.035)
    add_box("V22_entry_translucent_shadow_lintel_screen", [0, 3.78, 58.15], [12.8, 2.6, 0.1], mats["screen"], collection=arch, bevel=0.015)
    add_box("V22_entry_backlit_shadow_mountain_band", [0, 4.08, 57.95], [15.8, 0.46, 0.08], mats["cyan"], collection=arch, bevel=0.012)
    for i, x in enumerate([-5.4, -3.2, -1.4, 1.2, 3.1, 5.0]):
        add_box(f"V22_entry_abstract_shadow_mountain_silhouette_{i+1:02d}", [x, 3.72 + (i % 3) * 0.16, 57.88], [2.25, 0.09, 0.06], mats["black_steel"], yaw=(-0.18 + i * 0.07), collection=arch, bevel=0.004)
    add_label("V22_entry_small_cloud_shadow_sign", "CLOUD SHADOW", [0, 4.72, 57.86], 0.82, mats["brass"], yaw=0, collection=arch)
    add_box("V22_entry_outer_shadow_screen_left_layer", [-7.4, 3.25, 61.2], [0.12, 3.2, 6.4], mats["screen"], collection=arch, bevel=0.012)
    add_box("V22_entry_outer_shadow_screen_right_layer", [7.4, 3.25, 61.2], [0.12, 3.2, 6.4], mats["screen"], collection=arch, bevel=0.012)
    for i, x in enumerate([-8.8, -6.8, 6.8, 8.8]):
        add_box(f"V22_entry_deep_walnut_side_louver_{i+1:02d}", [x, 3.0, 62.6], [0.18, 4.8, 0.36], mats["wood"], collection=arch, bevel=0.012)

    for side, x in [("west", -13.8), ("east", 13.8)]:
        add_box(f"V22_entry_{side}_thick_ivory_return_wall", [x, 2.5, 54.8], [1.2, 5.0, 17.4], mats["cream_wall"], collection=arch, bevel=0.025)
        add_box(f"V22_entry_{side}_low_washer_black_base", [x * 0.96, 0.55, 49.0], [0.3, 0.36, 9.8], mats["black_steel"], collection=arch, bevel=0.018)
        add_box(f"V22_entry_{side}_warm_wash_light", [x * 0.95, 0.9, 49.0], [0.05, 0.08, 9.4], mats["warm_light"], collection=arch)

    # Spine side walls and lattice layers.
    for side, x in [("west", -10.6), ("east", 10.6)]:
        add_box(f"V22_spine_{side}_ivory_boundary_wall", [x, 2.55, 31.5], [0.65, 5.1, 47], mats["cream_wall"], collection=spine, bevel=0.02)
        add_box(f"V22_spine_{side}_dark_shadow_reveal", [x * 0.985, 2.65, 31.5], [0.16, 4.75, 45], mats["shadow_wall"], collection=spine, bevel=0.01)
        for i, z in enumerate(range(12, 53, 4)):
            add_box(f"V22_spine_{side}_vertical_walnut_lattice_{i+1:02d}", [x * 0.93, 2.82, z], [0.18, 4.15, 0.28], mats["wood"], collection=spine, bevel=0.012)
        for i, y in enumerate([1.1, 2.35, 3.6]):
            add_box(f"V22_spine_{side}_horizontal_shadow_rail_{i+1}", [x * 0.928, y, 31.5], [0.12, 0.16, 45.0], mats["black_steel"], collection=spine, bevel=0.006)
        for i, z in enumerate([49, 41, 33, 25, 17, 9]):
            add_box(f"V22_spine_{side}_recessed_wayfinding_lightbox_{i+1:02d}", [x * 0.89, 2.25, z], [0.09, 1.15, 2.1], mats["screen"], collection=spine, bevel=0.01)
            add_box(f"V22_spine_{side}_tiny_brass_wayfinding_tick_{i+1:02d}", [x * 0.885, 1.18, z - 0.82], [0.055, 0.055, 1.2], mats["brass"], collection=spine, bevel=0.002)

    # Spine suspended ceiling, square lantern array, and linear baffles.
    add_box("V22_spine_floating_black_steel_ceiling_spine", [0, 5.95, 31], [13.6, 0.42, 50], mats["black_steel"], collection=ceiling, bevel=0.02)
    for i, z in enumerate(range(10, 55, 5)):
        add_box(f"V22_spine_cross_walnut_ceiling_baffle_{i+1:02d}", [0, 5.58, z], [16.4, 0.24, 0.38], mats["wood"], collection=ceiling, bevel=0.014)
    lantern_positions = [52, 46, 40, 34, 28, 22, 16, 10]
    for i, z in enumerate(lantern_positions):
        for x in (-3.6, 3.6) if i % 2 else (0,):
            add_box(f"V22_spine_square_lantern_{i+1:02d}_{'c' if x == 0 else ('w' if x < 0 else 'e')}", [x, 4.52, z], [1.05, 1.05, 1.05], mats["lantern"], collection=ceiling, bevel=0.05)
            add_box(f"V22_spine_lantern_black_cap_{i+1:02d}_{x}", [x, 5.12, z], [1.22, 0.12, 1.22], mats["black_steel"], collection=ceiling, bevel=0.01)

    # Forum: contemporary shadow theatre rather than a bare round platform.
    add_cylinder("V22_forum_honed_stone_circular_floor", [0, 0.02, 1.5], 15.2, 0.08, mats["dark_stone"], collection=forum, bevel=0.025)
    add_torus("V22_forum_brass_outer_axis_ring", [0, 0.14, 1.5], 13.55, 0.11, mats["brass"], collection=forum, minor_segments=8)
    add_cylinder("V22_forum_warm_wood_shadow_stage", [0, 0.42, -2.0], 5.6, 0.72, mats["wood_light"], collection=forum, bevel=0.06)
    add_box("V22_forum_black_steel_proscenium_left", [-8.4, 3.1, -7.9], [0.42, 5.8, 0.5], mats["black_steel"], collection=forum, bevel=0.025)
    add_box("V22_forum_black_steel_proscenium_right", [8.4, 3.1, -7.9], [0.42, 5.8, 0.5], mats["black_steel"], collection=forum, bevel=0.025)
    add_box("V22_forum_black_steel_proscenium_header", [0, 5.95, -7.9], [17.2, 0.42, 0.5], mats["black_steel"], collection=forum, bevel=0.025)
    add_box("V22_forum_translucent_shadow_play_screen", [0, 3.0, -8.05], [15.6, 4.25, 0.12], mats["screen"], collection=forum, bevel=0.02)
    add_box("V22_forum_warm_low_screen_light", [0, 0.82, -7.86], [13.5, 0.08, 0.08], mats["warm_light"], collection=forum)
    add_plane_mesh(
        "V22_forum_subtle_projection_volume",
        [[-5.8, 0.95, -7.78], [5.8, 0.95, -7.78], [2.2, 3.4, 5.8], [-2.2, 3.4, 5.8]],
        mats["cyan"],
        collection=forum,
    )
    for row, radius in enumerate([9.6, 11.4, 13.2]):
        for idx, angle in enumerate([-62, -43, -24, -8, 8, 24, 43, 62]):
            rad = math.radians(angle)
            x = math.sin(rad) * radius
            z = 6.6 + math.cos(rad) * radius * 0.42
            yaw = -rad
            add_box(f"V22_forum_curved_walnut_bench_r{row+1}_{idx+1:02d}", [x, 0.78 + row * 0.18, z], [2.1, 0.42, 1.05], mats["wood"], yaw=yaw, bevel=0.045, collection=forum)
            add_box(f"V22_forum_black_bench_shadow_base_r{row+1}_{idx+1:02d}", [x, 0.38 + row * 0.18, z + 0.12], [2.05, 0.24, 0.92], mats["black_steel"], yaw=yaw, bevel=0.025, collection=forum)
    for i, x in enumerate([-5.2, -2.6, 0, 2.6, 5.2]):
        add_box(f"V22_forum_shadow_puppet_performance_insert_{i+1:02d}", [x, 2.72 + (i % 2) * 0.18, -7.82], [0.48, 1.28, 0.045], mats["black_steel"], yaw=0.06 * (i - 2), collection=forum, bevel=0.006)
    for i, angle in enumerate([-70, -50, 50, 70]):
        rad = math.radians(angle)
        add_box(f"V22_forum_black_acoustic_side_fin_{i+1:02d}", [math.sin(rad) * 14.0, 2.8, -3.2 + math.cos(rad) * 4.0], [0.22, 3.9, 3.6], mats["wood"], yaw=-rad * 0.32, collection=forum, bevel=0.018)
    add_torus("V22_forum_suspended_warm_light_ring", [0, 5.45, 1.5], 10.8, 0.08, mats["warm_light"], collection=ceiling)
    add_torus("V22_forum_suspended_cyan_media_ring", [0, 5.24, 1.5], 8.45, 0.035, mats["cyan_light"], collection=ceiling, minor_segments=8)

    # Origin sample zone: real exhibition system with wall cabinets, vitrines, tracks, and stopping points.
    add_box("V22_origin_gallery_warm_stone_floor_insert", [-47, 0.02, 32], [48, 0.06, 36], mats["dark_stone"], collection=origin, bevel=0.018)
    add_box("V22_origin_west_wall_long_ivory_cabinet_back", [-68.5, 2.55, 31], [0.74, 5.1, 35], mats["cream_wall"], collection=origin, bevel=0.02)
    add_box("V22_origin_north_wall_shadow_limeline_band", [-47, 2.75, 50.5], [42, 4.6, 0.7], mats["shadow_wall"], collection=origin, bevel=0.02)
    add_box("V22_origin_entry_folded_walnut_threshold", [-18.2, 2.6, 31], [0.7, 5.2, 17], mats["wood"], yaw=0.34, collection=origin, bevel=0.025)
    add_label("V22_origin_zone_brass_number", "01", [-21.6, 3.7, 43.8], 1.35, mats["brass"], yaw=-math.pi / 2, collection=origin)
    add_label("V22_origin_zone_label", "ORIGIN ARCHIVE", [-21.6, 2.35, 43.8], 0.48, mats["brass"], yaw=-math.pi / 2, collection=origin)

    # Wall display bays and light boxes.
    origin_wall_z = [44, 38, 32, 26, 20]
    for i, z in enumerate(origin_wall_z):
        add_box(f"V22_origin_wall_case_black_steel_frame_{i+1:02d}", [-67.92, 2.45, z], [0.36, 3.55, 4.72], mats["black_steel"], collection=origin, bevel=0.018)
        add_box(f"V22_origin_wall_case_frosted_glass_{i+1:02d}", [-67.69, 2.45, z], [0.08, 3.18, 4.18], mats["glass"], collection=origin, bevel=0.012)
        add_box(f"V22_origin_case_internal_warm_light_{i+1:02d}", [-67.62, 4.18, z], [0.04, 0.07, 3.9], mats["warm_light"], collection=origin)
        add_box(f"V22_origin_low_object_rail_{i+1:02d}", [-65.9, 0.82, z], [2.6, 0.36, 3.3], mats["wood"], collection=origin, bevel=0.035)

    # Folded timeline wall, not a flat row of blocks.
    folded = [
        ("A", [-56.4, 2.58, 13.4], [9.6, 4.15, 0.42], -0.52),
        ("B", [-47.2, 2.58, 16.9], [9.6, 4.15, 0.42], 0.38),
        ("C", [-39.5, 2.58, 22.4], [9.6, 4.15, 0.42], -0.48),
        ("D", [-34.6, 2.58, 31.4], [11.5, 4.15, 0.42], 0.18),
    ]
    for idx, (suffix, pos, size, yaw) in enumerate(folded):
        add_box(f"V22_origin_folded_timeline_black_frame_{suffix}", pos, [size[0] + 0.42, size[1] + 0.38, size[2] + 0.06], mats["black_steel"], yaw=yaw, collection=origin, bevel=0.016)
        add_box(f"V22_origin_folded_timeline_shadow_paper_panel_{suffix}", [pos[0], pos[1], pos[2] - 0.035], size, mats["screen"], yaw=yaw, collection=origin, bevel=0.015)
        add_box(f"V22_origin_folded_timeline_brass_caption_rail_{suffix}", [pos[0], 0.92, pos[2] + 0.12], [size[0] * 0.75, 0.08, 0.08], mats["brass"], yaw=yaw, collection=origin, bevel=0.006)

    for i, x in enumerate([-58, -49, -40]):
        add_box(f"V22_origin_table_vitrine_dark_plinth_{i+1:02d}", [x, 0.62, 36.8 - i * 3.2], [5.2, 0.95, 2.5], mats["wood"], yaw=0.08 * (i - 1), collection=origin, bevel=0.05)
        add_box(f"V22_origin_table_vitrine_glass_hood_{i+1:02d}", [x, 1.35, 36.8 - i * 3.2], [4.78, 0.82, 2.08], mats["glass"], yaw=0.08 * (i - 1), collection=origin, bevel=0.045)
        add_box(f"V22_origin_table_vitrine_brass_edge_{i+1:02d}", [x, 1.82, 36.8 - i * 3.2], [4.9, 0.08, 2.18], mats["brass"], yaw=0.08 * (i - 1), collection=origin, bevel=0.01)

    # Origin ceiling and track lights.
    for i, x in enumerate([-63.5, -55.5, -47.5, -39.5, -31.5]):
        add_box(f"V22_origin_track_black_rail_{i+1:02d}", [x, 5.25, 45.5], [5.2, 0.08, 0.12], mats["black_steel"], collection=ceiling)
        for j in range(3):
            add_box(f"V22_origin_adjustable_track_light_{i+1:02d}_{j+1}", [x - 1.75 + j * 1.75, 5.02, 44.9], [0.28, 0.22, 0.28], mats["warm_light"], yaw=0.35, collection=ceiling, bevel=0.03)
    for i, z in enumerate([17, 23, 29, 35, 41, 47]):
        add_box(f"V22_origin_low_wall_washer_warm_{i+1:02d}", [-68.05, 0.72, z], [0.05, 0.08, 2.6], mats["warm_light"], collection=origin)

    # Stopping points as subtle brass discs.
    for i, p in enumerate([[-59, 0.095, 42], [-56, 0.095, 31], [-47, 0.095, 25], [-38, 0.095, 36], [-25, 0.095, 31]]):
        add_cylinder(f"V22_origin_brass_stopping_point_{i+1:02d}", p, 0.52, 0.025, mats["brass"], vertices=48, collection=origin)

    # Connector thresholds for the five completed V22 wings.
    connector_specs = [
        ("craft", [22.2, 0.06, 42], [4.6, 0.08, 18]),
        ("regions", [24.0, 0.06, 9], [5.2, 0.08, 15]),
        ("characters", [-22.0, 0.06, -30], [5.2, 0.08, 16]),
        ("heritage", [0.0, 0.06, -28], [14.0, 0.08, 4.2]),
        ("ai", [34.0, 0.06, -30], [5.2, 0.08, 16]),
    ]
    for zone, pos, size in connector_specs:
        add_box(f"V22_{zone}_brass_threshold_inlay", pos, size, mats["brass"], collection=arch, bevel=0.006)


def build_protocol(mats, collections):
    protocol = collections["Protocol"]
    proxy_mat = mats["transparent_proxy"]

    # Protocol volumes stay stable while V22 expands the gallery into six authored zones.
    add_zone("ZONE_origin", "origin", [-49, 2.5, 31], [58, 6, 42], protocol, proxy_mat)
    add_zone("ZONE_craft", "craft", [50, 2.5, 42], [62, 6, 42], protocol, proxy_mat)
    add_zone("ZONE_regions", "regions", [62, 2.5, 6], [48, 6, 36], protocol, proxy_mat)
    add_zone("ZONE_characters", "characters", [-52, 2.5, -40], [58, 6, 44], protocol, proxy_mat)
    add_zone("ZONE_heritage", "heritage", [12, 2.5, -42], [48, 6, 38], protocol, proxy_mat)
    add_zone("ZONE_ai_lab", "ai-lab", [62, 2.5, -42], [48, 6, 38], protocol, proxy_mat)

    # Navigation.
    add_nav("SPAWN_main_entry", [0, 1.62, 58], 0, -0.035, "spawn", protocol)
    add_nav("NAV_forum", [0, 1.62, 10], 0, -0.05, "nav", protocol)
    add_nav("NAV_origin_entry", [-18, 1.62, 33], -1.15, -0.04, "nav", protocol)
    add_nav("NAV_origin_return", [-20, 1.62, 42], 1.2, -0.04, "nav", protocol)
    add_nav("NAV_craft_entry", [20, 1.62, 43], 1.2, -0.04, "nav", protocol)
    add_nav("NAV_craft_return", [31, 1.62, 52], -1.45, -0.04, "nav", protocol)
    add_nav("NAV_regions_entry", [22, 1.62, 9], 1.3, -0.04, "nav", protocol)
    add_nav("NAV_regions_return", [48, 1.62, 13], -1.45, -0.04, "nav", protocol)
    add_nav("NAV_characters_entry", [-18, 1.62, -26], -1.4, -0.04, "nav", protocol)
    add_nav("NAV_characters_return", [-38, 1.62, -22], 1.35, -0.04, "nav", protocol)
    add_nav("NAV_heritage_entry", [0, 1.62, -25], 0, -0.04, "nav", protocol)
    add_nav("NAV_heritage_return", [13, 1.62, -26], math.pi, -0.04, "nav", protocol)
    add_nav("NAV_ai_entry", [32, 1.62, -25], 1.35, -0.04, "nav", protocol)
    add_nav("NAV_ai_return", [50, 1.62, -27], -1.45, -0.04, "nav", protocol)

    # Origin sample anchors.
    origin_positions = [
        [-67.38, 2.35, 44],
        [-67.38, 2.35, 38],
        [-67.38, 2.35, 32],
        [-67.38, 2.35, 26],
        [-67.38, 2.35, 20],
        [-56.4, 2.55, 13.1],
        [-47.2, 2.55, 16.6],
        [-39.5, 2.55, 22.1],
        [-34.6, 2.55, 31.1],
        [-58, 2.18, 36.8],
        [-49, 2.18, 33.6],
        [-40, 2.18, 30.4],
        [-28.5, 2.35, 43.6],
    ]
    origin_yaws = [math.pi / 2] * 5 + [-0.52, 0.38, -0.48, 0.18, 0.08, 0, -0.08, -math.pi / 2]
    for i, (pos, yaw) in enumerate(zip(origin_positions, origin_yaws), start=1):
        add_anchor(f"ANCHOR_origin_timeline_{i:03d}", pos, yaw, "origin", "image-panel", i, protocol)

    # Craft anchors, retaining backend slot names.
    craft_steps = ["select", "prep", "draft", "transfer", "carve", "paint", "finish", "assemble"]
    for i, step in enumerate(craft_steps):
        row = i // 4
        col = i % 4
        add_anchor(f"ANCHOR_craft_step_{step}_001", [34 + col * 8.2, 2.25, 51 - row * 12], math.pi, "craft", "image-panel", i + 1, protocol)
    for i in range(6):
        add_anchor(f"ANCHOR_craft_material_{i+1:03d}", [34 + (i % 3) * 10, 1.95, 36 - (i // 3) * 7], math.pi * 0.92, "craft", "image-panel", i + 1, protocol)

    # Regions anchors.
    add_anchor("ANCHOR_regions_map_screen_001", [62, 2.8, -8.5], 0, "regions", "map-layer", 1, protocol)
    for i in range(8):
        add_anchor(f"ANCHOR_regions_branch_{i+1:03d}", [48 + (i % 4) * 9, 2.2, 17 - (i // 4) * 8], math.pi, "regions", "image-panel", i + 1, protocol)

    # Character anchors in vitrine rows.
    for i in range(36):
        col = i % 9
        row = i // 9
        add_anchor(f"ANCHOR_characters_vitrine_{i+1:03d}", [-72 + col * 5.2, 2.05, -22 - row * 7], 0, "characters", "vitrine-item", i + 1, protocol)

    # Heritage anchors.
    for i in range(6):
        add_anchor(f"ANCHOR_heritage_archive_{i+1:03d}", [-6 + i * 5.8, 2.18, -32], math.pi, "heritage", "text-plaque", i + 1, protocol)
    for i in range(10):
        add_anchor(f"ANCHOR_heritage_person_{i+1:03d}", [-10 + (i % 5) * 8, 2.25, -43 - (i // 5) * 8], math.pi, "heritage", "image-panel", i + 1, protocol)
    add_anchor("ANCHOR_heritage_performance_001", [12, 2.6, -60], 0, "heritage", "video-screen", 1, protocol)

    # AI anchors.
    for i in range(9):
        add_anchor(f"ANCHOR_ai_station_{i+1:03d}", [49 + (i % 3) * 10, 2.2, -32 - (i // 3) * 8], math.pi, "ai-lab", "ai-station", i + 1, protocol)

    # Runtime collision proxies. Names stay compatible with the existing prefix protocol.
    collision_specs = [
        ("COLLISION_V6_outer_wall_01", [0, 2.1, 69.2], [30, 4.2, 1.2]),
        ("COLLISION_V6_outer_wall_02", [-15.5, 2.1, 56], [1.2, 4.2, 28]),
        ("COLLISION_V6_outer_wall_04", [15.5, 2.1, 56], [1.2, 4.2, 28]),
        ("COLLISION_V6_outer_wall_05", [-74, 2.1, 31], [1.2, 4.2, 45]),
        ("COLLISION_V6_outer_wall_06", [-47, 2.1, 53.5], [55, 4.2, 1.2]),
        ("COLLISION_V6_outer_wall_07", [-21, 2.1, 20], [1.2, 4.2, 22]),
        ("COLLISION_V6_outer_wall_08", [74, 2.1, 52], [1.2, 4.2, 32]),
        ("COLLISION_V6_outer_wall_09", [46, 2.1, 62], [56, 4.2, 1.2]),
        ("COLLISION_V6_outer_wall_10", [86, 2.1, 5], [1.2, 4.2, 50]),
        ("COLLISION_V6_outer_wall_11", [62, 2.1, -64], [58, 4.2, 1.2]),
        ("COLLISION_V6_outer_wall_12", [-53, 2.1, -64], [58, 4.2, 1.2]),
        ("COLLISION_V6_outer_wall_13", [-82, 2.1, -40], [1.2, 4.2, 48]),
        ("COLLISION_V6_outer_wall_14", [-5, 2.1, -66], [35, 4.2, 1.2]),
        ("COLLISION_V6_obstacle_forum", [0, 0.7, -2], [12.2, 1.4, 9.4]),
        ("COLLISION_V6_obstacle_regions_core", [62, 0.8, 6], [12, 1.6, 8]),
        ("COLLISION_V6_obstacle_ai_core", [62, 0.8, -42], [16, 1.6, 10]),
        ("COLLISION_V6_obstacle_heritage_courtyard", [12, 0.8, -42], [15, 1.6, 10]),
        ("COLLISION_V6_obstacle_characters_table", [-52, 0.8, -40], [18, 1.6, 11]),
    ]
    for i in range(8):
        collision_specs.append((f"COLLISION_V6_craft_table_{i+1:02d}", [34 + (i % 4) * 8.2, 0.8, 51 - (i // 4) * 12], [4.8, 1.6, 2.2]))
    for name, center, size in collision_specs:
        add_collision(name, center, size, protocol, proxy_mat)


def build_lighting(collections):
    lights = collections["Lights"]
    world = bpy.context.scene.world or bpy.data.worlds.new("World")
    bpy.context.scene.world = world
    world.color = (0.072, 0.066, 0.058)

    bpy.ops.object.light_add(type="AREA", location=three_loc([0, 9, 34]))
    obj = bpy.context.object
    obj.name = "V22_render_large_warm_spine_softbox"
    obj.data.energy = 980
    obj.data.size = 28
    link_to(lights, obj)

    bpy.ops.object.light_add(type="AREA", location=three_loc([-38, 18, 28]))
    obj = bpy.context.object
    obj.name = "V22_render_roofcut_museum_top_fill"
    obj.data.energy = 680
    obj.data.size = 65
    link_to(lights, obj)

    bpy.ops.object.light_add(type="AREA", location=three_loc([-48, 6, 35]))
    obj = bpy.context.object
    obj.name = "V22_render_origin_gallery_wallwash"
    obj.data.energy = 780
    obj.data.size = 12
    point_at(obj, [-60, 2, 32])
    link_to(lights, obj)

    bpy.ops.object.light_add(type="AREA", location=three_loc([0, 7, -5]))
    obj = bpy.context.object
    obj.name = "V22_render_forum_shadow_screen_warm"
    obj.data.energy = 460
    obj.data.size = 8
    point_at(obj, [0, 2.4, -2])
    link_to(lights, obj)

    area_lights = [
        ("V22_render_craft_workshop_softbox", [50, 7.2, 48], [50, 2.2, 42], 650, 17),
        ("V22_render_regions_map_softbox", [62, 7.2, 6], [62, 2.5, 4], 650, 16),
        ("V22_render_characters_gallery_softbox", [-52, 7.2, -38], [-52, 2.2, -39], 640, 18),
        ("V22_render_heritage_archive_softbox", [12, 7.0, -42], [12, 2.2, -43], 640, 16),
        ("V22_render_ai_lab_softbox", [62, 7.0, -43], [62, 2.2, -44], 560, 15),
    ]
    for name, pos, target, energy, size in area_lights:
        bpy.ops.object.light_add(type="AREA", location=three_loc(pos))
        obj = bpy.context.object
        obj.name = name
        obj.data.energy = energy
        obj.data.size = size
        point_at(obj, target)
        link_to(lights, obj)

    for i, pos in enumerate([[0, 5.4, 56], [0, 5.4, 42], [0, 5.4, 28], [0, 5.4, 14]]):
        bpy.ops.object.light_add(type="POINT", location=three_loc(pos))
        obj = bpy.context.object
        obj.name = f"V22_render_warm_lantern_fill_{i+1:02d}"
        obj.data.energy = 95
        obj.data.color = (1.0, 0.68, 0.34)
        obj.data.shadow_soft_size = 4
        link_to(lights, obj)

    bpy.ops.object.light_add(type="POINT", location=three_loc([30, 3.4, -12]))
    obj = bpy.context.object
    obj.name = "V22_render_restrained_cyan_tech_fill"
    obj.data.energy = 70
    obj.data.color = (0.12, 0.78, 1.0)
    obj.data.shadow_soft_size = 8
    link_to(lights, obj)

    for i, pos in enumerate([[62, 3.2, 0], [62, 3.1, -44], [50, 3.0, 44]]):
        bpy.ops.object.light_add(type="POINT", location=three_loc(pos))
        obj = bpy.context.object
        obj.name = f"V22_render_restrained_cyan_zone_accent_{i+1:02d}"
        obj.data.energy = 48
        obj.data.color = (0.1, 0.75, 1.0)
        obj.data.shadow_soft_size = 7
        link_to(lights, obj)

    detail_fills = [
        ("V22_render_origin_near_threshold_fill", [-24, 4.2, 41], [-36, 2.0, 32], 260, 7),
        ("V22_render_regions_foreground_floor_fill", [50, 3.6, 8], [62, 1.1, 4], 220, 9),
        ("V22_render_heritage_front_case_fill", [28, 3.8, -34], [14, 1.8, -44], 240, 8),
        ("V22_render_ai_front_glass_fill", [77, 3.8, -31], [62, 1.8, -43], 220, 8),
    ]
    for name, pos, target, energy, size in detail_fills:
        bpy.ops.object.light_add(type="AREA", location=three_loc(pos))
        obj = bpy.context.object
        obj.name = name
        obj.data.energy = energy
        obj.data.size = size
        point_at(obj, target)
        link_to(lights, obj)


def build_V22_refinement_layer(mats, collections):
    arch = collections["Architecture"]
    spine = collections["Spine"]
    origin = collections["Origin"]
    craft = collections["Craft"]
    regions = collections["Regions"]
    characters = collections["Characters"]
    heritage = collections["Heritage"]
    ai = collections["AiLab"]
    refine = collections["Refinement"]

    # Entrance and spine: more museum-like foreground depth and legible wayfinding.
    for i, z in enumerate([64.2, 61.4, 58.6]):
        width = 15.8 - i * 1.7
        add_box(f"V22_entry_layered_vellum_shadow_scrim_{i+1:02d}", [0, 3.02 + i * 0.28, z], [width, 0.08, 0.06], mats["vellum_panel"], collection=arch, bevel=0.012)
    for side, x in [("west", -6.15), ("east", 6.15)]:
        add_box(f"V22_spine_{side}_directory_black_steel_totem", [x, 1.78, 46.5], [0.42, 2.72, 1.8], mats["black_steel"], collection=spine, bevel=0.028)
        add_box(f"V22_spine_{side}_directory_vellum_face", [x * 0.99, 1.9, 46.5], [0.06, 2.05, 1.28], mats["vellum_panel"], collection=spine, bevel=0.012)
        add_box(f"V22_spine_{side}_directory_warm_reveal", [x * 0.985, 0.72, 46.5], [0.05, 0.06, 1.42], mats["warm_light"], collection=spine)
    for i, z in enumerate([51.8, 43.8, 35.8, 27.8, 19.8, 11.8]):
        add_box(f"V22_spine_low_wallwash_warm_sill_west_{i+1:02d}", [-9.34, 0.7, z], [0.06, 0.06, 2.1], mats["warm_light"], collection=spine)
        add_box(f"V22_spine_low_wallwash_warm_sill_east_{i+1:02d}", [9.34, 0.7, z], [0.06, 0.06, 2.1], mats["warm_light"], collection=spine)

    # Forum: add a readable proscenium datum and discreet technical layer without becoming cyber.
    for i, x in enumerate([-6.6, -3.3, 0, 3.3, 6.6]):
        add_box(f"V22_forum_screen_mount_brass_pin_{i+1:02d}", [x, 4.92, -7.75], [0.16, 0.42, 0.08], mats["brass"], collection=refine, bevel=0.012)
        add_box(f"V22_forum_shadow_puppet_lower_articulation_{i+1:02d}", [x + 0.18, 1.84, -7.72], [0.32, 0.48, 0.04], mats["black_steel"], yaw=0.12 * (i - 2), collection=refine, bevel=0.005)
    add_box("V22_forum_front_step_warm_reveal", [0, 0.72, 6.35], [12.4, 0.07, 0.08], mats["warm_light"], collection=refine, bevel=0.004)

    # Origin: brighten the near black threshold and give cases real inner content.
    add_box("V22_origin_entry_folded_threshold_vellum_reveal", [-19.2, 2.48, 36.6], [0.08, 2.8, 9.2], mats["vellum_panel"], yaw=0.34, collection=origin, bevel=0.012)
    add_box("V22_origin_near_axis_low_warm_sill", [-20.2, 0.82, 36.4], [0.08, 0.08, 8.2], mats["warm_light"], yaw=0.34, collection=origin)
    for i, z in enumerate([44, 38, 32, 26, 20]):
        add_box(f"V22_origin_wall_case_archive_mount_{i+1:02d}", [-67.52, 2.35, z - 0.82], [0.055, 1.55, 0.96], mats["paper_label"], collection=origin, bevel=0.006)
        add_box(f"V22_origin_wall_case_shadow_cutout_{i+1:02d}", [-67.48, 2.42, z + 0.62], [0.045, 1.18, 0.52], mats["black_steel"], collection=origin, bevel=0.004)
        add_box(f"V22_origin_wall_case_lower_object_line_{i+1:02d}", [-67.47, 1.2, z], [0.04, 0.05, 2.5], mats["brass"], collection=origin)
    add_case_objects("V22_origin_table_archive_micro_artifacts", [[-58, 1.92, 36.8], [-49, 1.92, 33.6], [-40, 1.92, 30.4], [-55.8, 1.92, 35.8], [-46.8, 1.92, 32.6]], mats, origin, "paper_label")

    # Craft: make the vitrines feel populated and the tool wall less flat.
    for i, x in enumerate([34, 42.2, 50.4, 58.6, 66.8]):
        add_box(f"V22_craft_cutting_mat_green_vellum_{i+1:02d}", [x, 1.87, 51.12], [1.35, 0.035, 0.82], mats["soft_teal_glass"], yaw=0.04 * (i - 2), collection=craft, bevel=0.006)
        add_box(f"V22_craft_brass_tool_handle_{i+1:02d}", [x + 0.34, 2.12, 50.84], [0.12, 0.42, 0.12], mats["brass"], yaw=0.18, collection=craft, bevel=0.012)
    for i, z in enumerate([55, 51, 47, 43, 39, 35, 31]):
        add_box(f"V22_craft_tool_wall_warm_backlight_{i+1:02d}", [77.86, 1.7, z], [0.05, 0.06, 2.4], mats["warm_light"], collection=craft)
        add_box(f"V22_craft_tool_wall_hanging_blade_{i+1:02d}", [77.72, 2.45, z + 0.64], [0.05, 0.74, 0.12], mats["brass"], yaw=0.1, collection=craft, bevel=0.006)

    # Regions: add map contours, branch-school labels, and a warmer foreground edge.
    for i, z in enumerate([-7.6, -5.6, -3.7, -1.9, -0.2]):
        add_box(f"V22_regions_large_map_brass_contour_{i+1:02d}", [62, 3.18 + i * 0.12, z], [18.2 - i * 1.7, 0.035, 0.045], mats["brass"], collection=regions, bevel=0.003)
    for i, pos in enumerate([[48, 2.45, 17], [57, 2.45, 17], [66, 2.45, 17], [75, 2.45, 17], [48, 2.45, 9], [57, 2.45, 9], [66, 2.45, 9], [75, 2.45, 9]]):
        add_box(f"V22_regions_branch_school_paper_caption_{i+1:02d}", [pos[0], 1.05, pos[2] + 1.62], [3.9, 0.08, 0.42], mats["paper_label"], collection=regions, bevel=0.006)
    for i, x in enumerate([50.5, 58.2, 65.8, 73.5]):
        add_box(f"V22_regions_foreground_brass_floor_tick_{i+1:02d}", [x, 0.102, 2.2], [3.4, 0.026, 0.045], mats["brass"], collection=regions, bevel=0.003)

    # Characters: enrich the repeated vitrine rhythm with mounts and small shadow variations.
    for i in range(18):
        col = i % 9
        row = i // 9
        x = -72 + col * 5.2
        z = -22 - row * 7
        add_box(f"V22_characters_label_block_{i+1:02d}", [x, 0.78, z + 0.32], [1.32, 0.07, 0.34], mats["paper_label"], collection=characters, bevel=0.006)
        add_box(f"V22_characters_secondary_shadow_joint_{i+1:02d}", [x + 0.24, 1.28, z + 0.26], [0.18, 0.34, 0.04], mats["black_steel"], yaw=0.08 * (col - 4), collection=characters, bevel=0.004)

    # Heritage: make archive cabinets and oral-history table read as real exhibition furniture.
    for i, x in enumerate([-6, -0.2, 5.6, 11.4, 17.2, 23.0]):
        for j, y in enumerate([1.3, 1.85, 2.4, 2.95]):
            add_box(f"V22_heritage_archive_paper_spine_{i+1:02d}_{j+1}", [x - 1.18 + j * 0.72, y, -27.7], [0.36, 0.36, 0.045], mats["paper_label"], collection=heritage, bevel=0.004)
    for i, x in enumerate([5.2, 9.8, 14.4, 18.8]):
        add_box(f"V22_heritage_listening_post_black_base_{i+1:02d}", [x, 0.92, -45.6], [0.55, 0.55, 0.55], mats["black_steel"], collection=heritage, bevel=0.03)
        add_box(f"V22_heritage_listening_post_warm_face_{i+1:02d}", [x, 1.32, -45.92], [0.42, 0.28, 0.045], mats["warm_light"], collection=heritage, bevel=0.004)
    add_box("V22_heritage_performance_screen_vellum_inner_glow", [12, 3.02, -59.88], [13.8, 2.65, 0.05], mats["vellum_panel"], collection=heritage, bevel=0.012)

    # AI: cool media remains restrained, balanced by warm wood and ethics display cards.
    for i in range(9):
        x = 49 + (i % 3) * 10
        z = -32 - (i // 3) * 8
        add_box(f"V22_ai_station_warm_side_caption_{i+1:02d}", [x - 1.2, 1.28, z - 1.18], [1.3, 0.05, 0.05], mats["warm_light"], collection=ai)
        add_box(f"V22_ai_station_vellum_prompt_card_{i+1:02d}", [x + 1.2, 1.58, z - 1.08], [1.52, 0.5, 0.045], mats["vellum_panel"], collection=ai, bevel=0.008)
    for i, x in enumerate([56.5, 62, 67.5]):
        add_box(f"V22_ai_main_screen_warm_annotation_card_{i+1:02d}", [x, 2.0, -57.66], [2.4, 0.82, 0.045], mats["vellum_panel"], collection=ai, bevel=0.008)


def build_V22_artifact_detail_layer(mats, collections):
    origin = collections["Origin"]
    craft = collections["Craft"]
    characters = collections["Characters"]
    heritage = collections["Heritage"]
    ai = collections["AiLab"]
    detail = collections["ArtifactDetail"]

    # Origin archive: scrolls, fragments, and mount rails make the cases read as curated artifacts.
    for i, z in enumerate([44, 38, 32, 26, 20]):
        add_scroll_artifact("V22_origin_wall_case", [-67.42, 2.82, z - 0.72], mats, origin, yaw=math.pi / 2, index=i + 1)
        add_specimen_mount("V22_origin_wall_case", [-67.38, 1.78, z + 0.62], mats, origin, yaw=math.pi / 2, index=i + 1)
        add_box(f"V22_origin_wall_case_pin_shadow_{i+1:02d}", [-67.34, 3.42, z + 1.42], [0.035, 0.08, 0.08], mats["brass"], collection=origin, bevel=0.003)

    table_artifacts = [
        (-58.2, 36.85, -0.08),
        (-49.1, 33.65, 0.04),
        (-40.2, 30.45, 0.12),
    ]
    for i, (x, z, yaw) in enumerate(table_artifacts, start=1):
        add_scroll_artifact("V22_origin_table_vitrine", [x - 0.5, 1.95, z + 0.15], mats, origin, yaw=yaw, index=i)
        add_specimen_mount("V22_origin_table_vitrine", [x + 0.62, 1.98, z - 0.26], mats, origin, yaw=yaw + 0.18, index=i)
        add_shadow_puppet_artifact("V22_origin_table_shadow_puppet", [x + 0.18, 1.96, z + 0.34], mats, origin, yaw=yaw, index=i, scale=0.52)

    for i, (x, z) in enumerate([(-55.5, 14.0), (-47.0, 17.2), (-39.5, 22.8), (-34.4, 31.7)], start=1):
        add_box(f"V22_origin_folded_timeline_hairline_date_tick_{i:02d}", [x, 3.82, z - 0.12], [1.35, 0.035, 0.035], mats["brass"], yaw=(-0.52, 0.38, -0.48, 0.18)[i - 1], collection=origin, bevel=0.002)

    # Craft process: actual tools, pigment palettes, hide sheets, and half-finished puppet parts.
    craft_positions = [
        (34, 51, "select"),
        (42.2, 51, "prep"),
        (50.4, 51, "draft"),
        (58.6, 51, "transfer"),
        (66.8, 51, "carve"),
        (34, 39, "paint"),
        (42.2, 39, "finish"),
        (50.4, 39, "assemble"),
    ]
    for i, (x, z, step) in enumerate(craft_positions, start=1):
        base_yaw = 0.08 * ((i % 4) - 1.5)
        add_box(f"V22_craft_{step}_hide_sheet_on_case_{i:02d}", [x - 0.72, 1.91, z + 0.22], [1.06, 0.035, 0.58], mats["vellum_panel"], yaw=base_yaw, collection=craft, bevel=0.006)
        add_tool_artifact(f"V22_craft_{step}", [x + 0.3, 2.03, z - 0.28], mats, craft, yaw=base_yaw + 0.12, index=i)
        if step in ("paint", "finish", "assemble"):
            add_paint_palette(f"V22_craft_{step}", [x - 0.18, 2.02, z + 0.4], mats, craft, yaw=base_yaw, index=i)
        else:
            add_shadow_puppet_artifact(f"V22_craft_{step}_half_finished", [x - 0.04, 1.98, z + 0.36], mats, craft, yaw=base_yaw, index=i, scale=0.42)

    for i, z in enumerate([55, 51, 47, 43, 39, 35, 31], start=1):
        add_tool_artifact("V22_craft_vertical_tool_wall", [77.68, 2.85, z], mats, craft, yaw=math.pi / 2, index=i)
        add_box(f"V22_craft_tool_wall_tiny_label_{i:02d}", [77.62, 1.28, z - 0.8], [0.04, 0.18, 0.62], mats["paper_label"], collection=craft, bevel=0.003)

    # Character gallery: each foreground vitrine gets a readable puppet specimen with rods and mount labels.
    for i in range(27):
        col = i % 9
        row = i // 9
        x = -72 + col * 5.2
        z = -22 - row * 7
        scale = 0.44 if row else 0.52
        add_shadow_puppet_artifact("V22_characters_vitrine_specimen", [x, 1.44, z + 0.26], mats, characters, yaw=0.05 * (col - 4), index=i + 1, scale=scale)
        if i % 3 == 0:
            add_box(f"V22_characters_vitrine_brass_accession_pin_{i+1:02d}", [x - 0.5, 2.74, z + 0.25], [0.08, 0.12, 0.035], mats["brass"], collection=characters, bevel=0.003)

    for i, x in enumerate([-57.8, -53.8, -49.8, -45.8], start=1):
        add_scroll_artifact("V22_characters_catalog_table", [x, 1.5, -41.2], mats, characters, yaw=0.03 * (i - 2), index=i)
        add_box(f"V22_characters_catalog_table_black_caption_{i:02d}", [x, 1.47, -43.05], [1.4, 0.035, 0.22], mats["black_steel"], collection=characters, bevel=0.004)

    # Heritage and AI get lighter-touch detail so they support, not overpower, the main artifact zones.
    for i, x in enumerate([5.2, 9.8, 14.4, 18.8], start=1):
        add_scroll_artifact("V22_heritage_memory_table_oral_doc", [x, 1.54, -43.05], mats, heritage, yaw=0.08 * (i - 2), index=i)
    for i, x in enumerate([-3, 3, 9, 15, 21, 27], start=1):
        add_box(f"V22_heritage_archive_box_pull_handle_{i:02d}", [x, 1.02, -27.63], [0.54, 0.05, 0.035], mats["brass"], collection=heritage, bevel=0.003)

    for i in range(6):
        x = 52 + (i % 3) * 10
        z = -33 - (i // 3) * 8
        add_shadow_puppet_artifact("V22_ai_generated_variant_physical_sample", [x, 1.92, z - 1.18], mats, ai, yaw=0.05 * (i - 2), index=i + 1, scale=0.38)
        add_box(f"V22_ai_sample_low_warm_label_{i+1:02d}", [x, 1.28, z - 1.48], [1.12, 0.035, 0.05], mats["warm_light"], collection=ai, bevel=0.002)

    # Keep freestanding label stands out of primary sightlines; close-range detail lives inside cases.


def build_V22_curatorial_polish_layer(mats, collections):
    arch = collections["Architecture"]
    spine = collections["Spine"]
    forum = collections["Forum"]
    origin = collections["Origin"]
    craft = collections["Craft"]
    regions = collections["Regions"]
    characters = collections["Characters"]
    heritage = collections["Heritage"]
    ai = collections["AiLab"]
    polish = collections["CuratorialPolish"]
    ceiling = collections["Ceiling"]

    # Arrival sequence: small-scale furniture, layered threshold, and a readable visitor datum.
    add_box("V22_entry_low_reception_walnut_counter", [-5.8, 0.82, 55.4], [4.9, 1.05, 1.28], mats["wood"], yaw=0.08, collection=polish, bevel=0.045)
    add_box("V22_entry_reception_frosted_glass_top", [-5.8, 1.42, 55.4], [4.5, 0.12, 1.04], mats["glass"], yaw=0.08, collection=polish, bevel=0.024)
    add_box("V22_entry_reception_warm_slot_light", [-5.8, 1.08, 54.74], [3.7, 0.05, 0.045], mats["warm_light"], yaw=0.08, collection=polish, bevel=0.003)
    add_box("V22_entry_service_black_steel_kick", [-5.8, 0.26, 55.4], [4.55, 0.16, 1.08], mats["black_steel"], yaw=0.08, collection=polish, bevel=0.018)
    add_box("V22_entry_right_quiet_intro_bench", [6.2, 0.48, 55.6], [5.8, 0.46, 1.05], mats["wood"], yaw=-0.05, collection=polish, bevel=0.04)
    add_box("V22_entry_intro_bench_black_shadow_base", [6.2, 0.23, 55.6], [5.45, 0.18, 0.9], mats["black_steel"], yaw=-0.05, collection=polish, bevel=0.018)
    for i, x in enumerate([-9.8, -6.6, -3.3, 3.3, 6.6, 9.8]):
        add_box(f"V22_entry_threshold_overhead_shadow_slit_{i+1:02d}", [x, 5.78, 60.15], [0.1, 0.16, 5.8], mats["black_steel"], collection=ceiling, bevel=0.006)
        add_box(f"V22_entry_threshold_floor_shadow_inlay_{i+1:02d}", [x, 0.094, 57.6], [0.055, 0.026, 6.6], mats["black_steel"], collection=polish, bevel=0.002)
    for i, z in enumerate([61.8, 59.6, 57.4, 55.2]):
        add_box(f"V22_entry_side_vellum_depth_panel_west_{i+1:02d}", [-11.05, 2.75, z], [0.06, 3.4, 1.15], mats["vellum_panel"], collection=arch, bevel=0.01)
        add_box(f"V22_entry_side_vellum_depth_panel_east_{i+1:02d}", [11.05, 2.75, z], [0.06, 3.4, 1.15], mats["vellum_panel"], collection=arch, bevel=0.01)

    # Public spine: rest points, floor coding, and a continuous curatorial rail system.
    for i, z in enumerate([48, 36, 24, 12]):
        side = -1 if i % 2 == 0 else 1
        x = side * 5.75
        add_box(f"V22_spine_quiet_walnut_rest_bench_{i+1:02d}", [x, 0.46, z], [3.45, 0.42, 0.82], mats["wood"], yaw=side * 0.02, collection=spine, bevel=0.034)
        add_box(f"V22_spine_rest_bench_black_recessed_base_{i+1:02d}", [x, 0.22, z], [3.18, 0.18, 0.64], mats["black_steel"], yaw=side * 0.02, collection=spine, bevel=0.018)
        add_box(f"V22_spine_rest_bench_warm_underlight_{i+1:02d}", [x, 0.31, z - 0.42], [2.7, 0.035, 0.04], mats["warm_light"], yaw=side * 0.02, collection=spine, bevel=0.002)
        add_box(f"V22_spine_floor_zone_index_plate_{i+1:02d}", [-x * 0.42, 0.105, z + 2.1], [1.05, 0.028, 0.38], mats["brass"], collection=spine, bevel=0.003)
    for i, z in enumerate([50, 42, 34, 26, 18, 10]):
        add_box(f"V22_spine_west_curatorial_rail_upper_{i+1:02d}", [-9.22, 3.92, z], [0.08, 0.08, 2.6], mats["brass"], collection=spine, bevel=0.003)
        add_box(f"V22_spine_east_curatorial_rail_upper_{i+1:02d}", [9.22, 3.92, z], [0.08, 0.08, 2.6], mats["brass"], collection=spine, bevel=0.003)
        add_box(f"V22_spine_west_curatorial_rail_lower_{i+1:02d}", [-9.2, 1.02, z], [0.06, 0.06, 2.35], mats["warm_light"], collection=spine, bevel=0.002)
        add_box(f"V22_spine_east_curatorial_rail_lower_{i+1:02d}", [9.2, 1.02, z], [0.06, 0.06, 2.35], mats["warm_light"], collection=spine, bevel=0.002)

    portal_ticks = [
        ("origin", [-17.6, 1.28, 33.2], -math.pi / 2, "01"),
        ("craft", [21.8, 1.28, 43.7], math.pi / 2, "03"),
        ("regions", [23.8, 1.28, 9.9], math.pi / 2, "02"),
        ("characters", [-20.8, 1.28, -27.7], -math.pi / 2, "04"),
        ("heritage", [-2.8, 1.28, -27.2], math.pi, "05"),
        ("ai", [32.8, 1.28, -27.6], math.pi / 2, "06"),
    ]
    for zone, pos, yaw, number in portal_ticks:
        add_box(f"V22_spine_{zone}_portal_brass_zone_plate", pos, [1.1, 0.06, 0.42], mats["brass"], yaw=yaw, collection=polish, bevel=0.004)
        add_label(f"V22_spine_{zone}_portal_tiny_number", number, [pos[0], pos[1] + 0.22, pos[2]], 0.18, mats["black_steel"], yaw=yaw, collection=polish)

    # Forum: stage mechanics and audience edges make the central room read as a working shadow theatre.
    add_box("V22_forum_backstage_black_service_rail", [0, 2.18, -8.55], [13.8, 0.12, 0.12], mats["black_steel"], collection=forum, bevel=0.006)
    add_box("V22_forum_backstage_puppet_rod_upper", [0, 3.52, -8.48], [12.8, 0.06, 0.06], mats["brass"], collection=forum, bevel=0.003)
    add_box("V22_forum_backstage_puppet_rod_lower", [0, 2.05, -8.44], [11.8, 0.045, 0.045], mats["brass"], collection=forum, bevel=0.003)
    for i, x in enumerate([-5.4, -3.6, -1.8, 0, 1.8, 3.6, 5.4]):
        add_box(f"V22_forum_hanging_control_string_{i+1:02d}", [x, 2.84, -8.38], [0.025, 1.1, 0.025], mats["black_steel"], collection=forum, bevel=0.001)
    for i, angle in enumerate([-54, -36, -18, 18, 36, 54]):
        rad = math.radians(angle)
        x = math.sin(rad) * 10.4
        z = 5.5 + math.cos(rad) * 4.2
        add_box(f"V22_forum_aisle_step_brass_nosing_{i+1:02d}", [x, 0.64, z], [1.5, 0.045, 0.06], mats["brass"], yaw=-rad, collection=forum, bevel=0.002)
    for i, x in enumerate([-10.4, 10.4]):
        add_box(f"V22_forum_side_acoustic_vellum_panel_{i+1:02d}", [x, 2.96, -2.6], [0.08, 3.1, 3.8], mats["vellum_panel"], yaw=0.1 * (-1 if x < 0 else 1), collection=forum, bevel=0.012)

    # Origin: case construction details, hinges, vents, and object mounts.
    for i, z in enumerate([44, 38, 32, 26, 20]):
        for y in [1.2, 2.45, 3.68]:
            add_box(f"V22_origin_wall_case_brass_hinge_{i+1:02d}_{int(y*10):02d}", [-67.42, y, z - 2.2], [0.035, 0.22, 0.055], mats["brass"], collection=origin, bevel=0.002)
        add_box(f"V22_origin_wall_case_micro_climate_vent_{i+1:02d}", [-67.43, 0.96, z + 1.68], [0.035, 0.06, 0.85], mats["black_steel"], collection=origin, bevel=0.002)
        add_box(f"V22_origin_wall_case_specimen_shadow_backer_{i+1:02d}", [-67.5, 2.2, z], [0.035, 2.65, 2.25], mats["archive_paper"], collection=origin, bevel=0.006)
    for i, (x, z) in enumerate([(-58, 36.8), (-49, 33.6), (-40, 30.4)]):
        add_box(f"V22_origin_table_vitrine_internal_linen_pad_{i+1:02d}", [x, 1.86, z], [3.55, 0.04, 1.36], mats["archive_paper"], yaw=0.08 * (i - 1), collection=origin, bevel=0.006)
        add_box(f"V22_origin_table_vitrine_tiny_case_lock_{i+1:02d}", [x - 2.38, 1.43, z - 0.98], [0.18, 0.1, 0.08], mats["brass"], yaw=0.08 * (i - 1), collection=origin, bevel=0.005)

    # Craft: layered workbench hardware, stools, pigment wells, and pegboard order.
    for i, (x, z) in enumerate([(34, 51), (42.2, 51), (50.4, 51), (58.6, 51), (66.8, 51), (34, 39), (42.2, 39), (50.4, 39)]):
        add_box(f"V22_craft_vitrine_black_shadow_gap_{i+1:02d}", [x, 1.82, z + 1.28], [4.28, 0.05, 0.045], mats["black_steel"], collection=craft, bevel=0.002)
        add_box(f"V22_craft_vitrine_linen_work_pad_{i+1:02d}", [x - 0.18, 1.9, z - 0.1], [2.4, 0.035, 1.1], mats["archive_paper"], yaw=0.02 * (i - 3), collection=craft, bevel=0.005)
        if i in (1, 4, 6):
            add_cylinder(f"V22_craft_round_work_stool_{i+1:02d}", [x - 2.2, 0.52, z - 2.4], 0.42, 0.42, mats["wood"], vertices=32, collection=craft, bevel=0.018)
            add_cylinder(f"V22_craft_stool_black_steel_foot_{i+1:02d}", [x - 2.2, 0.24, z - 2.4], 0.28, 0.16, mats["black_steel"], vertices=24, collection=craft, bevel=0.01)
    for i, z in enumerate([55, 53, 51, 49, 47, 45, 43, 41, 39, 37, 35, 33, 31]):
        add_box(f"V22_craft_tool_wall_tiny_peg_{i+1:02d}", [77.63, 2.05, z], [0.035, 0.06, 0.08], mats["brass"], collection=craft, bevel=0.002)
        add_box(f"V22_craft_tool_wall_second_tiny_peg_{i+1:02d}", [77.63, 2.72, z + 0.46], [0.035, 0.06, 0.08], mats["brass"], collection=craft, bevel=0.002)

    # Regions: physical map pins and layered low displays temper the screen with museological objects.
    for i, (x, z, h) in enumerate([(53, -3.8, 0.48), (59, -6.2, 0.64), (66, -4.6, 0.42), (70, -7.2, 0.58), (62, -1.9, 0.5)]):
        add_cylinder(f"V22_regions_map_pin_brass_post_{i+1:02d}", [x, 3.02, z], 0.045, h, mats["brass"], vertices=16, collection=regions, bevel=0.002)
        add_box(f"V22_regions_map_pin_warm_label_{i+1:02d}", [x + 0.42, 3.14 + h * 0.5, z], [0.72, 0.18, 0.035], mats["warm_light"], collection=regions, bevel=0.002)
    for i, x in enumerate([50, 56, 62, 68, 74]):
        add_box(f"V22_regions_low_map_model_shadow_layer_{i+1:02d}", [x, 0.94 + i * 0.025, 3.8 - (i % 2) * 1.2], [3.7 - i * 0.22, 0.06, 1.0], mats["archive_paper"], yaw=0.08 * (i - 2), collection=regions, bevel=0.006)

    # Characters: vitrine locks, hanging rods, accession labels, and table drawer detail.
    for i in range(27):
        col = i % 9
        row = i // 9
        x = -72 + col * 5.2
        z = -22 - row * 7
        add_box(f"V22_characters_vitrine_top_hanging_rod_{i+1:02d}", [x, 2.42, z + 0.28], [1.16, 0.035, 0.035], mats["brass"], yaw=0.05 * (col - 4), collection=characters, bevel=0.002)
        add_box(f"V22_characters_vitrine_side_lock_{i+1:02d}", [x + 0.92, 1.52, z + 0.24], [0.08, 0.16, 0.04], mats["brass"], collection=characters, bevel=0.003)
        if i % 4 == 1:
            add_box(f"V22_characters_vitrine_small_color_chip_{i+1:02d}", [x - 0.42, 0.9, z + 0.32], [0.22, 0.035, 0.16], mats["craft_clay"], collection=characters, bevel=0.002)
    for i, x in enumerate([-58.6, -54.2, -49.8, -45.4]):
        add_box(f"V22_characters_catalog_table_drawer_pull_{i+1:02d}", [x, 0.98, -39.16], [0.9, 0.055, 0.06], mats["brass"], collection=characters, bevel=0.002)
        add_box(f"V22_characters_catalog_table_linen_pad_{i+1:02d}", [x, 1.46, -41.55], [2.42, 0.035, 1.55], mats["archive_paper"], yaw=0.03 * (i - 1.5), collection=characters, bevel=0.005)

    # Heritage: archive furniture gets a real cabinet grammar and listening-post hardware.
    for i, x in enumerate([-6, -0.2, 5.6, 11.4, 17.2, 23.0]):
        add_box(f"V22_heritage_archive_cabinet_vertical_pull_{i+1:02d}", [x + 1.72, 2.1, -27.62], [0.07, 1.25, 0.04], mats["brass"], collection=heritage, bevel=0.002)
        add_box(f"V22_heritage_archive_cabinet_shadow_reveal_{i+1:02d}", [x, 3.94, -27.64], [3.2, 0.045, 0.04], mats["black_steel"], collection=heritage, bevel=0.001)
    for i, x in enumerate([5.2, 9.8, 14.4, 18.8]):
        add_box(f"V22_heritage_listening_post_small_handset_{i+1:02d}", [x + 0.36, 1.45, -45.88], [0.16, 0.58, 0.06], mats["black_steel"], yaw=0.12, collection=heritage, bevel=0.008)
        add_box(f"V22_heritage_listening_post_cable_line_{i+1:02d}", [x + 0.12, 1.12, -45.9], [0.035, 0.58, 0.035], mats["black_steel"], collection=heritage, bevel=0.001)

    # AI lab: clean tech hardware with restrained cyan and warm curatorial counterpoints.
    for i in range(9):
        x = 49 + (i % 3) * 10
        z = -32 - (i // 3) * 8
        add_box(f"V22_ai_station_screen_black_mount_arm_{i+1:02d}", [x, 1.86, z - 1.2], [0.12, 0.78, 0.08], mats["black_steel"], collection=ai, bevel=0.004)
        add_box(f"V22_ai_station_discreet_cyan_status_dot_{i+1:02d}", [x + 2.08, 1.46, z - 1.18], [0.18, 0.055, 0.055], mats["cyan_light"], collection=ai, bevel=0.004)
        add_box(f"V22_ai_station_brass_visitor_edge_{i+1:02d}", [x, 1.31, z + 1.18], [4.4, 0.045, 0.045], mats["brass"], collection=ai, bevel=0.002)
    for i, x in enumerate([56.5, 62, 67.5]):
        add_box(f"V22_ai_main_screen_black_annotation_pin_{i+1:02d}", [x - 1.15, 2.56, -57.62], [0.11, 0.16, 0.035], mats["black_steel"], collection=ai, bevel=0.002)
        add_box(f"V22_ai_main_screen_warm_annotation_rule_{i+1:02d}", [x, 1.54, -57.61], [1.86, 0.045, 0.035], mats["warm_light"], collection=ai, bevel=0.001)


def build_V22_material_construction_layer(mats, collections):
    arch = collections["Architecture"]
    spine = collections["Spine"]
    forum = collections["Forum"]
    origin = collections["Origin"]
    craft = collections["Craft"]
    regions = collections["Regions"]
    characters = collections["Characters"]
    heritage = collections["Heritage"]
    ai = collections["AiLab"]
    ceiling = collections["Ceiling"]
    material = collections["MaterialConstruction"]

    # Floor finish: large stone slabs with brass/black joints instead of one endless flat plane.
    for i, x in enumerate(range(-60, 61, 12)):
        add_box(f"V22_floor_long_stone_slab_hairline_joint_{i+1:02d}", [x, 0.112, 0], [0.035, 0.018, 126], mats["black_steel"], collection=material, bevel=0.001)
    for i, z in enumerate(range(-60, 67, 12)):
        add_box(f"V22_floor_cross_stone_slab_hairline_joint_{i+1:02d}", [0, 0.113, z], [132, 0.018, 0.035], mats["black_steel"], collection=material, bevel=0.001)
    for i, z in enumerate([55.8, 43.8, 31.8, 19.8, 7.8]):
        add_box(f"V22_spine_stone_runner_brass_expansion_joint_{i+1:02d}", [0, 0.126, z], [12.7, 0.024, 0.052], mats["brass"], collection=spine, bevel=0.002)
    for i, x in enumerate([-6.58, 6.58]):
        add_box(f"V22_spine_runner_side_micro_shadow_joint_{i+1:02d}", [x, 0.128, 31], [0.04, 0.02, 57.5], mats["black_steel"], collection=spine, bevel=0.001)

    # Wall construction: skirting, vertical panel seams, and shadow gaps make the ivory walls less box-like.
    wall_specs = [
        ("entry_west", -13.18, 50, 18, arch),
        ("entry_east", 13.18, 50, 18, arch),
        ("spine_west", -10.22, 31.5, 46, spine),
        ("spine_east", 10.22, 31.5, 46, spine),
    ]
    for label, x, center_z, depth, col in wall_specs:
        add_box(f"V22_{label}_black_recessed_skirting_line", [x, 0.42, center_z], [0.055, 0.12, depth], mats["black_steel"], collection=col, bevel=0.002)
        add_box(f"V22_{label}_warm_shadow_gap_above_skirting", [x * 0.998, 0.76, center_z], [0.04, 0.035, depth * 0.94], mats["warm_light"], collection=col, bevel=0.001)
        for j, z in enumerate([center_z - depth * 0.34, center_z, center_z + depth * 0.34]):
            add_box(f"V22_{label}_vertical_plaster_panel_reveal_{j+1:02d}", [x * 0.996, 2.55, z], [0.035, 4.28, 0.04], mats["black_steel"], collection=col, bevel=0.001)
            add_box(f"V22_{label}_brass_pinstripe_panel_reveal_{j+1:02d}", [x * 0.992, 3.92, z + 0.08], [0.026, 0.06, 0.72], mats["brass"], collection=col, bevel=0.001)

    # Ceiling build-up: access seams, suspension rods, and light-tray edges.
    for i, z in enumerate(range(10, 56, 5)):
        add_box(f"V22_spine_ceiling_access_shadow_gap_{i+1:02d}", [0, 5.86, z + 1.92], [12.6, 0.035, 0.032], mats["black_steel"], collection=ceiling, bevel=0.001)
        for x in [-6.2, 6.2]:
            add_box(f"V22_spine_ceiling_suspension_pin_{i+1:02d}_{'w' if x < 0 else 'e'}", [x, 5.08, z], [0.035, 0.92, 0.035], mats["black_steel"], collection=ceiling, bevel=0.001)
    for i, z in enumerate([52, 46, 40, 34, 28, 22, 16, 10]):
        add_box(f"V22_lantern_diffuser_lower_shadow_lip_{i+1:02d}", [0 if i % 2 == 0 else -3.6, 3.95, z], [1.14, 0.055, 1.14], mats["black_steel"], collection=ceiling, bevel=0.004)
        if i % 2 == 1:
            add_box(f"V22_lantern_diffuser_lower_shadow_lip_pair_{i+1:02d}", [3.6, 3.95, z], [1.14, 0.055, 1.14], mats["black_steel"], collection=ceiling, bevel=0.004)

    # Wood construction: grain-line proxies and end caps on visible benches, portals, and baffles.
    bench_specs = [
        ("entry_intro", [6.2, 0.72, 55.06], 5.4, arch, -0.05),
        ("spine_bench_west_01", [-5.75, 0.66, 48.0], 3.1, spine, -0.02),
        ("spine_bench_east_02", [5.75, 0.66, 36.0], 3.1, spine, 0.02),
        ("spine_bench_west_03", [-5.75, 0.66, 24.0], 3.1, spine, -0.02),
        ("spine_bench_east_04", [5.75, 0.66, 12.0], 3.1, spine, 0.02),
    ]
    for label, pos, width, col, yaw in bench_specs:
        for j, off in enumerate([-0.24, 0.0, 0.24]):
            add_box(f"V22_{label}_walnut_grain_line_{j+1:02d}", [pos[0], pos[1] + 0.012, pos[2] + off], [width, 0.018, 0.026], mats["wood_light"], yaw=yaw, collection=col, bevel=0.001)
        add_box(f"V22_{label}_black_end_cap_left", [pos[0] - width * 0.5, pos[1] - 0.06, pos[2]], [0.05, 0.12, 0.82], mats["black_steel"], yaw=yaw, collection=col, bevel=0.002)
        add_box(f"V22_{label}_black_end_cap_right", [pos[0] + width * 0.5, pos[1] - 0.06, pos[2]], [0.05, 0.12, 0.82], mats["black_steel"], yaw=yaw, collection=col, bevel=0.002)

    # Glass cases: thickness lines, gaskets, and museum-grade edge reads.
    for i, (x, z, yaw) in enumerate([(-58, 36.8, -0.08), (-49, 33.6, 0.0), (-40, 30.4, 0.08)]):
        add_box(f"V22_origin_vitrine_front_glass_thickness_edge_{i+1:02d}", [x, 1.78, z - 1.04], [4.62, 0.035, 0.05], mats["cyan"], yaw=yaw, collection=origin, bevel=0.002)
        add_box(f"V22_origin_vitrine_rear_glass_thickness_edge_{i+1:02d}", [x, 1.78, z + 1.04], [4.62, 0.035, 0.05], mats["cyan"], yaw=yaw, collection=origin, bevel=0.002)
        add_box(f"V22_origin_vitrine_left_black_gasket_{i+1:02d}", [x - 2.36, 1.45, z], [0.05, 0.72, 1.82], mats["black_steel"], yaw=yaw, collection=origin, bevel=0.002)
        add_box(f"V22_origin_vitrine_right_black_gasket_{i+1:02d}", [x + 2.36, 1.45, z], [0.05, 0.72, 1.82], mats["black_steel"], yaw=yaw, collection=origin, bevel=0.002)
    for i, (x, z) in enumerate([(34, 51), (42.2, 51), (50.4, 51), (58.6, 51), (66.8, 51), (34, 39), (42.2, 39), (50.4, 39)]):
        add_box(f"V22_craft_vitrine_front_glass_edge_{i+1:02d}", [x, 1.78, z - 1.22], [4.35, 0.034, 0.045], mats["cyan"], collection=craft, bevel=0.002)
        add_box(f"V22_craft_vitrine_black_gasket_left_{i+1:02d}", [x - 2.28, 1.45, z], [0.044, 0.7, 1.82], mats["black_steel"], collection=craft, bevel=0.001)
        add_box(f"V22_craft_vitrine_black_gasket_right_{i+1:02d}", [x + 2.28, 1.45, z], [0.044, 0.7, 1.82], mats["black_steel"], collection=craft, bevel=0.001)
    for i in range(27):
        col = i % 9
        row = i // 9
        x = -72 + col * 5.2
        z = -22 - row * 7
        add_box(f"V22_characters_vitrine_front_glass_vertical_edge_l_{i+1:02d}", [x - 0.86, 1.58, z + 0.205], [0.035, 2.36, 0.035], mats["cyan"], collection=characters, bevel=0.001)
        add_box(f"V22_characters_vitrine_front_glass_vertical_edge_r_{i+1:02d}", [x + 0.86, 1.58, z + 0.205], [0.035, 2.36, 0.035], mats["cyan"], collection=characters, bevel=0.001)

    # Shadow screens: subtle textile ribs and hanging hardware.
    for i, x in enumerate([-6.8, -4.6, -2.4, -0.2, 2.0, 4.2, 6.4]):
        add_box(f"V22_forum_screen_subtle_vertical_weave_rib_{i+1:02d}", [x, 3.0, -7.78], [0.035, 3.78, 0.035], mats["vellum_panel"], collection=forum, bevel=0.001)
    for i, y in enumerate([1.55, 2.35, 3.15, 3.95]):
        add_box(f"V22_forum_screen_subtle_horizontal_weave_rib_{i+1:02d}", [0, y, -7.77], [14.6, 0.024, 0.032], mats["vellum_panel"], collection=forum, bevel=0.001)
    for i, x in enumerate([-7.2, 7.2]):
        add_box(f"V22_forum_screen_side_tension_cable_{i+1:02d}", [x, 3.0, -7.72], [0.035, 4.25, 0.035], mats["brass"], collection=forum, bevel=0.001)
    for i, x in enumerate([54, 58, 62, 66, 70]):
        add_box(f"V22_regions_map_screen_subtle_vertical_lamination_{i+1:02d}", [x, 2.85, -10.16], [0.032, 3.5, 0.028], mats["vellum_panel"], collection=regions, bevel=0.001)
    for i, x in enumerate([56.5, 62, 67.5]):
        add_box(f"V22_ai_main_screen_frosted_lamination_line_{i+1:02d}", [x, 3.0, -57.58], [0.035, 3.08, 0.03], mats["vellum_panel"], collection=ai, bevel=0.001)

    # Zone-specific wall and case seams so every room has a constructed finish.
    zone_wall_specs = [
        ("origin_north", origin, [-47, 4.86, 50.12], [38, 0.05, 0.04]),
        ("craft_north", craft, [50, 4.9, 60.02], [48, 0.05, 0.04]),
        ("regions_back", regions, [62, 5.05, -10.05], [32, 0.05, 0.04]),
        ("characters_north", characters, [-52, 4.88, -20.24], [52, 0.05, 0.04]),
        ("heritage_archive", heritage, [12, 4.88, -27.16], [40, 0.05, 0.04]),
        ("ai_context", ai, [62, 4.82, -27.46], [36, 0.05, 0.04]),
    ]
    for label, col, pos, size in zone_wall_specs:
        add_box(f"V22_{label}_upper_shadow_reveal_line", pos, size, mats["black_steel"], collection=col, bevel=0.001)
        add_box(f"V22_{label}_lower_warm_wash_joint", [pos[0], 0.86, pos[2] + 0.04], [size[0] * 0.82, 0.045, 0.035], mats["warm_light"], collection=col, bevel=0.001)
    for i, x in enumerate([-6, -0.2, 5.6, 11.4, 17.2, 23.0]):
        add_box(f"V22_heritage_archive_glass_door_thickness_top_{i+1:02d}", [x, 3.86, -27.78], [3.62, 0.035, 0.035], mats["cyan"], collection=heritage, bevel=0.001)
        add_box(f"V22_heritage_archive_glass_door_shadow_gasket_{i+1:02d}", [x - 1.96, 2.2, -27.77], [0.035, 3.18, 0.035], mats["black_steel"], collection=heritage, bevel=0.001)
    for i in range(9):
        x = 49 + (i % 3) * 10
        z = -32 - (i // 3) * 8
        add_box(f"V22_ai_station_desk_black_reveal_line_{i+1:02d}", [x, 1.31, z + 0.92], [5.18, 0.035, 0.038], mats["black_steel"], collection=ai, bevel=0.001)
        add_box(f"V22_ai_station_screen_frosted_thickness_top_{i+1:02d}", [x, 3.62, z - 1.28], [4.32, 0.034, 0.035], mats["cyan"], collection=ai, bevel=0.001)


def carrier_offset(pos, yaw, local_x=0.0, local_y=0.0, local_z=0.0):
    return [
        pos[0] + math.cos(yaw) * local_x + math.sin(yaw) * local_z,
        pos[1] + local_y,
        pos[2] - math.sin(yaw) * local_x + math.cos(yaw) * local_z,
    ]


def add_dynamic_carrier_frame(prefix, pos, yaw, width, height, mats, collection, index=1, accent_key="brass", plate_key="vellum_panel"):
    # Keep the runtime panel plane visually open: V22 carriers are rails, tabs, and ledges, not baked content boards.
    for tab_i, (lx, ly) in enumerate(
        [
            (-width * 0.5 - 0.12, height * 0.5 + 0.08),
            (width * 0.5 + 0.12, height * 0.5 + 0.08),
            (-width * 0.5 - 0.12, -height * 0.5 - 0.08),
            (width * 0.5 + 0.12, -height * 0.5 - 0.08),
        ],
        start=1,
    ):
        add_box(f"{prefix}_open_corner_mount_tab_{index:03d}_{tab_i}", carrier_offset(pos, yaw, lx, ly, -0.12), [0.34, 0.26, 0.055], mats[plate_key], yaw=yaw, collection=collection, bevel=0.004)
    add_box(f"{prefix}_left_black_steel_side_rail_{index:03d}", carrier_offset(pos, yaw, -width * 0.5 - 0.24, 0, -0.08), [0.07, height + 0.62, 0.08], mats["black_steel"], yaw=yaw, collection=collection, bevel=0.003)
    add_box(f"{prefix}_right_black_steel_side_rail_{index:03d}", carrier_offset(pos, yaw, width * 0.5 + 0.24, 0, -0.08), [0.07, height + 0.62, 0.08], mats["black_steel"], yaw=yaw, collection=collection, bevel=0.003)
    add_box(f"{prefix}_top_brass_registration_rail_{index:03d}", carrier_offset(pos, yaw, 0, height * 0.5 + 0.23, -0.07), [width + 0.78, 0.055, 0.07], mats[accent_key], yaw=yaw, collection=collection, bevel=0.002)
    add_box(f"{prefix}_bottom_warm_content_sill_{index:03d}", carrier_offset(pos, yaw, 0, -height * 0.5 - 0.24, -0.06), [width + 0.52, 0.06, 0.07], mats["warm_light"], yaw=yaw, collection=collection, bevel=0.002)
    add_box(f"{prefix}_paper_caption_tray_{index:03d}", carrier_offset(pos, yaw, 0, -height * 0.5 - 0.55, 0.05), [width * 0.68, 0.16, 0.24], mats["paper_label"], yaw=yaw, collection=collection, bevel=0.006)
    add_box(f"{prefix}_black_shadow_gap_under_tray_{index:03d}", carrier_offset(pos, yaw, 0, -height * 0.5 - 0.67, 0.05), [width * 0.58, 0.035, 0.18], mats["black_steel"], yaw=yaw, collection=collection, bevel=0.001)
    add_box(f"{prefix}_slot_number_brass_plate_{index:03d}", carrier_offset(pos, yaw, -width * 0.5 - 0.48, -height * 0.5 - 0.1, 0.06), [0.34, 0.28, 0.055], mats[accent_key], yaw=yaw, collection=collection, bevel=0.004)
    add_label(
        f"{prefix}_slot_number_label_{index:03d}",
        f"{index:02d}",
        carrier_offset(pos, yaw, -width * 0.5 - 0.49, -height * 0.5 - 0.1, 0.095),
        0.13,
        mats["black_steel"],
        yaw=yaw,
        collection=collection,
    )


def add_low_media_tray(prefix, pos, yaw, width, mats, collection, index=1, accent_key="brass"):
    add_box(f"{prefix}_low_black_steel_media_tray_{index:03d}", carrier_offset(pos, yaw, 0, -1.22, 0.56), [width, 0.18, 0.46], mats["black_steel"], yaw=yaw, collection=collection, bevel=0.012)
    add_box(f"{prefix}_low_walnut_card_insert_{index:03d}", carrier_offset(pos, yaw, 0, -1.08, 0.56), [width - 0.42, 0.08, 0.34], mats["wood"], yaw=yaw, collection=collection, bevel=0.006)
    add_box(f"{prefix}_low_warm_status_line_{index:03d}", carrier_offset(pos, yaw, 0, -0.94, 0.34), [width - 0.8, 0.035, 0.04], mats["warm_light" if accent_key == "brass" else "cyan_light"], yaw=yaw, collection=collection, bevel=0.001)


def add_content_floor_marker(prefix, pos, yaw, width, mats, collection, index=1, accent_key="brass"):
    add_box(f"{prefix}_floor_viewing_tick_{index:03d}", carrier_offset(pos, yaw, 0, -pos[1] + 0.115, 3.05), [width, 0.026, 0.06], mats[accent_key], yaw=yaw, collection=collection, bevel=0.002)
    add_box(f"{prefix}_floor_stand_clearance_line_{index:03d}", carrier_offset(pos, yaw, 0, -pos[1] + 0.12, 2.38), [width * 0.62, 0.018, 0.04], mats["black_steel"], yaw=yaw, collection=collection, bevel=0.001)


def build_V22_content_carrier_layer(mats, collections):
    carrier = collections["ContentCarrier"]

    def shared_run(prefix, pos, size, accent="brass", yaw=0.0, index=1):
        add_box(f"{prefix}_black_receiver_backbone_{index:02d}", pos, size, mats["black_steel"], yaw=yaw, collection=carrier)
        add_box(f"{prefix}_warm_registration_sill_{index:02d}", [pos[0], pos[1] - 0.24, pos[2] + 0.12], [size[0] * 0.82, 0.04, 0.045], mats["warm_light" if accent == "brass" else "cyan_light"], yaw=yaw, collection=carrier)
        add_box(f"{prefix}_paper_caption_bank_{index:02d}", [pos[0], pos[1] - 2.78, pos[2] + 0.32], [size[0] * 0.74, 0.12, 0.34], mats["paper_label"], yaw=yaw, collection=carrier)

    # V22 keeps dynamic content physical but open: shared rails and trays, not one visible board per anchor.
    for i, z in enumerate([44, 38, 32, 26, 20], start=1):
        shared_run("V22_carrier_origin_wall_case", [-67.34, 3.98, z], [0.06, 0.06, 4.6], yaw=math.pi / 2, index=i)
        add_box(f"V22_carrier_origin_wall_case_low_slot_tick_{i:02d}", [-65.55, 0.92, z], [2.2, 0.035, 0.05], mats["brass"], collection=carrier)
    for i, (pos, yaw, width) in enumerate([([-55.0, 3.95, 13.8], -0.52, 9.2), ([-47.4, 3.95, 16.6], 0.38, 9.2), ([-39.6, 3.95, 22.1], -0.48, 9.2), ([-33.6, 3.95, 31.2], 0.18, 10.8)], start=1):
        shared_run("V22_carrier_origin_folded_timeline", pos, [width, 0.05, 0.055], yaw=yaw, index=i)

    for i, z in enumerate([51, 39], start=1):
        shared_run("V22_carrier_craft_process_row", [50.3, 3.96, z - 2.7], [34.2, 0.055, 0.06], index=i)
        add_box(f"V22_carrier_craft_row_floor_clearance_{i:02d}", [50.3, 0.116, z - 4.8], [28.0, 0.02, 0.045], mats["brass"], collection=carrier)
    for i, z in enumerate([36, 29], start=1):
        shared_run("V22_carrier_craft_material_drawer_row", [44.0, 3.28, z], [24.0, 0.05, 0.055], yaw=math.pi * 0.92, index=i)

    shared_run("V22_carrier_regions_map", [62, 5.05, -8.45], [17.5, 0.06, 0.06], accent="cyan", index=1)
    add_box("V22_carrier_regions_map_low_card_bank", [62, 0.82, -4.15], [14.5, 0.18, 0.48], mats["wood"], collection=carrier)
    for i, z in enumerate([17, 9], start=1):
        shared_run("V22_carrier_regions_branch_school_row", [61.5, 3.92, z + 0.18], [31.5, 0.05, 0.055], index=i)

    for i, z in enumerate([-22, -29, -36, -43], start=1):
        shared_run("V22_carrier_characters_vitrine_row", [-51.2, 4.02, z + 0.18], [43.8, 0.05, 0.05], index=i)
        add_box(f"V22_carrier_characters_accession_shelf_{i:02d}", [-51.2, 0.72, z + 0.42], [43.4, 0.09, 0.28], mats["paper_label"], collection=carrier)

    shared_run("V22_carrier_heritage_archive_text_row", [8.5, 3.82, -32], [29.5, 0.05, 0.055], index=1)
    for i, z in enumerate([-43, -51], start=1):
        shared_run("V22_carrier_heritage_oral_history_row", [6.0, 3.92, z + 0.15], [39.5, 0.05, 0.055], index=i)
    shared_run("V22_carrier_heritage_performance_video", [12, 4.86, -59.72], [8.4, 0.055, 0.055], index=1)

    for i, z in enumerate([-32, -40, -48], start=1):
        shared_run("V22_carrier_ai_prompt_station_row", [62, 3.92, z - 1.26], [28.5, 0.045, 0.055], accent="cyan", index=i)
        add_box(f"V22_carrier_ai_floor_status_line_{i:02d}", [62, 0.116, z + 2.15], [22.0, 0.02, 0.045], mats["cyan_light"], collection=carrier)

    zone_labels = [
        ("origin", [-18.4, 1.22, 46.5], -math.pi / 2),
        ("regions", [42.3, 1.22, 12.5], -math.pi / 2),
        ("craft", [24.2, 1.22, 52.5], math.pi / 2),
        ("characters", [-22.4, 1.22, -23.5], -math.pi / 2),
        ("heritage", [2.0, 1.22, -27.4], math.pi),
        ("ai", [35.8, 1.22, -27.4], math.pi / 2),
    ]
    for i, (label, pos, yaw) in enumerate(zone_labels, start=1):
        add_box(f"V22_carrier_spine_{label}_dynamic_zone_index_plate", pos, [1.0, 0.18, 0.36], mats["brass"], yaw=yaw, collection=carrier, bevel=0.002)
        add_box(f"V22_carrier_spine_{label}_index_shadow_tick", [pos[0], pos[1] + 0.16, pos[2]], [0.58, 0.035, 0.05], mats["black_steel"], yaw=yaw, collection=carrier)


def build_V22_architectural_scale_layer(mats, collections):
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
    scale = collections["ArchitecturalScale"]

    # Add legible construction thickness and human-scale maintenance details.
    for i, z in enumerate([62.0, 58.8, 55.6], start=1):
        add_box(f"V22_entry_portal_layered_reveal_shadow_joint_{i:02d}", [0, 2.98, z], [20.8 - i * 2.2, 0.055, 0.05], mats["black_steel"], collection=scale, bevel=0.001)
        add_box(f"V22_entry_portal_brass_alignment_pin_{i:02d}_west", [-8.8 + i * 0.6, 3.85, z - 0.04], [0.18, 0.18, 0.035], mats["brass"], collection=scale, bevel=0.004)
        add_box(f"V22_entry_portal_brass_alignment_pin_{i:02d}_east", [8.8 - i * 0.6, 3.85, z - 0.04], [0.18, 0.18, 0.035], mats["brass"], collection=scale, bevel=0.004)

    for side, x in [("west", -10.18), ("east", 10.18)]:
        add_box(f"V22_spine_{side}_wall_return_thickness_dark_edge", [x, 2.72, 31.5], [0.18, 4.8, 46.4], mats["black_steel"], collection=scale, bevel=0.004)
        for i, z in enumerate([49, 41, 33, 25, 17, 9], start=1):
            add_box(f"V22_spine_{side}_wayfinding_lightbox_glass_depth_edge_{i:02d}", [x * 0.985, 2.25, z], [0.04, 1.05, 2.02], mats["cyan"], collection=scale, bevel=0.001)
            add_box(f"V22_spine_{side}_flush_mount_screw_pair_{i:02d}_a", [x * 0.977, 2.86, z - 0.82], [0.035, 0.055, 0.055], mats["brass"], collection=scale, bevel=0.002)
            add_box(f"V22_spine_{side}_flush_mount_screw_pair_{i:02d}_b", [x * 0.977, 1.64, z + 0.82], [0.035, 0.055, 0.055], mats["brass"], collection=scale, bevel=0.002)

    for i, z in enumerate([52, 46, 40, 34, 28, 22, 16, 10], start=1):
        add_box(f"V22_spine_ceiling_lantern_access_panel_shadow_gap_{i:02d}", [0, 5.82, z], [5.4 if i % 2 else 2.4, 0.025, 0.035], mats["black_steel"], collection=ceiling, bevel=0.001)
        add_box(f"V22_spine_lantern_service_cable_tick_{i:02d}", [0 if i % 2 else 3.6, 5.18, z - 0.74], [0.035, 0.46, 0.035], mats["black_steel"], collection=ceiling, bevel=0.001)

    for i, angle in enumerate([-58, -38, -18, 18, 38, 58], start=1):
        rad = math.radians(angle)
        x = math.sin(rad) * 11.4
        z = 5.8 + math.cos(rad) * 4.4
        add_box(f"V22_forum_bench_black_steel_floor_anchor_{i:02d}", [x, 0.19, z], [0.58, 0.06, 0.34], mats["black_steel"], yaw=-rad, collection=forum, bevel=0.006)
        add_box(f"V22_forum_bench_brass_row_number_tick_{i:02d}", [x, 0.58, z - 0.36], [0.38, 0.035, 0.05], mats["brass"], yaw=-rad, collection=forum, bevel=0.002)
    add_box("V22_forum_screen_bottom_tension_channel", [0, 0.96, -7.66], [14.2, 0.08, 0.12], mats["black_steel"], collection=forum, bevel=0.004)
    add_box("V22_forum_screen_top_tension_channel", [0, 5.08, -7.66], [14.6, 0.08, 0.12], mats["black_steel"], collection=forum, bevel=0.004)

    for i, z in enumerate([44, 38, 32, 26, 20], start=1):
        add_box(f"V22_origin_wall_case_keyed_lock_cylinder_{i:02d}", [-67.34, 1.08, z - 1.72], [0.04, 0.12, 0.12], mats["brass"], collection=origin, bevel=0.006)
        add_box(f"V22_origin_wall_case_black_rubber_glass_gasket_{i:02d}", [-67.33, 2.45, z], [0.035, 3.0, 4.02], mats["black_steel"], collection=origin, bevel=0.001)
        add_box(f"V22_origin_case_plinth_shadow_vent_slot_{i:02d}", [-65.9, 0.96, z + 1.42], [2.1, 0.035, 0.055], mats["black_steel"], collection=origin, bevel=0.001)
    for i, (x, z, yaw) in enumerate([(-58, 36.8, -0.08), (-49, 33.6, 0.0), (-40, 30.4, 0.08)], start=1):
        add_box(f"V22_origin_table_vitrine_hidden_leveler_feet_{i:02d}_front", [x, 0.16, z - 1.04], [3.8, 0.08, 0.08], mats["black_steel"], yaw=yaw, collection=origin, bevel=0.004)
        add_box(f"V22_origin_table_vitrine_micro_climate_slot_{i:02d}", [x, 1.08, z + 1.04], [3.2, 0.035, 0.05], mats["black_steel"], yaw=yaw, collection=origin, bevel=0.001)

    for i, (x, z) in enumerate([(34, 51), (42.2, 51), (50.4, 51), (58.6, 51), (66.8, 51), (34, 39), (42.2, 39), (50.4, 39)], start=1):
        add_box(f"V22_craft_vitrine_service_panel_reveal_{i:02d}", [x, 0.94, z + 1.22], [3.72, 0.035, 0.052], mats["black_steel"], collection=craft, bevel=0.001)
        add_box(f"V22_craft_vitrine_brass_label_clip_{i:02d}", [x - 1.72, 1.2, z - 1.18], [0.34, 0.05, 0.12], mats["brass"], collection=craft, bevel=0.003)
        add_box(f"V22_craft_vitrine_black_leveler_shadow_{i:02d}_l", [x - 2.05, 0.13, z - 0.85], [0.22, 0.08, 0.22], mats["black_steel"], collection=craft, bevel=0.006)
        add_box(f"V22_craft_vitrine_black_leveler_shadow_{i:02d}_r", [x + 2.05, 0.13, z - 0.85], [0.22, 0.08, 0.22], mats["black_steel"], collection=craft, bevel=0.006)
    for i, z in enumerate([55, 51, 47, 43, 39, 35, 31], start=1):
        add_box(f"V22_craft_tool_wall_removable_panel_seam_{i:02d}", [77.61, 2.48, z], [0.035, 3.2, 0.04], mats["black_steel"], collection=craft, bevel=0.001)

    add_box("V22_regions_map_screen_bottom_service_trough", [62, 0.66, -9.82], [23.0, 0.18, 0.32], mats["black_steel"], collection=regions, bevel=0.008)
    add_box("V22_regions_map_screen_projector_alignment_rule", [62, 4.88, -9.86], [20.5, 0.035, 0.05], mats["brass"], collection=regions, bevel=0.001)
    for i, x in enumerate([48, 57, 66, 75], start=1):
        add_box(f"V22_regions_branch_case_recessed_black_kick_{i:02d}_north", [x, 0.18, 14.65], [3.6, 0.12, 0.18], mats["black_steel"], collection=regions, bevel=0.004)
        add_box(f"V22_regions_branch_case_recessed_black_kick_{i:02d}_south", [x, 0.18, 6.65], [3.6, 0.12, 0.18], mats["black_steel"], collection=regions, bevel=0.004)

    for row, z in enumerate([-22, -29, -36, -43], start=1):
        add_box(f"V22_characters_wall_row_shadow_reveal_line_{row:02d}", [-51.2, 3.92, z - 2.42], [44.0, 0.035, 0.045], mats["black_steel"], collection=characters, bevel=0.001)
        for i, x in enumerate([-72, -61.6, -51.2, -40.8, -30.4], start=1):
            add_box(f"V22_characters_vitrine_accession_clip_{row:02d}_{i:02d}", [x - 0.72, 0.92, z + 0.32], [0.28, 0.05, 0.12], mats["brass"], collection=characters, bevel=0.002)

    for i, x in enumerate([-6, -0.2, 5.6, 11.4, 17.2, 23.0], start=1):
        add_box(f"V22_heritage_archive_cabinet_plinth_shadow_gap_{i:02d}", [x, 0.34, -27.58], [3.7, 0.08, 0.08], mats["black_steel"], collection=heritage, bevel=0.002)
        add_box(f"V22_heritage_archive_cabinet_small_inventory_pin_{i:02d}", [x - 1.42, 3.48, -27.6], [0.11, 0.14, 0.035], mats["brass"], collection=heritage, bevel=0.002)
    for i, x in enumerate([5.2, 9.8, 14.4, 18.8], start=1):
        add_box(f"V22_heritage_listening_post_floor_cable_shadow_{i:02d}", [x + 0.2, 0.12, -46.0], [0.05, 0.02, 1.1], mats["black_steel"], yaw=0.1, collection=heritage, bevel=0.001)

    for i in range(9):
        x = 49 + (i % 3) * 10
        z = -32 - (i // 3) * 8
        add_box(f"V22_ai_station_rear_service_grille_{i+1:02d}", [x, 1.02, z + 1.22], [3.6, 0.055, 0.06], mats["black_steel"], collection=ai, bevel=0.001)
        add_box(f"V22_ai_station_warm_visitor_bag_hook_{i+1:02d}", [x - 2.62, 0.98, z + 0.62], [0.12, 0.2, 0.06], mats["brass"], collection=ai, bevel=0.004)
    add_box("V22_ai_main_screen_floor_cable_trench", [62, 0.112, -55.35], [16.8, 0.026, 0.05], mats["cyan_light"], collection=ai, bevel=0.001)

    for i, x in enumerate([-60, -40, -20, 0, 20, 40, 60], start=1):
        add_box(f"V22_global_floor_expansion_joint_x_{i:02d}", [x, 0.118, -4], [0.026, 0.016, 112], mats["black_steel"], collection=scale, bevel=0.001)
    for i, z in enumerate([-56, -38, -20, -2, 16, 34, 52], start=1):
        add_box(f"V22_global_floor_expansion_joint_z_{i:02d}", [0, 0.119, z], [126, 0.016, 0.026], mats["black_steel"], collection=scale, bevel=0.001)


def build_V22_material_texture_layer(mats, collections):
    texture = collections["MaterialTexture"]
    spine = collections["Spine"]
    ceiling = collections["Ceiling"]
    forum = collections["Forum"]
    origin = collections["Origin"]
    craft = collections["Craft"]
    regions = collections["Regions"]
    characters = collections["Characters"]
    heritage = collections["Heritage"]
    ai = collections["AiLab"]

    # Procedural material cues: fine scale lines and edges, no baked images or external textures.
    for i, z in enumerate(range(-58, 63, 8), start=1):
        add_box(f"V22_floor_honed_stone_subtle_sawcut_north_south_{i:02d}", [-31.5, 0.123, z], [60, 0.012, 0.018], mats["black_steel"], collection=texture, bevel=0.001)
        add_box(f"V22_floor_honed_stone_subtle_sawcut_south_east_{i:02d}", [39.5, 0.124, z + 2.6], [62, 0.012, 0.018], mats["black_steel"], collection=texture, bevel=0.001)
    for i, x in enumerate(range(-64, 70, 8), start=1):
        add_box(f"V22_floor_honed_stone_cross_sawn_micro_joint_{i:02d}", [x, 0.125, -3], [0.018, 0.012, 116], mats["black_steel"], collection=texture, bevel=0.001)

    for side, x in [("west", -9.82), ("east", 9.82)]:
        for i, z in enumerate([50, 44, 38, 32, 26, 20, 14], start=1):
            add_box(f"V22_spine_{side}_walnut_lattice_visible_grain_line_{i:02d}_a", [x, 2.08, z], [0.035, 0.012, 2.2], mats["wood_light"], collection=spine, bevel=0.001)
            add_box(f"V22_spine_{side}_walnut_lattice_visible_grain_line_{i:02d}_b", [x, 3.12, z + 0.42], [0.035, 0.012, 1.5], mats["wood_light"], collection=spine, bevel=0.001)
    for i, z in enumerate([52, 46, 40, 34, 28, 22, 16, 10], start=1):
        add_box(f"V22_lantern_diffuser_soft_horizontal_laminate_line_{i:02d}", [0 if i % 2 else 3.6, 4.52, z], [0.82, 0.018, 0.024], mats["paper_label"], collection=ceiling, bevel=0.001)
        add_box(f"V22_lantern_diffuser_soft_vertical_laminate_line_{i:02d}", [0 if i % 2 else 3.6, 4.52, z], [0.024, 0.018, 0.82], mats["paper_label"], collection=ceiling, bevel=0.001)

    for i, angle in enumerate([-68, -52, -36, -20, 20, 36, 52, 68], start=1):
        rad = math.radians(angle)
        x = math.sin(rad) * 12.8
        z = 5.5 + math.cos(rad) * 4.9
        add_box(f"V22_forum_bench_walnut_endgrain_line_{i:02d}", [x, 0.99, z + 0.2], [1.62, 0.018, 0.035], mats["wood_light"], yaw=-rad, collection=forum, bevel=0.001)
        add_box(f"V22_forum_bench_brass_wear_line_{i:02d}", [x, 1.02, z - 0.28], [1.45, 0.018, 0.032], mats["brass"], yaw=-rad, collection=forum, bevel=0.001)
    for i, x in enumerate([-6, -3, 0, 3, 6], start=1):
        add_box(f"V22_forum_shadow_screen_faint_woven_texture_line_{i:02d}", [x, 2.95, -7.7], [0.022, 3.35, 0.022], mats["vellum_panel"], collection=forum, bevel=0.001)

    for i, z in enumerate([44, 38, 32, 26, 20], start=1):
        add_box(f"V22_origin_case_glass_soft_reflection_streak_{i:02d}_upper", [-67.28, 3.56, z - 0.62], [0.026, 0.035, 2.4], mats["cyan"], collection=origin, bevel=0.001)
        add_box(f"V22_origin_case_glass_soft_reflection_streak_{i:02d}_lower", [-67.27, 1.68, z + 0.58], [0.026, 0.028, 1.8], mats["cyan"], collection=origin, bevel=0.001)
        add_box(f"V22_origin_case_paper_mount_deckle_edge_{i:02d}", [-67.31, 2.12, z + 1.08], [0.026, 0.035, 1.2], mats["paper_label"], collection=origin, bevel=0.001)
    for i, (x, z, yaw) in enumerate([(-58, 36.8, -0.08), (-49, 33.6, 0.0), (-40, 30.4, 0.08)], start=1):
        for j, off in enumerate([-0.68, -0.22, 0.24, 0.7], start=1):
            add_box(f"V22_origin_table_walnut_grain_line_{i:02d}_{j}", [x, 1.1, z + off], [4.1, 0.014, 0.024], mats["wood_light"], yaw=yaw, collection=origin, bevel=0.001)

    for i, (x, z) in enumerate([(34, 51), (42.2, 51), (50.4, 51), (58.6, 51), (66.8, 51), (34, 39), (42.2, 39), (50.4, 39)], start=1):
        add_box(f"V22_craft_vitrine_glass_diagonal_reflection_{i:02d}", [x + 0.46, 1.78, z - 1.12], [1.9, 0.022, 0.035], mats["cyan"], yaw=0.22, collection=craft, bevel=0.001)
        add_box(f"V22_craft_vitrine_brass_brushed_edge_line_{i:02d}", [x, 1.86, z + 1.08], [3.7, 0.018, 0.024], mats["brass"], collection=craft, bevel=0.001)
        add_box(f"V22_craft_dark_plinth_subtle_recess_shadow_{i:02d}", [x, 0.62, z - 1.17], [4.25, 0.026, 0.04], mats["black_steel"], collection=craft, bevel=0.001)
    for i, z in enumerate([55, 51, 47, 43, 39, 35, 31], start=1):
        add_box(f"V22_craft_tool_wall_smoked_walnut_vertical_grain_{i:02d}", [77.6, 2.42, z], [0.026, 2.9, 0.026], mats["wood_light"], collection=craft, bevel=0.001)

    for i, x in enumerate([51, 55, 59, 63, 67, 71, 75], start=1):
        add_box(f"V22_regions_map_glass_lamination_hairline_{i:02d}", [x, 3.05, -10.08], [0.024, 3.45, 0.024], mats["cyan"], collection=regions, bevel=0.001)
    for row, z in enumerate([17, 9], start=1):
        for i, x in enumerate([48, 57, 66, 75], start=1):
            add_box(f"V22_regions_branch_case_teal_lacquer_edge_highlight_{row:02d}_{i:02d}", [x, 1.15, z - 2.92], [3.2, 0.018, 0.032], mats["cyan_light"], collection=regions, bevel=0.001)

    for row, z in enumerate([-22, -29, -36, -43], start=1):
        add_box(f"V22_characters_plum_fabric_wall_horizontal_weave_{row:02d}", [-51.2, 3.2, z - 2.62], [44.5, 0.018, 0.022], mats["characters_plum"], collection=characters, bevel=0.001)
        for i, x in enumerate([-72, -61.6, -51.2, -40.8, -30.4], start=1):
            add_box(f"V22_characters_vitrine_front_glass_reflection_tick_{row:02d}_{i:02d}", [x, 2.58, z + 0.24], [1.1, 0.02, 0.026], mats["cyan"], collection=characters, bevel=0.001)

    for i, x in enumerate([-6, -0.2, 5.6, 11.4, 17.2, 23.0], start=1):
        add_box(f"V22_heritage_archive_paper_stack_deckle_line_{i:02d}_a", [x, 2.6, -27.58], [2.9, 0.018, 0.026], mats["paper_label"], collection=heritage, bevel=0.001)
        add_box(f"V22_heritage_archive_paper_stack_deckle_line_{i:02d}_b", [x, 1.72, -27.58], [2.6, 0.018, 0.026], mats["paper_label"], collection=heritage, bevel=0.001)
    for i, x in enumerate([5.2, 9.8, 14.4, 18.8], start=1):
        add_box(f"V22_heritage_memory_table_walnut_grain_line_{i:02d}", [x, 1.48, -42.1], [2.6, 0.014, 0.024], mats["wood_light"], yaw=0.08 * (i - 2), collection=heritage, bevel=0.001)

    for i in range(9):
        x = 49 + (i % 3) * 10
        z = -32 - (i // 3) * 8
        add_box(f"V22_ai_black_glass_fingerprint_soft_reflection_{i+1:02d}", [x + 0.72, 1.42, z - 0.82], [1.8, 0.018, 0.026], mats["cyan"], collection=ai, bevel=0.001)
        add_box(f"V22_ai_walnut_privacy_fin_grain_line_{i+1:02d}_left", [x - 3.08, 2.48, z + 0.18], [0.026, 1.5, 0.024], mats["wood_light"], collection=ai, bevel=0.001)
        add_box(f"V22_ai_walnut_privacy_fin_grain_line_{i+1:02d}_right", [x + 3.08, 2.48, z + 0.18], [0.026, 1.5, 0.024], mats["wood_light"], collection=ai, bevel=0.001)


def build_V22_exhibit_lighting_layer(mats, collections):
    origin = collections["Origin"]
    craft = collections["Craft"]
    regions = collections["Regions"]
    characters = collections["Characters"]
    heritage = collections["Heritage"]
    ai = collections["AiLab"]
    ceiling = collections["Ceiling"]
    visible = collections["ExhibitLighting"]
    lights = collections["Lights"]

    # Craft was too dark in V17. Add readable case glow, wall wash, and controlled task lighting.
    craft_cases = [(34, 51), (42.2, 51), (50.4, 51), (58.6, 51), (66.8, 51), (34, 39), (42.2, 39), (50.4, 39)]
    for i, (x, z) in enumerate(craft_cases, start=1):
        add_box(f"V22_craft_vitrine_inner_warm_luminous_liner_{i:02d}", [x, 1.86, z + 0.74], [3.55, 0.045, 0.055], mats["warm_light"], collection=craft, bevel=0.002)
        add_box(f"V22_craft_vitrine_front_soft_reflection_line_{i:02d}", [x, 1.52, z - 1.18], [3.9, 0.035, 0.035], mats["warm_light"], collection=craft, bevel=0.001)
        bpy.ops.object.light_add(type="AREA", location=three_loc([x, 2.72, z - 0.55]))
        obj = bpy.context.object
        obj.name = f"V22_render_craft_case_internal_reading_light_{i:02d}"
        obj.data.energy = 92
        obj.data.size = 2.4
        point_at(obj, [x, 1.7, z])
        link_to(lights, obj)
    for i, z in enumerate([55, 51, 47, 43, 39, 35, 31], start=1):
        add_box(f"V22_craft_tool_wall_soft_vertical_washer_visible_{i:02d}", [77.66, 2.12, z], [0.04, 1.75, 0.055], mats["warm_light"], collection=craft, bevel=0.001)
        bpy.ops.object.light_add(type="AREA", location=three_loc([75.2, 3.1, z]))
        obj = bpy.context.object
        obj.name = f"V22_render_craft_tool_wall_washer_{i:02d}"
        obj.data.energy = 72
        obj.data.size = 2.8
        point_at(obj, [78.0, 2.1, z])
        link_to(lights, obj)
    for i, pos in enumerate([[36, 4.4, 53], [50, 4.4, 53], [64, 4.4, 53], [42, 4.2, 39], [58, 4.2, 39]], start=1):
        add_box(f"V22_craft_adjustable_spot_warm_beam_marker_{i:02d}", [pos[0], 3.92, pos[2] - 0.35], [0.52, 0.035, 0.035], mats["warm_light"], collection=ceiling, bevel=0.002)
        bpy.ops.object.light_add(type="SPOT", location=three_loc(pos))
        obj = bpy.context.object
        obj.name = f"V22_render_craft_adjustable_spot_reading_pool_{i:02d}"
        obj.data.energy = 135
        obj.data.spot_size = math.radians(34)
        obj.data.spot_blend = 0.62
        point_at(obj, [pos[0], 1.55, pos[2] - 1.0])
        link_to(lights, obj)

    # Origin, regions, characters, heritage, and AI get quieter supplemental lights to keep a balanced museum mood.
    for i, z in enumerate([44, 38, 32, 26, 20], start=1):
        add_box(f"V22_origin_wall_case_upper_reading_line_{i:02d}", [-67.46, 3.92, z], [0.035, 0.045, 3.45], mats["warm_light"], collection=origin, bevel=0.001)
        bpy.ops.object.light_add(type="AREA", location=three_loc([-64.6, 3.25, z]))
        obj = bpy.context.object
        obj.name = f"V22_render_origin_wall_case_reading_light_{i:02d}"
        obj.data.energy = 68
        obj.data.size = 2.5
        point_at(obj, [-67.4, 2.1, z])
        link_to(lights, obj)
    for i, (x, z) in enumerate([(48, 17), (57, 17), (66, 17), (75, 17), (48, 9), (57, 9), (66, 9), (75, 9)], start=1):
        add_box(f"V22_regions_branch_lightbox_inner_warm_edge_{i:02d}", [x, 3.92, z + 0.08], [3.75, 0.04, 0.035], mats["warm_light"], collection=regions, bevel=0.001)
    for i in range(27):
        col = i % 9
        row = i // 9
        x = -72 + col * 5.2
        z = -22 - row * 7
        add_box(f"V22_characters_vitrine_side_warm_graze_{i+1:02d}", [x - 0.72, 2.18, z + 0.24], [0.04, 1.28, 0.035], mats["warm_light"], collection=characters, bevel=0.001)
        if i % 3 == 0:
            bpy.ops.object.light_add(type="AREA", location=three_loc([x, 2.85, z + 1.25]))
            obj = bpy.context.object
            obj.name = f"V22_render_characters_vitrine_reading_light_{i+1:02d}"
            obj.data.energy = 36
            obj.data.size = 1.6
            point_at(obj, [x, 1.55, z + 0.2])
            link_to(lights, obj)
    for i, x in enumerate([-6, -0.2, 5.6, 11.4, 17.2, 23.0], start=1):
        add_box(f"V22_heritage_archive_case_warm_reveal_upgrade_{i:02d}", [x, 3.94, -27.62], [3.25, 0.04, 0.035], mats["warm_light"], collection=heritage, bevel=0.001)
    for i in range(9):
        x = 49 + (i % 3) * 10
        z = -32 - (i // 3) * 8
        add_box(f"V22_ai_station_warm_desk_reading_slot_{i+1:02d}", [x, 1.38, z + 0.82], [3.8, 0.04, 0.04], mats["warm_light"], collection=ai, bevel=0.001)
    for i, pos in enumerate([[49, 3.6, -35], [62, 3.6, -43], [75, 3.6, -51]], start=1):
        bpy.ops.object.light_add(type="AREA", location=three_loc(pos))
        obj = bpy.context.object
        obj.name = f"V22_render_ai_warm_counterbalance_area_{i:02d}"
        obj.data.energy = 58
        obj.data.size = 4.2
        point_at(obj, [pos[0], 1.6, pos[2]])
        link_to(lights, obj)

    # A few warm linear floor bounces keep black objects readable without flattening the atmosphere.
    bounce_specs = [
        ("craft_foreground", [49, 0.32, 48], [28, 0.035, 0.04], craft),
        ("characters_axis", [-52, 0.32, -32], [30, 0.035, 0.04], characters),
        ("heritage_table", [12, 0.32, -39.6], [13.8, 0.035, 0.04], heritage),
        ("ai_station_row", [62, 0.32, -36.4], [25, 0.035, 0.04], ai),
    ]
    for label, pos, size, col in bounce_specs:
        add_box(f"V22_{label}_low_readability_bounce_line", pos, size, mats["warm_light"], collection=col, bevel=0.001)


def build_V22_visitor_readability_layer(mats, collections):
    readability = collections["VisitorReadability"]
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

    # V22 brings the first-person view closer to a public museum: brighter thresholds,
    # readable wayfinding, and small warm bounces without turning the hall into a tech showroom.
    add_box("V22_entry_visitor_threshold_warm_floor_wash", [0, 0.18, 56.2], [15.6, 0.035, 0.06], mats["warm_light"], collection=readability, bevel=0.002)
    add_box("V22_entry_visitor_threshold_brass_axis_tick", [0, 0.19, 53.6], [0.18, 0.035, 6.4], mats["brass"], collection=readability, bevel=0.002)
    add_box("V22_entry_overhead_soft_lantern_underlight", [0, 4.82, 54.6], [7.6, 0.035, 0.08], mats["warm_light"], collection=ceiling, bevel=0.002)
    add_label("V22_entry_floor_main_gallery_wordmark", "MAIN GALLERY", [0, 0.205, 51.6], 0.32, mats["brass"], yaw=0, collection=readability)
    bpy.ops.object.light_add(type="AREA", location=three_loc([0, 4.2, 56.0]))
    obj = bpy.context.object
    obj.name = "V22_render_entry_public_threshold_area_wash"
    obj.data.energy = 125
    obj.data.size = 7.2
    point_at(obj, [0, 0.9, 51.5])
    link_to(lights, obj)

    for i, z in enumerate([51, 45, 39, 33, 27, 21, 15, 9], start=1):
        add_box(f"V22_spine_west_low_wall_washer_readability_{i:02d}", [-9.34, 0.92, z], [0.055, 0.08, 2.2], mats["warm_light"], collection=spine, bevel=0.001)
        add_box(f"V22_spine_east_low_wall_washer_readability_{i:02d}", [9.34, 0.92, z], [0.055, 0.08, 2.2], mats["warm_light"], collection=spine, bevel=0.001)
        add_box(f"V22_spine_ceiling_warm_slot_readability_{i:02d}", [0, 5.32, z], [4.4, 0.035, 0.055], mats["warm_light"], collection=ceiling, bevel=0.001)
        if i % 2 == 1:
            bpy.ops.object.light_add(type="AREA", location=three_loc([0, 4.8, z]))
            obj = bpy.context.object
            obj.name = f"V22_render_spine_soft_public_bounce_{i:02d}"
            obj.data.energy = 72
            obj.data.size = 5.4
            point_at(obj, [0, 1.15, z - 1.5])
            link_to(lights, obj)

    zone_signs = [
        ("origin", "01", "ORIGIN", [-18.4, 2.88, 31.5], -math.pi / 2, origin, mats["warm_light"]),
        ("regions", "02", "REGIONS", [41.8, 2.88, 6.5], -math.pi / 2, regions, mats["cyan_light"]),
        ("craft", "03", "CRAFT", [24.4, 2.88, 42.0], math.pi / 2, craft, mats["warm_light"]),
        ("characters", "04", "CHARACTERS", [-23.4, 2.88, -30.0], -math.pi / 2, characters, mats["warm_light"]),
        ("heritage", "05", "HERITAGE", [0.0, 2.88, -28.0], math.pi, heritage, mats["warm_light"]),
        ("ai", "06", "AI LAB", [34.6, 2.88, -30.0], math.pi / 2, ai, mats["cyan_light"]),
    ]
    for key, number, title, pos, yaw, col, accent in zone_signs:
        add_box(f"V22_zone_{key}_public_sign_black_steel_backplate", pos, [3.25, 0.08, 0.42], mats["black_steel"], yaw=yaw, collection=readability, bevel=0.006)
        add_box(f"V22_zone_{key}_public_sign_luminous_rule", [pos[0], pos[1] - 0.36, pos[2] + 0.08], [2.72, 0.04, 0.05], accent, yaw=yaw, collection=readability, bevel=0.001)
        add_label(f"V22_zone_{key}_public_sign_number", number, [pos[0] - 0.92 * math.cos(yaw), pos[1] + 0.1, pos[2] + 0.1], 0.38, mats["brass"], yaw=yaw, collection=readability)
        add_label(f"V22_zone_{key}_public_sign_title", title, [pos[0] + 0.42 * math.cos(yaw), pos[1] + 0.08, pos[2] + 0.1], 0.18, mats["paper_label"], yaw=yaw, collection=readability)

    for i, angle in enumerate(range(-70, 80, 20), start=1):
        rad = math.radians(angle)
        x = math.sin(rad) * 11.7
        z = 4.5 + math.cos(rad) * 5.2
        add_box(f"V22_forum_seat_edge_warm_step_light_{i:02d}", [x, 0.52, z], [1.25, 0.035, 0.045], mats["warm_light"], yaw=-rad, collection=forum, bevel=0.001)
    add_box("V22_forum_stage_front_public_safety_glow", [0, 0.54, 3.8], [8.4, 0.04, 0.05], mats["warm_light"], collection=forum, bevel=0.001)
    add_box("V22_forum_shadow_screen_low_legibility_glow", [0, 1.12, -7.52], [12.8, 0.04, 0.05], mats["warm_light"], collection=forum, bevel=0.001)
    bpy.ops.object.light_add(type="AREA", location=three_loc([0, 5.0, 4.6]))
    obj = bpy.context.object
    obj.name = "V22_render_forum_public_theatre_soft_fill"
    obj.data.energy = 98
    obj.data.size = 8.0
    point_at(obj, [0, 1.2, -2.6])
    link_to(lights, obj)

    stop_specs = [
        ("origin", [-57, 0.21, 40], origin),
        ("origin_return", [-34, 0.21, 32], origin),
        ("craft", [49, 0.21, 49], craft),
        ("regions", [62, 0.21, 13], regions),
        ("characters", [-52, 0.21, -32], characters),
        ("heritage", [12, 0.21, -39], heritage),
        ("ai", [62, 0.21, -37], ai),
    ]
    for label, pos, col in stop_specs:
        add_box(f"V22_{label}_visitor_stay_point_soft_square_inlay", pos, [1.25, 0.024, 1.25], mats["brass"], collection=readability, bevel=0.002)
        add_box(f"V22_{label}_visitor_stay_point_inner_light", [pos[0], pos[1] + 0.012, pos[2]], [0.82, 0.018, 0.82], mats["warm_light"], collection=col, bevel=0.001)


def add_render_camera(name, pos, target, lens=24, ortho=None):
    bpy.ops.object.camera_add(location=three_loc(pos))
    camera = bpy.context.object
    camera.name = name
    point_at(camera, target)
    camera.data.lens = lens
    if ortho:
        camera.data.type = "ORTHO"
        camera.data.ortho_scale = ortho
    return camera


def render_shots(collections):
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    cameras = {
        "roofcut": add_render_camera("V22_camera_roofcut_overview", [0, 104, 0], [0, 0, 0], ortho=152),
        "entry": add_render_camera("V22_camera_entry_ritual_axis", [0, 1.72, 63.2], [0, 2.95, 23], lens=24),
        "forum": add_render_camera("V22_camera_forum_shadow_theatre", [7.6, 1.95, 17.0], [0, 2.65, -7.4], lens=26),
        "origin": add_render_camera("V22_camera_origin_sample_section", [-24, 1.85, 42], [-59, 2.5, 30], lens=22),
        "craft": add_render_camera("V22_camera_craft_process_section", [26, 1.9, 53], [58, 2.4, 43], lens=22),
        "regions": add_render_camera("V22_camera_regions_map_section", [42, 1.9, 4.5], [64, 2.65, -10], lens=25),
        "characters": add_render_camera("V22_camera_characters_vitrine_section", [-78, 1.9, -31], [-40, 2.4, -40], lens=22),
        "heritage": add_render_camera("V22_camera_heritage_archive_section", [31, 1.9, -35], [8, 2.55, -56], lens=24),
        "ai": add_render_camera("V22_camera_ai_lab_section", [80, 1.95, -30], [58, 2.45, -54], lens=25),
    }

    original_ceiling_render = {obj.name: obj.hide_render for obj in collections["Ceiling"].objects}
    try:
        for obj in collections["Ceiling"].objects:
            obj.hide_render = True
        bpy.context.scene.camera = cameras["roofcut"]
        bpy.context.scene.render.filepath = str(SHOT_DIR / "v22-full-gallery-roofcut.png")
        bpy.ops.render.render(write_still=True)
    finally:
        for obj in collections["Ceiling"].objects:
            obj.hide_render = original_ceiling_render.get(obj.name, False)

    for key in ("entry", "forum", "origin", "craft", "regions", "characters", "heritage", "ai"):
        bpy.context.scene.camera = cameras[key]
        bpy.context.scene.render.filepath = str(SHOT_DIR / f"v22-full-gallery-{key}.png")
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
    setup_scene()
    mats = build_materials()
    collections = {
        "Architecture": create_collection("V22 visible architecture - contemporary eastern museum"),
        "Spine": create_collection("V22 public spine system"),
        "Ceiling": create_collection("V22 ceiling baffles and lanterns"),
        "Forum": create_collection("V22 central shadow theatre forum"),
        "Origin": create_collection("V22 origin sample exhibition zone"),
        "Craft": create_collection("V22 craft process exhibition zone"),
        "Regions": create_collection("V22 regional schools exhibition zone"),
        "Characters": create_collection("V22 character gallery exhibition zone"),
        "Heritage": create_collection("V22 living heritage exhibition zone"),
        "AiLab": create_collection("V22 generative lab exhibition zone"),
        "Refinement": create_collection("V22 final visual refinement layer"),
        "ArtifactDetail": create_collection("V22 close-range artifact detail layer"),
        "CuratorialPolish": create_collection("V22 curatorial polish and human scale detail layer"),
        "MaterialConstruction": create_collection("V22 material joints and construction detail layer"),
        "ExhibitLighting": create_collection("V22 exhibit lighting and readability layer"),
        "ContentCarrier": create_collection("V22 backend dynamic content carrier and wayfinding layer"),
        "ArchitecturalScale": create_collection("V22 construction scale, access, and hardware detail layer"),
        "MaterialTexture": create_collection("V22 procedural close-range material texture detail layer"),
        "VisitorReadability": create_collection("V22 visitor readability, wayfinding, and warm bounce layer"),
        "Protocol": create_collection("V22 runtime ANCHOR ZONE COLLISION SPAWN NAV protocol"),
        "Lights": create_collection("V22 render-only lighting"),
    }
    build_architecture(mats, collections)
    build_craft_zone(mats, collections)
    build_regions_zone(mats, collections)
    build_characters_zone(mats, collections)
    build_heritage_zone(mats, collections)
    build_ai_zone(mats, collections)
    build_V22_refinement_layer(mats, collections)
    build_V22_artifact_detail_layer(mats, collections)
    build_V22_curatorial_polish_layer(mats, collections)
    build_V22_material_construction_layer(mats, collections)
    build_V22_content_carrier_layer(mats, collections)
    build_V22_architectural_scale_layer(mats, collections)
    build_V22_material_texture_layer(mats, collections)
    build_V22_visitor_readability_layer(mats, collections)
    build_protocol(mats, collections)
    build_lighting(collections)
    build_V22_exhibit_lighting_layer(mats, collections)
    render_shots(collections)
    export_files()
    print("V22 full gallery exported")
    print(f"BLEND: {BLEND_PATH}")
    print(f"GLB: {MODEL_PATH}")
    print(f"SHOTS: {SHOT_DIR / 'v22-full-gallery-roofcut.png'}")


if __name__ == "__main__":
    main()




