"""Run from Blender's Text Editor. Convert the export with cli/generateMap.mjs."""

from pathlib import Path

import bpy

output_path = Path.home() / "Desktop" / "csf-map-data.txt"


def coordinates(point):
    return ",".join(str(round(n)) for n in point)


lines = []
for category in (obj for obj in bpy.context.scene.objects if not obj.parent):
    lines.append("G" + category.name)
    if category.name == "Spawn":
        for group in category.children:
            lines.append("C" + group.name)
            for obj in group.children:
                lines.append("A" + coordinates(obj.matrix_world.translation))
    elif category.name in ("Store", "Plant"):
        lines.append("C" + category.name)
        for obj in category.children:
            vertices = [obj.matrix_world @ vertex.co for vertex in obj.data.vertices]
            bottom = min(round(point.z) for point in vertices)
            footprint = sorted({coordinates(point) for point in vertices if round(point.z) == bottom})
            # The importer accepts the original name|height convention for flat zone meshes.
            name = obj.name
            if "|" not in name:
                height = max(round(point.z) for point in vertices) - bottom
                if height <= 0:
                    raise ValueError(f"{name} needs a volume height or a name ending in |height")
                name += f"|{height}"
            lines.append("B" + name + "#" + "|".join(footprint))
    elif category.name == "Map":
        for group in category.children:
            lines.append("C" + group.name)
            for obj in group.children:
                lines.append("O" + obj.name)
                for polygon in obj.data.polygons:
                    points = [obj.matrix_world @ obj.data.vertices[i].co for i in polygon.vertices]
                    lines.append("P" + "|".join(coordinates(point) for point in points))

output_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"Map data exported to {output_path}")
