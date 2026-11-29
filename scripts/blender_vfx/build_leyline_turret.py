"""魔导工匠 (Leyline Artificer) · 星枢魔导炮台 / 过载星爆 (skill_leyline_turret / skill_overload_nova):
古代锻炉秘术 + 精密星铁构装——旋转的古铜机械齿轮星轨圆环 + 聚焦琥珀/湛蓝魔导脉冲齐射。"""
import math
import sys
from pathlib import Path
import bmesh
import bpy

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parents[1]
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from vfx_common import configure_blended_material, reset_scene_for_vfx, save_and_render


def create_brass_gear_ring(name: str, inner_r: float, outer_r: float, teeth: int = 12):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    segs = teeth * 4
    inner_v = []
    outer_v = []
    for i in range(segs):
        ang = (math.pi * 2.0 * i) / segs
        is_tooth = (i % 4) in (0, 1)
        r_out = outer_r + (0.14 if is_tooth else 0.0)
        inner_v.append(bm.verts.new((math.cos(ang) * inner_r, 0.0, math.sin(ang) * inner_r)))
        outer_v.append(bm.verts.new((math.cos(ang) * r_out, 0.0, math.sin(ang) * r_out)))
    for i in range(segs):
        inext = (i + 1) % segs
        bm.faces.new((inner_v[i], outer_v[i], outer_v[inext], inner_v[inext]))
    bm.to_mesh(mesh)
    bm.free()
    return obj


def main():
    frame_end = 14
    scene = reset_scene_for_vfx(
        frame_end=frame_end,
        res=512,
        ortho_scale=4.8,
        use_glare=True,
        glare_threshold=1.25,
        glare_strength=0.24,
        glare_size=0.40,
    )

    # Rotating antique-brass clockwork gear ring (refined thin bezel)
    gear = create_brass_gear_ring('ArtificerGear', inner_r=0.98, outer_r=1.08, teeth=12)
    gmat = bpy.data.materials.new('BrassGearMat')
    gmat.use_nodes = True
    configure_blended_material(gmat)
    nt = gmat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.86, 0.66, 0.34, 1.0)
    em.inputs['Strength'].default_value = 1.65
    gv = nt.nodes.new('ShaderNodeValue')
    nt.links.new(gv.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    gear.data.materials.append(gmat)

    for f, sc, rot, al in [(1, 0.55, 0.0, 0.72), (4, 1.08, 0.45, 0.90), (9, 1.18, 0.85, 0.40), (frame_end, 1.25, 1.1, 0.0)]:
        gear.scale = (sc, 1.0, sc)
        gear.rotation_euler = (0.0, rot, 0.0)
        gear.keyframe_insert('scale', frame=f)
        gear.keyframe_insert('rotation_euler', frame=f)
        gv.outputs['Value'].default_value = al
        gv.outputs['Value'].keyframe_insert('default_value', frame=f)

    # Compact crisp sapphire-amber discharge core flash (NO bloated white sphere!)
    bpy.ops.mesh.primitive_plane_add(size=1.35)
    burst = bpy.context.active_object
    burst.name = 'ArtificerDischarge'
    burst.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    burst.location = (0.0, -0.08, 0.0)

    bmat = bpy.data.materials.new('ArtificerDischargeMat')
    bmat.use_nodes = True
    configure_blended_material(bmat)
    bnt = bmat.node_tree
    bnt.nodes.clear()
    bout = bnt.nodes.new('ShaderNodeOutputMaterial')
    bmix = bnt.nodes.new('ShaderNodeMixShader')
    btr = bnt.nodes.new('ShaderNodeBsdfTransparent')
    bem = bnt.nodes.new('ShaderNodeEmission')
    bem.inputs['Strength'].default_value = 2.4

    tc = bnt.nodes.new('ShaderNodeTexCoord')
    sub = bnt.nodes.new('ShaderNodeVectorMath')
    sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = (0.5, 0.5, 0.0)
    bnt.links.new(tc.outputs['UV'], sub.inputs[0])
    ln = bnt.nodes.new('ShaderNodeVectorMath')
    ln.operation = 'LENGTH'
    bnt.links.new(sub.outputs['Vector'], ln.inputs[0])

    rad = bnt.nodes.new('ShaderNodeValToRGB')
    rcr = rad.color_ramp
    rcr.elements[0].position = 0.0
    rcr.elements[0].color = (1.0, 1.0, 1.0, 1)
    rcr.elements[1].position = 0.12
    rcr.elements[1].color = (0.35, 0.35, 0.35, 1)
    e2 = rcr.elements.new(0.42)
    e2.color = (0.0, 0.0, 0.0, 1)
    bnt.links.new(ln.outputs['Value'], rad.inputs['Fac'])

    col = bnt.nodes.new('ShaderNodeValToRGB')
    ccr = col.color_ramp
    ccr.elements[0].position = 0.1
    ccr.elements[0].color = (0.46, 0.78, 1.0, 1.0)
    ccr.elements[1].position = 0.78
    ccr.elements[1].color = (1.0, 0.92, 0.72, 1.0)
    bnt.links.new(rad.outputs['Color'], col.inputs['Fac'])
    bnt.links.new(col.outputs['Color'], bem.inputs['Color'])

    bv = bnt.nodes.new('ShaderNodeValue')
    al = bnt.nodes.new('ShaderNodeMath')
    al.operation = 'MULTIPLY'
    bnt.links.new(rad.outputs['Color'], al.inputs[0])
    bnt.links.new(bv.outputs['Value'], al.inputs[1])

    bnt.links.new(al.outputs['Value'], bmix.inputs['Fac'])
    bnt.links.new(btr.outputs['BSDF'], bmix.inputs[1])
    bnt.links.new(bem.outputs['Emission'], bmix.inputs[2])
    bnt.links.new(bmix.outputs['Shader'], bout.inputs['Surface'])
    burst.data.materials.append(bmat)

    for f, sc, a in [(1, 0.35, 0.25), (3, 1.05, 0.95), (6, 1.25, 0.50), (10, 1.35, 0.0), (frame_end, 1.4, 0.0)]:
        burst.scale = (sc, sc, 1.0)
        burst.keyframe_insert('scale', frame=f)
        bv.outputs['Value'].default_value = a
        bv.outputs['Value'].keyframe_insert('default_value', frame=f)

    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_leyline_turret.blend',
        ROOT / 'tmp_vfx_preview' / 'leyline_turret',
    )


if __name__ == '__main__':
    main()
