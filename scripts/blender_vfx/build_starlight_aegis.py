"""星素学徒 · 星辉护壁 / 星苔灌注 (skill_starlight_aegis / skill_starmoss_infusion):
低魔清雅辅助防护风——月白淡青半透明薄纱星轨圆盾 + 10 粒温和上升的青碧星苔微光孢子。"""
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


def add_starlight_veil_dome(frame_end: int):
    bpy.ops.mesh.primitive_plane_add(size=1.0)
    dome = bpy.context.active_object
    dome.name = 'StarlightVeilDome'
    dome.rotation_euler = (math.radians(90.0), 0.0, 0.0)

    mat = bpy.data.materials.new('StarlightVeilMat')
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 1.9

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sub = nt.nodes.new('ShaderNodeVectorMath')
    sub.operation = 'SUBTRACT'
    sub.inputs[1].default_value = (0.5, 0.5, 0.0)
    nt.links.new(tc.outputs['UV'], sub.inputs[0])
    length = nt.nodes.new('ShaderNodeVectorMath')
    length.operation = 'LENGTH'
    nt.links.new(sub.outputs['Vector'], length.inputs[0])

    # Soft translucent fill + fine double concentric hairline astrolabe rims
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    rcr = ramp.color_ramp
    rcr.elements[0].position = 0.0
    rcr.elements[0].color = (0.12, 0.12, 0.12, 1)
    rcr.elements[1].position = 0.34
    rcr.elements[1].color = (0.28, 0.28, 0.28, 1)
    e2 = rcr.elements.new(0.415)
    e2.color = (0.85, 0.85, 0.85, 1)
    e3 = rcr.elements.new(0.44)
    e3.color = (1.0, 1.0, 1.0, 1)
    e4 = rcr.elements.new(0.475)
    e4.color = (0.0, 0.0, 0.0, 1)
    nt.links.new(length.outputs['Value'], ramp.inputs['Fac'])

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 7.0
    noise.inputs['Detail'].default_value = 3.0
    nt.links.new(tc.outputs['UV'], noise.inputs['Vector'])

    shimmer = nt.nodes.new('ShaderNodeMapRange')
    shimmer.inputs['From Min'].default_value = 0.25
    shimmer.inputs['From Max'].default_value = 0.85
    shimmer.inputs['To Min'].default_value = 0.55
    shimmer.inputs['To Max'].default_value = 1.0
    nt.links.new(noise.outputs['Fac'], shimmer.inputs['Value'])

    mod = nt.nodes.new('ShaderNodeMath')
    mod.operation = 'MULTIPLY'
    nt.links.new(ramp.outputs['Color'], mod.inputs[0])
    nt.links.new(shimmer.outputs['Result'], mod.inputs[1])

    fade_v = nt.nodes.new('ShaderNodeValue')
    alpha = nt.nodes.new('ShaderNodeMath')
    alpha.operation = 'MULTIPLY'
    alpha.use_clamp = True
    nt.links.new(mod.outputs['Value'], alpha.inputs[0])
    nt.links.new(fade_v.outputs['Value'], alpha.inputs[1])

    col = nt.nodes.new('ShaderNodeValToRGB')
    ccr = col.color_ramp
    ccr.elements[0].position = 0.15
    ccr.elements[0].color = (0.42, 0.78, 0.88, 1.0)
    ccr.elements[1].position = 0.82
    ccr.elements[1].color = (0.88, 0.97, 1.0, 1.0)
    nt.links.new(ramp.outputs['Color'], col.inputs['Fac'])
    nt.links.new(col.outputs['Color'], em.inputs['Color'])

    nt.links.new(alpha.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    dome.data.materials.append(mat)

    for f, sc, al in [(1, 1.15, 0.2), (3, 2.55, 0.88), (8, 2.85, 0.65), (12, 3.05, 0.2), (frame_end, 3.15, 0.0)]:
        dome.scale = (sc, sc, 1.0)
        dome.rotation_euler = (math.radians(90.0), f * 0.05, 0.0)
        dome.keyframe_insert('scale', frame=f)
        dome.keyframe_insert('rotation_euler', frame=f)
        fade_v.outputs['Value'].default_value = al
        fade_v.outputs['Value'].keyframe_insert('default_value', frame=f)


def add_starmoss_spores(frame_end: int):
    rng = random.Random(707)
    mat = bpy.data.materials.new('StarmossSporeMat')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (0.52, 0.92, 0.80, 1.0)
    em.inputs['Strength'].default_value = 2.2
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])

    for i in range(10):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rng.uniform(0.03, 0.055))
        sp = bpy.context.active_object
        sp.name = f'StarmossSpore_{i:02d}'
        sp.data.materials.append(mat)
        x0 = rng.uniform(-1.1, 1.1)
        z0 = rng.uniform(-1.1, 0.3)
        f0 = rng.randint(1, 4)
        f_mid = min(frame_end, f0 + 4)
        f_end = min(frame_end, f0 + rng.randint(8, 11))

        sp.location = (x0, -0.1, z0)
        sp.scale = (0.0, 0.0, 0.0)
        sp.keyframe_insert('location', frame=f0)
        sp.keyframe_insert('scale', frame=f0)

        sp.location = (x0 + rng.uniform(-0.18, 0.18), -0.1, z0 + rng.uniform(0.45, 0.85))
        sp.scale = (1.0, 1.0, 1.0)
        sp.keyframe_insert('location', frame=f_mid)
        sp.keyframe_insert('scale', frame=f_mid)

        sp.location = (x0 + rng.uniform(-0.28, 0.28), -0.1, z0 + rng.uniform(1.0, 1.55))
        sp.scale = (0.0, 0.0, 0.0)
        sp.keyframe_insert('location', frame=f_end)
        sp.keyframe_insert('scale', frame=f_end)


def main():
    frame_end = 14
    scene = reset_scene_for_vfx(
        frame_end=frame_end,
        res=512,
        ortho_scale=4.8,
        use_glare=True,
        glare_threshold=1.30,
        glare_strength=0.22,
        glare_size=0.40,
    )
    add_starlight_veil_dome(frame_end)
    add_starmoss_spores(frame_end)
    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_starlight_aegis.blend',
        ROOT / 'tmp_vfx_preview' / 'starlight_aegis',
    )


if __name__ == '__main__':
    main()
