"""Rebuild only the compact gallery's authored shadow-puppet Hero meshes.

The script is scoped to direct mesh children of the eight named puppet roots.
It preserves the roots, their animation actions, the central paper screens,
architecture, contract nodes, collision proxies and every other collection.
Running it twice replaces the same generated parts instead of making copies.

Use only after saving a source snapshot::

    blender -b art-source/gallery/compact-v1/cloud-shadow-compact-gallery-v1.blend \
      --python tools/compact_gallery/refine_hero_assets.py
"""

from __future__ import annotations

import bmesh
import json
import math

import bpy
from mathutils import Matrix, Vector


HERO_COLLECTION = "CSG_30_Hero_Assets"
LICENSE_ID = "self-authored-hero-refinement"

PUPPETS = (
    ("CSG_HERO_central_puppet_scholar", "scholar", 1.04, None),
    ("CSG_HERO_central_puppet_dancer", "dancer", 1.02, None),
    ("CSG_HERO_central_puppet_guardian", "guardian", 1.02, None),
    # The five catalogue silhouettes share a single dedicated lightbox strip;
    # compressing their spacing keeps every role visible between content
    # carriers instead of hiding three figures behind the runtime panels.
    ("CSG_HERO_character_01", "scholar", 0.46, 6.40),
    ("CSG_HERO_character_02", "dancer", 0.46, 7.05),
    ("CSG_HERO_character_03", "guardian", 0.46, 7.70),
    ("CSG_HERO_character_04", "clown", 0.46, 8.35),
    ("CSG_HERO_character_05", "beast", 0.46, 9.00),
)

MATERIALS = {
    "leather": "CSG_MAT_shadow_leather",
    "cinnabar": "CSG_MAT_muted_cinnabar",
    "bronze": "CSG_MAT_aged_bronze",
    "perforation": "CSG_MAT_backlit_paper",
}

SUFFIXES = {
    "leather": "leather_silhouette",
    "cinnabar": "cinnabar_inlay",
    "bronze": "bronze_jointwork",
    "perforation": "perforation_light",
}


def ensure_materials() -> dict[str, bpy.types.Material]:
    missing = [name for name in MATERIALS.values() if bpy.data.materials.get(name) is None]
    if missing:
        raise RuntimeError(f"Missing Hero materials: {', '.join(missing)}")
    return {key: bpy.data.materials[name] for key, name in MATERIALS.items()}


def remove_generated_parts(root: bpy.types.Object) -> list[str]:
    removed = []
    for child in list(root.children):
        if child.type != "MESH":
            continue
        removed.append(child.name)
        mesh = child.data
        bpy.data.objects.remove(child, do_unlink=True)
        if mesh and mesh.users == 0:
            bpy.data.meshes.remove(mesh)
    return removed


def signed_area(points) -> float:
    return 0.5 * sum(
        points[index][0] * points[(index + 1) % len(points)][1]
        - points[(index + 1) % len(points)][0] * points[index][1]
        for index in range(len(points))
    )


def create_prism(name, points, depth, y, material, collection, root):
    points = [(float(x), float(z)) for x, z in points]
    if len(points) < 3:
        raise ValueError(f"{name} needs at least three outline points")
    if signed_area(points) < 0:
        points.reverse()

    half = depth * 0.5
    front = [(x, y - half, z) for x, z in points]
    back = [(x, y + half, z) for x, z in points]
    count = len(points)
    faces = [tuple(range(count)), tuple(range(count * 2 - 1, count - 1, -1))]
    faces.extend(
        (index, (index + 1) % count, count + (index + 1) % count, count + index)
        for index in range(count)
    )

    mesh = bpy.data.meshes.new(f"{name}_mesh")
    mesh.from_pydata(front + back, [], faces)
    mesh.materials.append(material)
    mesh.validate(clean_customdata=False)
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    obj.parent = root
    obj.matrix_parent_inverse = Matrix.Identity(4)
    obj.matrix_basis = Matrix.Identity(4)
    obj["runtimeAsset"] = "hero"
    obj["licenseAssetId"] = LICENSE_ID
    return obj


def ellipse_points(center, radius_x, radius_z, segments=24):
    cx, cz = center
    return [
        (
            cx + math.cos(index * math.tau / segments) * radius_x,
            cz + math.sin(index * math.tau / segments) * radius_z,
        )
        for index in range(segments)
    ]


