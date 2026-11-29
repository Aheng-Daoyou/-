"""见习剑士 (Squire) · 斜斩 (skill_diagonal_slash):
克制写实的冷钢斜切刃风——无魔法火焰、无巨型星芒、无过度泛光。
表现：一道干脆利落的斜向下冷银刃痕 + 淡灰风尘拖尾 + 5 颗细碎铁火星。"""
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


def create_diagonal_blade_ribbon(name: str):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    u_steps = 48
    v_steps = 6

    # Centered natural sword-swing arc from upper-left to lower-right (not a full anime circle!)
    verts_grid = []
    for i in range(u_steps + 1):
        u = i / u_steps
        # Gentle curve dead-centered on impact (0, 0): p0=(-1.72, 1.48) -> ctrl=(0.02, 0.14) -> p1=(1.70, -1.48)
        inv = 1.0 - u
        cx = inv * inv * (-1.72) + 2.0 * inv * u * 0.02 + u * u * 1.70
        cz = inv * inv * 1.48 + 2.0 * inv * u * 0.14 + u * u * (-1.48)
        # Tangent -> Normal
        tx = 2.0 * inv * (0.02 - (-1.72)) + 2.0 * u * (1.70 - 0.02)
        tz = 2.0 * inv * (0.14 - 1.48) + 2.0 * u * (-1.48 - 0.14)
        tlen = max(1e-5, math.hypot(tx, tz))
        nx, nz = -tz / tlen, tx / tlen

        # Razor-sharp tips, restrained blade-wind thickness (max 0.50)
        taper = math.pow(math.sin(u * math.pi), 0.80)
        w = 0.50 * taper
        row = []
        for j in range(v_steps + 1):
            v = j / v_steps
            off = (v - 0.5) * w
            row.append(bm.verts.new((cx + nx * off, 0.0, cz + nz * off)))
        verts_grid.append(row)

    for i in range(u_steps):
        for j in range(v_steps):
            f = bm.faces.new((
                verts_grid[i][j],
                verts_grid[i + 1][j],
                verts_grid[i + 1][j + 1],
                verts_grid[i][j + 1],
            ))
            f.smooth = True
            uvs = [
                (i / u_steps, j / v_steps),
                ((i + 1) / u_steps, j / v_steps),
                ((i + 1) / u_steps, (j + 1) / v_steps),
                (i / u_steps, (j + 1) / v_steps),
            ]
            for loop, uv in zip(f.loops, uvs):
                loop[uv_layer].uv = uv

    bm.to_mesh(mesh)
    bm.free()
    return obj


