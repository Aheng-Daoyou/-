"""重装破阵骑士 (Vanguard Knight) · 铁壁突进 (skill_ironwall_charge):
厚重赤铁巨盾正面冲撞爆发的真实破甲震撼——古铜铁色半弧盾击波 + 哑光深灰尘爆 + 重石碎屑崩飞，无魔幻激光/霓虹。"""
import math
import random
import sys
from pathlib import Path
import bpy

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parents[1]
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from vfx_common import configure_blended_material, reset_scene_for_vfx, save_and_render


def setup_rock_lighting():
    key_data = bpy.data.lights.new('RamKeyLight', type='SUN')
    key_data.energy = 2.8
    key_data.color = (1.0, 0.94, 0.86)
    key = bpy.data.objects.new('RamKeyLight', key_data)
    bpy.context.scene.collection.objects.link(key)
    key.rotation_euler = (math.radians(46), math.radians(15), math.radians(-30))


def add_shield_ram_shockwave(frame_end: int):
    # Vertical heavy forward-thrust kinetic compression wave
    bpy.ops.mesh.primitive_plane_add(size=1.0)
    wave = bpy.context.active_object
    wave.name = 'IronwallWave'
    wave.rotation_euler = (math.radians(90.0), 0.0, math.radians(-12.0))
    wave.location = (0.1, 0.05, 0.0)

    mat = bpy.data.materials.new('IronwallWaveMat')
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 1.65

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sub = nt.nodes.new('ShaderNodeVectorMath')
    sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = (0.5, 0.5, 0.0)
    nt.links.new(tc.outputs['UV'], sub.inputs[0])
    length = nt.nodes.new('ShaderNodeVectorMath')
    length.operation = 'LENGTH'
    nt.links.new(sub.outputs['Vector'], length.inputs[0])

    # Thick forward crescent arc
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    rcr = ramp.color_ramp
    rcr.elements[0].position = 0.28
    rcr.elements[0].color = (0, 0, 0, 1)
    rcr.elements[1].position = 0.39
    rcr.elements[1].color = (0.95, 0.95, 0.95, 1)
    e2 = rcr.elements.new(0.48)
    e2.color = (0, 0, 0, 1)
    nt.links.new(length.outputs['Value'], ramp.inputs['Fac'])

    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(sub.outputs['Vector'], sep.inputs['Vector'])
    # Keep right-facing half-arc to represent heavy shield impact wall
    right_mask = nt.nodes.new('ShaderNodeMapRange')
    right_mask.inputs['From Min'].default_value = -0.15
    right_mask.inputs['From Max'].default_value = 0.12
    nt.links.new(sep.outputs['X'], right_mask.inputs['Value'])

    m1 = nt.nodes.new('ShaderNodeMath')
    m1.operation = 'MULTIPLY'
    nt.links.new(ramp.outputs['Color'], m1.inputs[0])
    nt.links.new(right_mask.outputs['Result'], m1.inputs[1])

    fade_v = nt.nodes.new('ShaderNodeValue')
    alpha = nt.nodes.new('ShaderNodeMath')
    alpha.operation = 'MULTIPLY'
    alpha.use_clamp = True
    nt.links.new(m1.outputs['Value'], alpha.inputs[0])
    nt.links.new(fade_v.outputs['Value'], alpha.inputs[1])

    col = nt.nodes.new('ShaderNodeValToRGB')
    ccr = col.color_ramp
    ccr.elements[0].position = 0.15
    ccr.elements[0].color = (0.66, 0.56, 0.40, 1.0)
    ccr.elements[1].position = 0.85
    ccr.elements[1].color = (0.95, 0.88, 0.74, 1.0)
    nt.links.new(m1.outputs['Value'], col.inputs['Fac'])
    nt.links.new(col.outputs['Color'], em.inputs['Color'])

    nt.links.new(alpha.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    wave.data.materials.append(mat)

    for f, sx, sy, al in [(1, 1.0, 1.4, 0.75), (3, 2.2, 3.0, 0.92), (7, 2.9, 3.5, 0.35), (11, 3.2, 3.7, 0.0), (frame_end, 3.3, 3.8, 0.0)]:
        wave.scale = (sx, sy, 1.0)
        wave.keyframe_insert('scale', frame=f)
        fade_v.outputs['Value'].default_value = al
        fade_v.outputs['Value'].keyframe_insert('default_value', frame=f)


def add_ram_dust_and_stones(frame_end: int):
    # Warm earthy dust burst
    bpy.ops.mesh.primitive_plane_add(size=3.4)
    dust = bpy.context.active_object
    dust.name = 'IronwallDust'
    dust.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    dust.location = (0.0, 0.25, 0.0)

    dmat = bpy.data.materials.new('RamDustMat')
    dmat.use_nodes = True
    configure_blended_material(dmat)
    nt = dmat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.52, 0.44, 0.36, 1.0)
    em.inputs['Strength'].default_value = 0.72

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sub = nt.nodes.new('ShaderNodeVectorMath')
    sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = (0.5, 0.5, 0.0)
    nt.links.new(tc.outputs['UV'], sub.inputs[0])
    ln = nt.nodes.new('ShaderNodeVectorMath')
    ln.operation = 'LENGTH'
    nt.links.new(sub.outputs['Vector'], ln.inputs[0])

    rad = nt.nodes.new('ShaderNodeMapRange')
    rad.inputs['From Min'].default_value = 0.08
    rad.inputs['From Max'].default_value = 0.48
    rad.inputs['To Min'].default_value = 1.0
    rad.inputs['To Max'].default_value = 0.0
    nt.links.new(ln.outputs['Value'], rad.inputs['Value'])

    fade_v = nt.nodes.new('ShaderNodeValue')
    al = nt.nodes.new('ShaderNodeMath')
    al.operation = 'MULTIPLY'
    nt.links.new(rad.outputs['Result'], al.inputs[0])
    nt.links.new(fade_v.outputs['Value'], al.inputs[1])

    nt.links.new(al.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    dust.data.materials.append(dmat)

    for f, sc, av in [(1, 0.35, 0.25), (4, 0.95, 0.65), (9, 1.35, 0.28), (frame_end, 1.55, 0.0)]:
        dust.scale = (sc, sc, 1.0)
        dust.keyframe_insert('scale', frame=f)
        fade_v.outputs['Value'].default_value = av
        fade_v.outputs['Value'].keyframe_insert('default_value', frame=f)

    # Matte rock chunks blasted forward
    rmat = bpy.data.materials.new('RamStoneMat')
    rmat.use_nodes = True
    rnt = rmat.node_tree
    rnt.nodes.clear()
    rout = rnt.nodes.new('ShaderNodeOutputMaterial')
    rbsdf = rnt.nodes.new('ShaderNodeBsdfPrincipled')
    rbsdf.inputs['Base Color'].default_value = (0.34, 0.26, 0.22, 1.0)
    rbsdf.inputs['Roughness'].default_value = 0.88
    rnt.links.new(rbsdf.outputs['BSDF'], rout.inputs['Surface'])

    rng = random.Random(909)
    for i in range(10):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rng.uniform(0.08, 0.14))
        st = bpy.context.active_object
        st.name = f'RamStone_{i:02d}'
        st.data.materials.append(rmat)
        ang = math.radians(rng.uniform(-60, 60))
        spd = rng.uniform(1.0, 2.0)
        st.location = (0.0, -0.15, 0.0)
        st.scale = (0.9, 0.8, 0.65)
        st.keyframe_insert('location', frame=1)
        st.keyframe_insert('scale', frame=1)

        st.location = (math.cos(ang) * spd * 0.55, -0.15, math.sin(ang) * spd * 0.55 + 0.15)
        st.rotation_euler = (rng.uniform(0, 3), rng.uniform(0, 3), rng.uniform(0, 3))
        st.keyframe_insert('location', frame=6)
        st.keyframe_insert('rotation_euler', frame=6)

        st.location = (math.cos(ang) * spd, -0.15, math.sin(ang) * spd - 0.7)
        st.scale = (0.0, 0.0, 0.0)
        st.keyframe_insert('location', frame=min(frame_end, rng.randint(12, 15)))
        st.keyframe_insert('scale', frame=min(frame_end, rng.randint(12, 15)))


def main():
    frame_end = 15
    scene = reset_scene_for_vfx(frame_end=frame_end, res=512, ortho_scale=4.8, use_glare=False)
    setup_rock_lighting()
    add_shield_ram_shockwave(frame_end)
    add_ram_dust_and_stones(frame_end)
    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_ironwall_charge.blend',
        ROOT / 'tmp_vfx_preview' / 'ironwall_charge',
    )


if __name__ == '__main__':
    main()