def segment_points(start, end, width):
    start = Vector(start)
    end = Vector(end)
    direction = end - start
    if direction.length < 1e-6:
        raise ValueError("Segment endpoints must be different")
    direction.normalize()
    perpendicular = Vector((-direction.y, direction.x)) * (width * 0.5)
    return [
        tuple(start + perpendicular),
        tuple(end + perpendicular),
        tuple(end - perpendicular),
        tuple(start - perpendicular),
    ]


class PuppetBuilder:
    def __init__(self, root, role, scale, collection, materials):
        self.root = root
        self.role = role
        self.scale = scale
        self.collection = collection
        self.materials = materials
        self.parts = {key: [] for key in MATERIALS}
        self.serial = 0

    def scaled(self, points):
        return [(x * self.scale, z * self.scale) for x, z in points]

    def poly(self, layer, points, *, y=0.0, depth=0.038):
        self.serial += 1
        obj = create_prism(
            f"{self.root.name}__tmp_{self.serial:03d}",
            self.scaled(points),
            depth * self.scale,
            y * self.scale,
            self.materials[layer],
            self.collection,
            self.root,
        )
        self.parts[layer].append(obj)
        return obj

    def ellipse(self, layer, center, radius_x, radius_z, *, y=0.0, depth=0.038, segments=24):
        return self.poly(
            layer,
            ellipse_points(center, radius_x, radius_z, segments),
            y=y,
            depth=depth,
        )

    def segment(self, layer, start, end, width, *, y=0.0, depth=0.038):
        return self.poly(layer, segment_points(start, end, width), y=y, depth=depth)

    def joint(self, x, z, radius=0.055):
        self.ellipse("bronze", (x, z), radius, radius, y=-0.036, depth=0.018, segments=18)

    def hole(self, x, z, radius=0.024):
        # A thin backlit-paper insert reads as a punched opening through the
        # leather while avoiding alpha-blend overdraw and fragile booleans.
        self.ellipse("perforation", (x, z), radius, radius, y=-0.044, depth=0.012, segments=16)

    def control_rods(self, hand_x=0.42, hand_z=1.50):
        self.segment("bronze", (0.09, 0.10), (0.04, 1.93), 0.018, y=0.065, depth=0.016)
        self.segment("bronze", (hand_x + 0.22, 0.22), (hand_x, hand_z), 0.014, y=0.070, depth=0.014)

    def finish(self):
        outputs = []
        for layer, objects in self.parts.items():
            if not objects:
                continue
            bpy.ops.object.select_all(action="DESELECT")
            for obj in objects:
                obj.select_set(True)
            active = objects[0]
            bpy.context.view_layer.objects.active = active
            bpy.ops.object.join()
            active.name = f"{self.root.name}_{SUFFIXES[layer]}"
            active.data.name = f"{active.name}_mesh"
            active["runtimeAsset"] = "hero"
            active["licenseAssetId"] = LICENSE_ID
            active["heroRole"] = self.role
            if layer in {"bronze", "perforation"}:
                active["mobileExclude"] = True

            recalculate_normals(active.data)
            create_planar_uv(active.data)
            bevel = active.modifiers.new("CSG_Hero_Edge_Finish", "BEVEL")
            bevel.width = 0.006 * self.scale
            bevel.segments = 2
            outputs.append(active)

        self.root["heroRole"] = self.role
        self.root["heroRefinement"] = "compact-v1-medium"
        return outputs


def recalculate_normals(mesh):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def create_planar_uv(mesh):
    uv_layer = mesh.uv_layers.get("UVMap") or mesh.uv_layers.new(name="UVMap")
    xs = [vertex.co.x for vertex in mesh.vertices]
    zs = [vertex.co.z for vertex in mesh.vertices]
    min_x, max_x = min(xs), max(xs)
    min_z, max_z = min(zs), max(zs)
    span_x = max(max_x - min_x, 1e-6)
    span_z = max(max_z - min_z, 1e-6)
    for polygon in mesh.polygons:
        for loop_index in polygon.loop_indices:
            vertex = mesh.vertices[mesh.loops[loop_index].vertex_index].co
            uv_layer.data[loop_index].uv = (
                (vertex.x - min_x) / span_x,
                (vertex.z - min_z) / span_z,
            )


