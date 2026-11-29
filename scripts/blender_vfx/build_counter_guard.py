"""见习剑士 / 重装破阵骑士 · 迎击架势 / 圣盾壁垒 (skill_counter_stance / skill_aegis_bulwark):
克制物理防御风——无魔法霓虹大光球，由两道前后错落、古铁银色半透明鸢盾棱线弧墙 + 6 颗短促钝铁格挡火花构成。"""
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

from vfx_common import configure_blended_material, reset_scene_for_vfx, save_and_render


def create_kite_shield_frame(name: str, scale: float, thickness: float):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)

    # Classic medieval heater/kite shield contour points (XZ plane)
    pts = [
        (0.0, 1.05),
        (0.68, 0.90),
        (0.76, 0.22),
        (0.46, -0.52),
        (0.0, -1.08),
        (-0.46, -0.52),
        (-0.76, 0.22),
        (-0.68, 0.90),
    ]
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    outer = []
    inner = []
    for px, pz in pts:
        outer.append(bm.verts.new((px * scale, 0.0, pz * scale)))
        inner.append(bm.verts.new((px * (scale - thickness), 0.0, pz * (scale - thickness))))

    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((outer[i], outer[j], inner[j], inner[i]))
        for k, loop in enumerate(f.loops):
            loop[uv_layer].uv = ((i + (1 if k in (1, 2) else 0)) / n, 1.0 if k < 2 else 0.0)

    bm.to_mesh(mesh)
    bm.free()
    return obj


def build_iron_ward_mat(name: str, base_color, rim_color, strength: float, fade_keys: list[tuple[int, float]]):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = strength

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])

    # Soft beveled shield rim profile along V (0..1)
    vr = nt.nodes.new('ShaderNodeValToRGB')
    vcr = vr.color_ramp
    vcr.elements[0].position = 0.0
    vcr.elements[0].color = (0.08, 0.08, 0.08, 1)
    vcr.elements[1].position = 0.55
    vcr.elements[1].color = (0.65, 0.65, 0.65, 1)
    e2 = vcr.elements.new(0.88)
    e2.color = (1.0, 1.0, 1.0, 1)
    e3 = vcr.elements.new(1.0)
    e3.color = (0.0, 0.0, 0.0, 1)
    nt.links.new(sep.outputs['Y'], vr.inputs['Fac'])

    col = nt.nodes.new('ShaderNodeValToRGB')
    ccr = col.color_ramp
    ccr.elements[0].position = 0.2
    ccr.elements[0].color = base_color
    ccr.elements[1].position = 0.88
    ccr.elements[1].color = rim_color
    nt.links.new(vr.outputs['Color'], col.inputs['Fac'])
    nt.links.new(col.outputs['Color'], em.inputs['Color'])

    fade_val = nt.nodes.new('ShaderNodeValue')
    alpha = nt.nodes.new('ShaderNodeMath')
    alpha.operation = 'MULTIPLY'
    alpha.use_clamp = True
    nt.links.new(vr.outputs['Color'], alpha.inputs[0])
    nt.links.new(fade_val.outputs['Value'], alpha.inputs[1])

    nt.links.new(alpha.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])

    for f, a in fade_keys:
        fade_val.outputs['Value'].default_value = a
        fade_val.outputs['Value'].keyframe_insert('default_value', frame=f)
    return mat


def add_deflect_sparks(frame_end: int):
    rng = random.Random(404)
    mat = bpy.data.materials.new('IronDeflectSparkMat')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (1.0, 0.88, 0.64, 1.0)
    em.inputs['Strength'].default_value = 2.4
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])

    for i in range(6):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.03)
        sp = bpy.context.active_object
        sp.name = f'GuardSpark_{i}'
        sp.data.materials.append(mat)
        ang = math.radians(rng.uniform(-75.0, 75.0))
        spd = rng.uniform(0.75, 1.45)
        sp.rotation_euler = (0.0, -ang, 0.0)
        x0, z0 = rng.uniform(-0.22, 0.22), rng.uniform(-0.15, 0.35)

        sp.location = (x0, -0.15, z0)
        sp.scale = (0.0, 0.0, 0.0)
        sp.keyframe_insert('location', frame=2)
        sp.keyframe_insert('scale', frame=2)

        sp.scale = (2.4, 0.35, 0.35)
        sp.keyframe_insert('scale', frame=3)

        fe = min(frame_end, rng.randint(7, 10))
        sp.location = (x0 + math.cos(ang) * spd, -0.15, z0 + math.sin(ang) * spd - 0.25)
        sp.scale = (0.0, 0.0, 0.0)
        sp.keyframe_insert('location', frame=fe)
        sp.keyframe_insert('scale', frame=fe)


def main():
    frame_end = 14
    scene = reset_scene_for_vfx(frame_end=frame_end, res=512, ortho_scale=4.8, use_glare=False)

    # Outer dull steel shield contour
    outer = create_kite_shield_frame('IronGuard_Outer', scale=1.55, thickness=0.20)
    outer.data.materials.append(build_iron_ward_mat(
        'OuterWardMat',
        base_color=(0.42, 0.50, 0.58, 1.0),
        rim_color=(0.86, 0.90, 0.94, 1.0),
        strength=1.55,
        fade_keys=[(1, 0.15), (3, 0.88), (7, 0.65), (12, 0.12), (frame_end, 0.0)],
    ))
    for f, sc in [(1, 0.55), (3, 0.96), (8, 1.12), (frame_end, 1.22)]:
        outer.scale = (sc, 1.0, sc)
        outer.keyframe_insert('scale', frame=f)

    # Inner tarnished champagne-brass brace line
    inner = create_kite_shield_frame('IronGuard_Inner', scale=1.08, thickness=0.14)
    inner.location = (0.0, -0.05, 0.0)
    inner.data.materials.append(build_iron_ward_mat(
        'InnerWardMat',
        base_color=(0.62, 0.54, 0.36, 1.0),
        rim_color=(0.94, 0.88, 0.70, 1.0),
        strength=1.45,
        fade_keys=[(1, 0.0), (2, 0.72), (5, 0.82), (10, 0.22), (frame_end, 0.0)],
    ))
    for f, sc in [(1, 0.72), (4, 1.0), (10, 1.08), (frame_end, 1.12)]:
        inner.scale = (sc, 1.0, sc)
        inner.keyframe_insert('scale', frame=f)

    add_deflect_sparks(frame_end)

    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_counter_guard.blend',
        ROOT / 'tmp_vfx_preview' / 'counter_guard',
    )


if __name__ == '__main__':
    main()
