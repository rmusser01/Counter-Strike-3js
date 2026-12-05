"""Regenerate the distant player indices using a meshoptimizer shared library."""

import argparse
import ctypes
import json
import struct
from pathlib import Path


def read_accessor(gltf, binary, accessor_id):
    accessor = gltf["accessors"][accessor_id]
    view = gltf["bufferViews"][accessor["bufferView"]]
    component = {5121: "B", 5123: "H", 5125: "I", 5126: "f"}[accessor["componentType"]]
    width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[accessor["type"]]
    row = struct.Struct("<" + component * width)
    offset = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    stride = view.get("byteStride", row.size)
    return [row.unpack_from(binary, offset + i * stride) for i in range(accessor["count"])]


def generate(library):
    models = Path(__file__).resolve().parents[1] / "www/resources/model"
    source = (models / "player.glb").read_bytes()
    json_size = struct.unpack_from("<I", source, 12)[0]
    gltf = json.loads(source[20 : 20 + json_size])
    binary = memoryview(source)[28 + json_size :]

    uint, number, size = ctypes.c_uint32, ctypes.c_float, ctypes.c_size_t
    integers, floats = ctypes.POINTER(uint), ctypes.POINTER(number)
    simplify = ctypes.CDLL(library).meshopt_simplifyWithAttributes
    simplify.argtypes = [integers, integers, size, floats, size, size, floats, size,
                         floats, size, ctypes.c_void_p, size, number, uint, floats]
    simplify.restype = size
    weights = (number * 5)(0.12, 0.12, 0.12, 1, 1)
    rows = []
    for mesh in gltf["meshes"]:
        primitive, = mesh["primitives"]
        attrs = primitive["attributes"]
        positions = read_accessor(gltf, binary, attrs["POSITION"])
        normals = read_accessor(gltf, binary, attrs["NORMAL"])
        uvs = read_accessor(gltf, binary, attrs["TEXCOORD_0"])
        triangles = read_accessor(gltf, binary, primitive["indices"])
        indices = (uint * len(triangles))(*(row[0] for row in triangles))
        vertices = (number * (3 * len(positions)))(*(v for row in positions for v in row))
        attributes = (number * (5 * len(positions)))(*(v for n, uv in zip(normals, uvs) for v in (*n, *uv)))
        output = (uint * len(indices))()
        count = simplify(output, indices, len(indices), vertices, len(positions), 12,
                         attributes, 20, weights, 5, None, max(12, int(len(indices) * 0.14) // 3 * 3),
                         0.12, 0, None)
        rows.append("  " + json.dumps(mesh["name"]) + ": " + json.dumps(output[:count], separators=(",", ":")))
    (models / "player-lod.json").write_text("{\n" + ",\n".join(rows) + "\n}\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("library", help="Path to the meshoptimizer shared library")
    generate(parser.parse_args().library)