def add_common_face(builder, *, center=(0.0, 2.48), radii=(0.19, 0.24)):
    builder.ellipse("leather", center, radii[0], radii[1], segments=30)
    builder.ellipse("cinnabar", (center[0] + 0.055, center[1] + 0.015), 0.055, 0.085, y=-0.038, depth=0.018, segments=20)
    builder.hole(center[0] + 0.105, center[1] + 0.055, 0.020)


def add_scholar(builder):
    builder.poly("leather", [(-0.25, 2.10), (0.25, 2.10), (0.42, 0.64), (0.22, 0.48), (-0.24, 0.48), (-0.43, 0.66)])
    add_common_face(builder, center=(-0.025, 2.48), radii=(0.18, 0.235))
    builder.poly("leather", [(-0.28, 2.70), (0.27, 2.70), (0.25, 2.82), (-0.25, 2.82)])
    builder.poly("leather", [(-0.15, 2.80), (0.13, 2.80), (0.10, 3.02), (-0.10, 3.02)])
    builder.poly("leather", [(-0.28, 2.77), (-0.58, 2.88), (-0.55, 2.76)])
    builder.poly("leather", [(0.27, 2.77), (0.55, 2.87), (0.53, 2.75)])
    builder.segment("leather", (-0.21, 1.98), (-0.53, 1.63), 0.115)
    builder.segment("leather", (-0.53, 1.63), (-0.22, 1.43), 0.105)
    builder.segment("leather", (0.21, 1.98), (0.52, 1.67), 0.115)
    builder.segment("leather", (0.52, 1.67), (0.22, 1.45), 0.105)
    builder.segment("cinnabar", (-0.22, 1.96), (0.22, 1.96), 0.075, y=-0.038, depth=0.018)
    builder.segment("cinnabar", (-0.35, 0.70), (0.35, 0.70), 0.065, y=-0.038, depth=0.018)
    builder.segment("bronze", (-0.12, 2.14), (0.08, 2.14), 0.028, y=-0.040, depth=0.016)
    for point in [(-0.20, 1.72), (0.0, 1.72), (0.20, 1.72), (-0.16, 1.43), (0.0, 1.43), (0.16, 1.43), (-0.12, 1.13), (0.12, 1.13)]:
        builder.hole(*point, 0.022)
    for point in [(-0.21, 1.98), (-0.53, 1.63), (0.21, 1.98), (0.52, 1.67)]:
        builder.joint(*point)
    builder.control_rods(0.52, 1.67)


def add_dancer(builder):
    builder.poly("leather", [(-0.18, 2.08), (0.18, 2.08), (0.34, 1.36), (0.56, 0.52), (0.22, 0.42), (0.0, 0.54), (-0.22, 0.42), (-0.56, 0.52), (-0.34, 1.36)])
    add_common_face(builder, center=(0.0, 2.48), radii=(0.17, 0.225))
    builder.poly("leather", [(-0.12, 2.69), (0.11, 2.69), (0.03, 3.07)])
    builder.ellipse("bronze", (-0.20, 2.90), 0.105, 0.105, y=-0.038, depth=0.018, segments=20)
    builder.ellipse("bronze", (0.20, 2.90), 0.105, 0.105, y=-0.038, depth=0.018, segments=20)
    builder.segment("leather", (-0.17, 1.98), (-0.48, 1.73), 0.095)
    builder.segment("leather", (-0.48, 1.73), (-0.70, 2.03), 0.085)
    builder.segment("cinnabar", (-0.69, 2.02), (-0.93, 1.54), 0.095, y=-0.030, depth=0.028)
    builder.segment("leather", (0.17, 1.98), (0.50, 1.77), 0.095)
    builder.segment("leather", (0.50, 1.77), (0.74, 2.04), 0.085)
    builder.segment("cinnabar", (0.73, 2.03), (0.96, 1.56), 0.095, y=-0.030, depth=0.028)
    builder.poly("cinnabar", [(-0.12, 1.95), (0.0, 1.78), (0.12, 1.95), (0.0, 2.12)], y=-0.038, depth=0.018)
    builder.poly("cinnabar", [(-0.40, 0.62), (-0.05, 0.55), (-0.18, 1.52)], y=-0.038, depth=0.018)
    builder.poly("cinnabar", [(0.40, 0.62), (0.05, 0.55), (0.18, 1.52)], y=-0.038, depth=0.018)
    for index in range(9):
        angle = math.pi * (0.12 + index * 0.095)
        builder.hole(math.cos(angle) * 0.36, 1.12 + math.sin(angle) * 0.36, 0.021)
    for point in [(-0.17, 1.98), (-0.48, 1.73), (0.17, 1.98), (0.50, 1.77)]:
        builder.joint(*point, 0.052)
    builder.control_rods(0.50, 1.77)