def build_steel_slash_material(frame_end: int):
    mat = bpy.data.materials.new('SquireSteelSlashMat')
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    mix = nt.nodes.new('ShaderNodeMixShader')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = 1.65  # Restrained natural steel glint

    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['UV'], sep.inputs['Vector'])

    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (2.2, 14.0, 1.0)
    nt.links.new(tc.outputs['UV'], mapping.inputs['Vector'])

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 4.0
    noise.inputs['Detail'].default_value = 6.0
    noise.inputs['Roughness'].default_value = 0.62
    nt.links.new(mapping.outputs['Vector'], noise.inputs['Vector'])

    head_val = nt.nodes.new('ShaderNodeValue')
    tail_val = nt.nodes.new('ShaderNodeValue')
    fade_val = nt.nodes.new('ShaderNodeValue')

    n_off = nt.nodes.new('ShaderNodeMath')
    n_off.operation = 'MULTIPLY'
    n_off.inputs[1].default_value = 0.14
    nt.links.new(noise.outputs['Fac'], n_off.inputs[0])

    u_noisy = nt.nodes.new('ShaderNodeMath')
    u_noisy.operation = 'ADD'
    nt.links.new(sep.outputs['X'], u_noisy.inputs[0])
    nt.links.new(n_off.outputs['Value'], u_noisy.inputs[1])

    head_sub = nt.nodes.new('ShaderNodeMath')
    head_sub.operation = 'SUBTRACT'
    nt.links.new(head_val.outputs['Value'], head_sub.inputs[0])
    nt.links.new(u_noisy.outputs['Value'], head_sub.inputs[1])
    head_map = nt.nodes.new('ShaderNodeMapRange')
    head_map.inputs['From Min'].default_value = -0.02
    head_map.inputs['From Max'].default_value = 0.12
    nt.links.new(head_sub.outputs['Value'], head_map.inputs['Value'])

    tail_sub = nt.nodes.new('ShaderNodeMath')
    tail_sub.operation = 'SUBTRACT'
    nt.links.new(u_noisy.outputs['Value'], tail_sub.inputs[0])
    nt.links.new(tail_val.outputs['Value'], tail_sub.inputs[1])
    tail_map = nt.nodes.new('ShaderNodeMapRange')
    tail_map.inputs['From Min'].default_value = 0.0
    tail_map.inputs['From Max'].default_value = 0.28
    nt.links.new(tail_sub.outputs['Value'], tail_map.inputs['Value'])

    # Crisp leading steel edge (v ~ 0.72), soft smoky trailing air wake (v 0.0..0.65)
    v_ramp = nt.nodes.new('ShaderNodeValToRGB')
    vcr = v_ramp.color_ramp
    vcr.elements[0].position = 0.0
    vcr.elements[0].color = (0, 0, 0, 1)
    vcr.elements[1].position = 0.68
    vcr.elements[1].color = (0.45, 0.45, 0.45, 1)
    e2 = vcr.elements.new(0.86)
    e2.color = (1.0, 1.0, 1.0, 1)
    e3 = vcr.elements.new(1.0)
    e3.color = (0, 0, 0, 1)
    nt.links.new(sep.outputs['Y'], v_ramp.inputs['Fac'])

    m1 = nt.nodes.new('ShaderNodeMath')
    m1.operation = 'MULTIPLY'
    nt.links.new(head_map.outputs['Result'], m1.inputs[0])
    nt.links.new(tail_map.outputs['Result'], m1.inputs[1])

    m2 = nt.nodes.new('ShaderNodeMath')
    m2.operation = 'MULTIPLY'
    nt.links.new(m1.outputs['Value'], m2.inputs[0])
    nt.links.new(v_ramp.outputs['Color'], m2.inputs[1])

    alpha_mul = nt.nodes.new('ShaderNodeMath')
    alpha_mul.operation = 'MULTIPLY'
    alpha_mul.use_clamp = True
    nt.links.new(m2.outputs['Value'], alpha_mul.inputs[0])
    nt.links.new(fade_val.outputs['Value'], alpha_mul.inputs[1])

    # Cold forged steel & pale dusty wind palette (NO gold fire!)
    c_ramp = nt.nodes.new('ShaderNodeValToRGB')
    ccr = c_ramp.color_ramp
    ccr.elements[0].position = 0.10
    ccr.elements[0].color = (0.52, 0.56, 0.62, 1.0)   # cool iron-grey air wake
    ccr.elements[1].position = 0.58
    ccr.elements[1].color = (0.82, 0.85, 0.88, 1.0)   # brushed steel silver
    ce2 = ccr.elements.new(0.88)
    ce2.color = (0.98, 0.99, 1.00, 1.0)               # crisp razor glint
    nt.links.new(m2.outputs['Value'], c_ramp.inputs['Fac'])
    nt.links.new(c_ramp.outputs['Color'], em.inputs['Color'])

    nt.links.new(alpha_mul.outputs['Value'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])

    # Fast crisp 12-frame physical swing filling frames 1..10 cleanly
    for f, h_v, t_v, a_v in [
        (1, 0.30, -0.05, 0.72),
        (3, 0.88, 0.04, 1.00),
        (5, 1.12, 0.26, 0.90),
        (8, 1.18, 0.66, 0.48),
        (10, 1.22, 0.98, 0.16),
        (frame_end, 1.25, 1.22, 0.0),
    ]:
        head_val.outputs['Value'].default_value = h_v
        head_val.outputs['Value'].keyframe_insert('default_value', frame=f)
        tail_val.outputs['Value'].default_value = t_v
        tail_val.outputs['Value'].keyframe_insert('default_value', frame=f)
        fade_val.outputs['Value'].default_value = a_v
        fade_val.outputs['Value'].keyframe_insert('default_value', frame=f)

    return mat


def add_subtle_steel_sparks(frame_end: int):
    rng = random.Random(101)
    mat = bpy.data.materials.new('SubtleIronSparkMat')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (1.0, 0.82, 0.54, 1.0)
    em.inputs['Strength'].default_value = 2.6
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])

    # Only 7 small realistic sparks flicking off contact point
    for i in range(7):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.032)
        sp = bpy.context.active_object
        sp.name = f'IronSpark_{i}'
        sp.data.materials.append(mat)
        ang = math.radians(-55.0 + rng.uniform(-45.0, 45.0))
        spd = rng.uniform(0.9, 1.9)
        vx, vz = math.cos(ang) * spd, math.sin(ang) * spd
        sp.rotation_euler = (0.0, -ang, 0.0)
        x0, z0 = rng.uniform(-0.18, 0.25), rng.uniform(-0.15, 0.25)

        sp.location = (x0, -0.1, z0)
        sp.scale = (0.0, 0.0, 0.0)
        sp.keyframe_insert('location', frame=2)
        sp.keyframe_insert('scale', frame=2)

        sp.scale = (rng.uniform(2.0, 3.2), 0.35, 0.35)
        sp.keyframe_insert('scale', frame=3)

        f_end = min(frame_end, rng.randint(7, 10))
        sp.location = (x0 + vx, -0.1, z0 + vz - 0.32)
        sp.scale = (0.0, 0.0, 0.0)
        sp.keyframe_insert('location', frame=f_end)
        sp.keyframe_insert('scale', frame=f_end)


def main():
    frame_end = 12
    # Pure physical blade: NO neon glare!
    scene = reset_scene_for_vfx(frame_end=frame_end, res=512, ortho_scale=4.8, use_glare=False)
    blade = create_diagonal_blade_ribbon('SquireSlash_Main')
    blade.data.materials.append(build_steel_slash_material(frame_end))
    add_subtle_steel_sparks(frame_end)
    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_squire_slash.blend',
        ROOT / 'tmp_vfx_preview' / 'squire_slash',
    )


if __name__ == '__main__':
    main()
