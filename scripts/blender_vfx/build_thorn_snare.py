"""林地游侠 / 风行者 · 灰棘陷阵 / 古森绞杀阵 (skill_greythorn_snare / skill_ancient_bramble):
物理荒野领域风——黑褐灰木质倒刺荆棘藤蔓从地面交叉蹿起咬合 + 碎木灰尘与暗苍绿针刺。"""
import math
import random
import sys
from pathlib import Path
import bmesh
import bpy

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parents[1]
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from vfx_common import reset_scene_for_vfx, save_and_render


def setup_scene_lighting():
    # Directional matte earth-and-briar lighting (physical look, zero neon!)
    key_data = bpy.data.lights.new('BriarKeyLight', type='SUN')
    key_data.energy = 2.6
    key_data.color = (1.0, 0.94, 0.86)
    key = bpy.data.objects.new('BriarKeyLight', key_data)
    bpy.context.scene.collection.objects.link(key)
    key.rotation_euler = (math.radians(48), math.radians(14), math.radians(-30))

    rim_data = bpy.data.lights.new('BriarRimLight', type='AREA')
    rim_data.energy = 240.0
    rim_data.size = 4.0
    rim_data.color = (0.72, 0.86, 0.74)
    rim = bpy.data.objects.new('BriarRimLight', rim_data)
    bpy.context.scene.collection.objects.link(rim)
    rim.location = (-2.2, 3.0, 2.2)
    rim.rotation_euler = (math.radians(115), 0.0, math.radians(-30))


def build_briar_material(name: str, base_rgb, tip_rgb):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = 0.86

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])

    ramp = nt.nodes.new('ShaderNodeValToRGB')
    rcr = ramp.color_ramp
    rcr.elements[0].position = 0.15
    rcr.elements[0].color = (*base_rgb, 1.0)
    rcr.elements[1].position = 0.85
    rcr.elements[1].color = (*tip_rgb, 1.0)
    nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def create_curved_thorn_spine(name: str, x0: float, curve_x: float, height: float, radius: float, mat):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)

    bm = bmesh.new()
    segs = 14
    rings = []
    for i in range(segs + 1):
        t = i / segs
        px = x0 + math.sin(t * math.pi * 0.85) * curve_x
        pz = -1.35 + t * height
        py = math.cos(t * 2.4) * 0.12
        r = radius * (1.0 - t * 0.92)
        ring = []
        for s in range(5):
            a = (math.pi * 2.0 * s) / 5.0 + t * 0.9
            ring.append(bm.verts.new((px + math.cos(a) * r, py + math.sin(a) * r, pz)))
        rings.append(ring)

    for i in range(segs):
        for s in range(5):
            sn = (s + 1) % 5
            f = bm.faces.new((rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]))
            f.smooth = True
    tip = bm.verts.new((x0 + math.sin(math.pi * 0.85) * curve_x, 0.0, -1.35 + height + 0.10))
    for s in range(5):
        bm.faces.new((rings[-1][s], rings[-1][(s + 1) % 5], tip))

    bm.to_mesh(mesh)
    bm.free()
    # Pivot cleanly near ground (-1.35) by keeping world origin at 0 and scaling Z around origin
    return obj


def main():
    frame_end = 16
    scene = reset_scene_for_vfx(frame_end=frame_end, res=512, ortho_scale=4.8, use_glare=False)
    setup_scene_lighting()

    dark_wood = build_briar_material('DarkBriarWood', (0.16, 0.13, 0.11), (0.34, 0.36, 0.28))
    moss_briar = build_briar_material('MossBriarWood', (0.18, 0.22, 0.16), (0.42, 0.50, 0.34))

    rng = random.Random(606)
    configs = [
        (-1.25, 0.65, 2.35, 0.095, 1, dark_wood),
        (1.22, -0.68, 2.45, 0.095, 1, dark_wood),
        (-0.82, 0.85, 2.75, 0.085, 2, moss_briar),
        (0.84, -0.88, 2.70, 0.085, 2, moss_briar),
        (-0.32, 0.42, 2.15, 0.070, 3, dark_wood),
        (0.35, -0.45, 2.20, 0.070, 3, moss_briar),
        (-1.45, 0.35, 1.75, 0.065, 3, moss_briar),
        (1.42, -0.38, 1.80, 0.065, 3, dark_wood),
    ]

    for idx, (x0, cx, h, rad, delay, mat) in enumerate(configs):
        sp = create_curved_thorn_spine(f'ThornVine_{idx}', x0, cx, h, rad, mat)
        sp.location = (0.0, 0.0, -0.45)
        sp.scale = (1.0, 1.0, 0.02)
        sp.keyframe_insert('location', frame=delay)
        sp.keyframe_insert('scale', frame=delay)

        sp.location = (0.0, 0.0, 0.0)
        sp.scale = (1.0, 1.0, 1.06)
        sp.keyframe_insert('location', frame=delay + 3)
        sp.keyframe_insert('scale', frame=delay + 3)

        sp.location = (0.0, 0.0, 0.0)
        sp.scale = (1.0, 1.0, 0.96)
        sp.keyframe_insert('location', frame=delay + 7)
        sp.keyframe_insert('scale', frame=delay + 7)

        sp.location = (0.0, 0.0, -0.55)
        sp.scale = (0.4, 0.4, 0.01)
        sp.keyframe_insert('location', frame=frame_end)
        sp.keyframe_insert('scale', frame=frame_end)

    # 8 small flying dark thorn splinters
    for i in range(8):
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.045, depth=0.22)
        spl = bpy.context.active_object
        spl.name = f'ThornSplinter_{i}'
        spl.data.materials.append(moss_briar)
        sx0 = rng.uniform(-1.0, 1.0)
        spl.location = (sx0, -0.1, -1.1)
        spl.scale = (0.0, 0.0, 0.0)
        spl.keyframe_insert('location', frame=2)
        spl.keyframe_insert('scale', frame=2)

        spl.location = (sx0 * 1.15, -0.1, rng.uniform(-0.2, 0.7))
        spl.scale = (1.0, 1.0, 1.0)
        spl.rotation_euler = (rng.uniform(0, 4), rng.uniform(0, 4), rng.uniform(0, 4))
        spl.keyframe_insert('location', frame=6)
        spl.keyframe_insert('scale', frame=6)
        spl.keyframe_insert('rotation_euler', frame=6)

        spl.location = (sx0 * 1.3, -0.1, -1.25)
        spl.scale = (0.0, 0.0, 0.0)
        spl.keyframe_insert('location', frame=min(frame_end, 13))
        spl.keyframe_insert('scale', frame=min(frame_end, 13))

    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_thorn_snare.blend',
        ROOT / 'tmp_vfx_preview' / 'thorn_snare',
    )


if __name__ == '__main__':
    main()