def add_guardian(builder):
    builder.poly("leather", [(-0.43, 2.10), (0.43, 2.10), (0.34, 1.20), (0.48, 0.82), (0.16, 0.62), (-0.16, 0.62), (-0.48, 0.82), (-0.34, 1.20)])
    builder.segment("leather", (-0.18, 0.70), (-0.30, 0.20), 0.14)
    builder.segment("leather", (0.18, 0.70), (0.30, 0.20), 0.14)
    add_common_face(builder, center=(0.0, 2.48), radii=(0.22, 0.25))
    builder.poly("leather", [(-0.18, 2.68), (-0.38, 3.04), (-0.10, 2.83)])
    builder.poly("leather", [(0.18, 2.68), (0.38, 3.04), (0.10, 2.83)])
    builder.poly("bronze", [(-0.43, 2.08), (-0.65, 1.92), (-0.43, 1.76), (-0.25, 2.00)], y=-0.032, depth=0.024)
    builder.poly("bronze", [(0.43, 2.08), (0.65, 1.92), (0.43, 1.76), (0.25, 2.00)], y=-0.032, depth=0.024)
    builder.segment("leather", (-0.42, 1.91), (-0.70, 1.55), 0.135)
    builder.segment("leather", (-0.70, 1.55), (-0.82, 1.13), 0.12)
    builder.segment("leather", (0.42, 1.91), (0.70, 1.58), 0.135)
    builder.segment("leather", (0.70, 1.58), (0.83, 1.17), 0.12)
    builder.poly("cinnabar", [(-0.17, 2.58), (0.0, 2.68), (0.17, 2.58), (0.12, 2.35), (0.0, 2.25), (-0.12, 2.35)], y=-0.040, depth=0.018)
    builder.poly("cinnabar", [(-0.31, 1.85), (0.0, 1.66), (0.31, 1.85), (0.21, 1.15), (0.0, 1.02), (-0.21, 1.15)], y=-0.040, depth=0.018)
    for point in [(-0.24, 1.96), (0.0, 1.96), (0.24, 1.96), (-0.25, 1.43), (0.0, 1.43), (0.25, 1.43), (-0.18, 0.88), (0.18, 0.88)]:
        builder.hole(*point, 0.024)
    for point in [(-0.42, 1.91), (-0.70, 1.55), (0.42, 1.91), (0.70, 1.58), (-0.18, 0.70), (0.18, 0.70)]:
        builder.joint(*point, 0.058)
    builder.control_rods(0.70, 1.58)


def add_clown(builder):
    builder.ellipse("leather", (0.0, 1.40), 0.40, 0.58, segments=30)
    builder.poly("leather", [(-0.31, 1.78), (0.31, 1.78), (0.35, 1.18), (-0.35, 1.18)])
    add_common_face(builder, center=(-0.03, 2.34), radii=(0.22, 0.23))
    builder.poly("leather", [(-0.23, 2.52), (0.15, 2.61), (0.32, 2.82), (-0.16, 2.73)])
    builder.segment("leather", (-0.30, 1.70), (-0.59, 1.48), 0.12)
    builder.segment("leather", (-0.59, 1.48), (-0.70, 1.16), 0.105)
    builder.segment("leather", (0.30, 1.70), (0.55, 1.47), 0.12)
    builder.segment("leather", (0.55, 1.47), (0.66, 1.16), 0.105)
    builder.segment("leather", (-0.18, 0.93), (-0.34, 0.42), 0.14)
    builder.segment("leather", (0.18, 0.93), (0.38, 0.48), 0.14)
    builder.ellipse("cinnabar", (0.16, 2.37), 0.085, 0.070, y=-0.040, depth=0.018, segments=20)
    builder.ellipse("perforation", (-0.10, 2.38), 0.075, 0.10, y=-0.044, depth=0.012, segments=20)
    builder.segment("cinnabar", (-0.30, 1.46), (0.30, 1.46), 0.085, y=-0.040, depth=0.018)
    for point in [(-0.18, 1.68), (0.0, 1.78), (0.18, 1.68), (-0.23, 1.28), (0.0, 1.18), (0.23, 1.28)]:
        builder.hole(*point, 0.024)
    for point in [(-0.30, 1.70), (-0.59, 1.48), (0.30, 1.70), (0.55, 1.47), (-0.18, 0.93), (0.18, 0.93)]:
        builder.joint(*point, 0.052)
    builder.control_rods(0.55, 1.47)


def add_beast(builder):
    builder.poly("leather", [(-0.36, 2.02), (0.30, 2.10), (0.48, 1.52), (0.30, 0.86), (0.0, 0.60), (-0.35, 0.88), (-0.48, 1.48)])
    builder.ellipse("leather", (0.03, 2.46), 0.25, 0.23, segments=30)
    builder.poly("leather", [(0.18, 2.50), (0.50, 2.43), (0.22, 2.30)])
    builder.poly("leather", [(-0.17, 2.62), (-0.42, 2.98), (-0.05, 2.70)])
    builder.poly("leather", [(0.17, 2.62), (0.44, 2.98), (0.05, 2.70)])
    builder.segment("leather", (-0.32, 1.88), (-0.67, 1.62), 0.135)
    builder.segment("leather", (-0.67, 1.62), (-0.80, 1.23), 0.115)
    builder.segment("leather", (0.34, 1.90), (0.68, 1.67), 0.135)
    builder.segment("leather", (0.68, 1.67), (0.86, 1.34), 0.115)
    builder.segment("leather", (-0.22, 0.82), (-0.39, 0.28), 0.15)
    builder.segment("leather", (0.20, 0.82), (0.42, 0.34), 0.15)
    builder.segment("leather", (-0.36, 1.34), (-0.76, 1.00), 0.10)
    builder.segment("leather", (-0.76, 1.00), (-0.92, 1.18), 0.08)
    builder.poly("cinnabar", [(-0.24, 1.82), (0.02, 2.00), (0.28, 1.82), (0.18, 1.22), (-0.02, 1.04), (-0.20, 1.24)], y=-0.040, depth=0.018)
    builder.poly("cinnabar", [(-0.15, 2.60), (0.04, 2.72), (0.22, 2.55), (0.05, 2.38)], y=-0.040, depth=0.018)
    builder.ellipse("bronze", (0.14, 2.50), 0.052, 0.052, y=-0.042, depth=0.016, segments=18)
    for point in [(-0.22, 1.73), (0.0, 1.86), (0.23, 1.68), (-0.26, 1.38), (0.0, 1.30), (0.25, 1.35), (-0.12, 0.98), (0.14, 0.98)]:
        builder.hole(*point, 0.023)
    for point in [(-0.32, 1.88), (-0.67, 1.62), (0.34, 1.90), (0.68, 1.67), (-0.22, 0.82), (0.20, 0.82)]:
        builder.joint(*point, 0.055)
    builder.control_rods(0.68, 1.67)


ROLE_BUILDERS = {
    "scholar": add_scholar,
    "dancer": add_dancer,
    "guardian": add_guardian,
    "clown": add_clown,
    "beast": add_beast,
}


def main():
    if not bpy.data.filepath:
        raise RuntimeError("Open the saved canonical compact-gallery .blend first")
    collection = bpy.data.collections.get(HERO_COLLECTION)
    if collection is None:
        raise RuntimeError(f"Missing {HERO_COLLECTION}")
    materials = ensure_materials()

    report = {"removed": 0, "created": [], "roles": {}}
    for display_order, (root_name, role, scale, wall_y) in enumerate(PUPPETS, 1):
        root = bpy.data.objects.get(root_name)
        if root is None or root.type != "EMPTY":
            raise RuntimeError(f"Missing puppet root {root_name}")
        if wall_y is not None:
            root.location.x = 14.25
            root.location.y = wall_y
            root.location.z = 1.18
        report["removed"] += len(remove_generated_parts(root))
        builder = PuppetBuilder(root, role, scale, collection, materials)
        ROLE_BUILDERS[role](builder)
        outputs = builder.finish()
        root["displayOrder"] = display_order - 3 if wall_y is not None else display_order
        report["created"].extend(obj.name for obj in outputs)
        report["roles"][root_name] = role

    bpy.context.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath)
    report["createdCount"] = len(report["created"])
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
