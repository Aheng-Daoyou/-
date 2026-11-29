"""Blender 5.3 generator: Painterly Golden-Crimson Crescent Slash VFX (16 transparent frames)."""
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

from vfx_common import (
    build_feathered_star_material,
    configure_blended_material,
    reset_scene_for_vfx,
    save_and_render,
)


def create_crescent_mesh(name: str, radius: float, max_width: float, arc_deg: float, start_deg: float, tilt_deg: float):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    u_steps = 56
    v_steps = 8

    verts_grid = []
    for i in range(u_steps + 1):
        u = i / u_steps
        ang = math.radians(start_deg + arc_deg * u)
        # Smooth needle taper at both tips, full sweeping belly at center-head
        taper = math.pow(math.sin(u * math.pi), 0.72)
        w = max_width * (0.04 + 0.96 * taper)
        # Slight dynamic radius spiral outward for energetic swing
        r_mid = radius * (0.90 + 0.16 * u)
        row = []
        for j in range(v_steps + 1):
            v = j / v_steps
            r = r_mid + (v - 0.5) * w
            x = math.cos(ang) * r
            z = math.sin(ang) * r
            # Subtle 3D ribbon arch in Y
            y = math.sin(u * math.pi) * 0.25 * (v - 0.5)
            row.append(bm.verts.new((x, y, z)))
        verts_grid.append(row)

    for i in range(u_steps):
        for j in range(v_steps):
            v00 = verts_grid[i][j]
            v10 = verts_grid[i + 1][j]
            v11 = verts_grid[i + 1][j + 1]
            v01 = verts_grid[i][j + 1]
            f = bm.faces.new((v00, v10, v11, v01))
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
    obj.rotation_euler = (math.radians(tilt_deg), math.radians(-18.0), math.radians(8.0))
    return obj


def build_slash_material(name: str, frame_end: int, primary: bool = True):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    configure_blended_material(mat)
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    out.location = (900, 0)

    mix_shader = nt.nodes.new('ShaderNodeMixShader')
    mix_shader.location = (680, 0)

    transp = nt.nodes.new('ShaderNodeBsdfTransparent')
    transp.location = (440, 140)

    emiss = nt.nodes.new('ShaderNodeEmission')
    emiss.location = (440, -80)
    emiss.inputs['Strength'].default_value = 3.8 if primary else 2.4

    tex_coord = nt.nodes.new('ShaderNodeTexCoord')
    tex_coord.location = (-960, 0)

    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    sep.location = (-740, 120)
    nt.links.new(tex_coord.outputs['UV'], sep.inputs['Vector'])

    # Anisotropic stretched painterly brush noise along U
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.location = (-740, -160)
    mapping.inputs['Scale'].default_value = (2.6, 12.0, 1.0)
    nt.links.new(tex_coord.outputs['UV'], mapping.inputs['Vector'])

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.location = (-520, -160)
    noise.inputs['Scale'].default_value = 4.5
    noise.inputs['Detail'].default_value = 8.0
    noise.inputs['Roughness'].default_value = 0.68
    nt.links.new(mapping.outputs['Vector'], noise.inputs['Vector'])

    # Animate UV sweep window: head sweeps quickly, tail erases with brush texture
    head_val = nt.nodes.new('ShaderNodeValue')
    head_val.location = (-520, 320)
    tail_val = nt.nodes.new('ShaderNodeValue')
    tail_val.location = (-520, 200)
    fade_val = nt.nodes.new('ShaderNodeValue')
    fade_val.location = (180, 300)

    # Distort U slightly with brush noise for dry-brush feathered tips
    noise_shift = nt.nodes.new('ShaderNodeMath')
    noise_shift.operation = 'MULTIPLY'
    noise_shift.location = (-300, -140)
    noise_shift.inputs[1].default_value = 0.24
    nt.links.new(noise.outputs['Fac'], noise_shift.inputs[0])

    u_noisy = nt.nodes.new('ShaderNodeMath')
    u_noisy.operation = 'ADD'
    u_noisy.location = (-120, 120)
    nt.links.new(sep.outputs['X'], u_noisy.inputs[0])
    nt.links.new(noise_shift.outputs['Value'], u_noisy.inputs[1])

    # Head mask: smoothstep-like ramp (head_val - u_noisy)
    head_sub = nt.nodes.new('ShaderNodeMath')
    head_sub.operation = 'SUBTRACT'
    head_sub.location = (40, 240)
    nt.links.new(head_val.outputs['Value'], head_sub.inputs[0])
    nt.links.new(u_noisy.outputs['Value'], head_sub.inputs[1])

    head_map = nt.nodes.new('ShaderNodeMapRange')
    head_map.location = (200, 240)
    head_map.inputs['From Min'].default_value = -0.02
    head_map.inputs['From Max'].default_value = 0.14
    nt.links.new(head_sub.outputs['Value'], head_map.inputs['Value'])

    # Tail mask: (u_noisy - tail_val)
    tail_sub = nt.nodes.new('ShaderNodeMath')
    tail_sub.operation = 'SUBTRACT'
    tail_sub.location = (40, 80)
    nt.links.new(u_noisy.outputs['Value'], tail_sub.inputs[0])
    nt.links.new(tail_val.outputs['Value'], tail_sub.inputs[1])

    tail_map = nt.nodes.new('ShaderNodeMapRange')
    tail_map.location = (200, 80)
    tail_map.inputs['From Min'].default_value = 0.0
    tail_map.inputs['From Max'].default_value = 0.30
    nt.links.new(tail_sub.outputs['Value'], tail_map.inputs['Value'])

    # V cross-section profile: sharp hot leading edge + soft trailing smoke
    v_ramp = nt.nodes.new('ShaderNodeValToRGB')
    v_ramp.location = (-140, -280)
    cr = v_ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = (0, 0, 0, 1)
    cr.elements[1].position = 0.52
    cr.elements[1].color = (1, 1, 1, 1)
    e2 = cr.elements.new(0.84)
    e2.color = (0.75, 0.75, 0.75, 1)
    e3 = cr.elements.new(1.0)
    e3.color = (0, 0, 0, 1)
    nt.links.new(sep.outputs['Y'], v_ramp.inputs['Fac'])

    # Combine head * tail * v_profile * painterly brush noise * global fade
    m1 = nt.nodes.new('ShaderNodeMath')
    m1.operation = 'MULTIPLY'
    m1.location = (380, 180)
    nt.links.new(head_map.outputs['Result'], m1.inputs[0])
    nt.links.new(tail_map.outputs['Result'], m1.inputs[1])

    m2 = nt.nodes.new('ShaderNodeMath')
    m2.operation = 'MULTIPLY'
    m2.location = (380, 40)
    nt.links.new(m1.outputs['Value'], m2.inputs[0])
    nt.links.new(v_ramp.outputs['Color'], m2.inputs[1])

    # Brush texture modulation (0.45 .. 1.0) so strokes feel painted, not plastic
    brush_map = nt.nodes.new('ShaderNodeMapRange')
    brush_map.location = (180, -200)
    brush_map.inputs['From Min'].default_value = 0.25
    brush_map.inputs['From Max'].default_value = 0.78
    brush_map.inputs['To Min'].default_value = 0.35
    brush_map.inputs['To Max'].default_value = 1.0
    nt.links.new(noise.outputs['Fac'], brush_map.inputs['Value'])

    m3 = nt.nodes.new('ShaderNodeMath')
    m3.operation = 'MULTIPLY'
    m3.location = (490, 80)
    nt.links.new(m2.outputs['Value'], m3.inputs[0])
    nt.links.new(brush_map.outputs['Result'], m3.inputs[1])

    alpha_mul = nt.nodes.new('ShaderNodeMath')
    alpha_mul.operation = 'MULTIPLY'
    alpha_mul.use_clamp = True
    alpha_mul.location = (560, 220)
    nt.links.new(m3.outputs['Value'], alpha_mul.inputs[0])
    nt.links.new(fade_val.outputs['Value'], alpha_mul.inputs[1])

    # Rich RPG ColorRamp driven by density + noise: crimson edge -> molten gold -> incandescent white core
    color_ramp = nt.nodes.new('ShaderNodeValToRGB')
    color_ramp.location = (180, -380)
    ccr = color_ramp.color_ramp
    if primary:
        ccr.elements[0].position = 0.08
        ccr.elements[0].color = (0.72, 0.10, 0.06, 1.0)  # deep crimson flame
        ccr.elements[1].position = 0.42
        ccr.elements[1].color = (1.00, 0.48, 0.08, 1.0)  # molten amber
        ce2 = ccr.elements.new(0.72)
        ce2.color = (1.00, 0.86, 0.44, 1.0)              # forged gold
        ce3 = ccr.elements.new(0.90)
        ce3.color = (1.00, 0.99, 0.94, 1.0)              # white-hot razor core
    else:
        ccr.elements[0].position = 0.12
        ccr.elements[0].color = (0.58, 0.08, 0.12, 1.0)
        ccr.elements[1].position = 0.55
        ccr.elements[1].color = (0.98, 0.54, 0.16, 1.0)
        ce2 = ccr.elements.new(0.86)
        ce2.color = (1.00, 0.92, 0.68, 1.0)

    nt.links.new(m3.outputs['Value'], color_ramp.inputs['Fac'])
    nt.links.new(color_ramp.outputs['Color'], emiss.inputs['Color'])

    nt.links.new(alpha_mul.outputs['Value'], mix_shader.inputs['Fac'])
    nt.links.new(transp.outputs['BSDF'], mix_shader.inputs[1])
    nt.links.new(emiss.outputs['Emission'], mix_shader.inputs[2])
    nt.links.new(mix_shader.outputs['Shader'], out.inputs['Surface'])

    # Keyframe dynamic sweep + noise scroll across 16 frames
    offset = 0 if primary else 1
    keys = [
        (1 + offset, 0.04, -0.10, 0.35),
        (3 + offset, 0.62, 0.00, 1.00),
        (5 + offset, 1.06, 0.12, 1.00),
        (8 + offset, 1.22, 0.36, 0.94),
        (12 + offset, 1.25, 0.78, 0.62),
        (frame_end, 1.28, 1.24, 0.00),
    ]
    for f, h_v, t_v, a_v in keys:
        cf = min(frame_end, max(1, f))
        head_val.outputs['Value'].default_value = h_v
        head_val.outputs['Value'].keyframe_insert('default_value', frame=cf)
        tail_val.outputs['Value'].default_value = t_v
        tail_val.outputs['Value'].keyframe_insert('default_value', frame=cf)
        fade_val.outputs['Value'].default_value = a_v
        fade_val.outputs['Value'].keyframe_insert('default_value', frame=cf)

    # Scroll brush texture along U for fluid motion
    mapping.inputs['Location'].default_value = (0.0, 0.0, 0.0)
    mapping.inputs['Location'].keyframe_insert('default_value', frame=1)
    mapping.inputs['Location'].default_value = (-1.1, 0.25, 0.0)
    mapping.inputs['Location'].keyframe_insert('default_value', frame=frame_end)

    return mat


def add_sparks_and_flare(frame_end: int):
    rng = random.Random(202611)
    spark_mat = bpy.data.materials.new('SlashSparkMat')
    spark_mat.use_nodes = True
    nt = spark_mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (1.0, 0.78, 0.32, 1.0)
    em.inputs['Strength'].default_value = 9.0
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])

    # 24 molten sparks bursting tangentially off the crescent arc
    for i in range(24):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.055)
        sp = bpy.context.active_object
        sp.name = f'SlashSpark_{i:02d}'
        sp.data.materials.append(spark_mat)

        ang = math.radians(-120.0 + rng.uniform(0, 195.0))
        r0 = rng.uniform(1.15, 1.85)
        x0 = math.cos(ang) * r0 * 0.85
        z0 = math.sin(ang) * r0 * 0.85
        dir_ang = ang + math.radians(rng.uniform(-24, 38))
        spd = rng.uniform(0.8, 2.2)
        vx = math.cos(dir_ang) * spd
        vz = math.sin(dir_ang) * spd

        f_start = rng.randint(3, 6)
        f_end = min(frame_end, f_start + rng.randint(6, 10))
        sp.rotation_euler = (0.0, -dir_ang, 0.0)

        sp.scale = (0.0, 0.0, 0.0)
        sp.location = (x0, 0.1, z0)
        sp.keyframe_insert('scale', frame=max(1, f_start - 1))
        sp.keyframe_insert('location', frame=max(1, f_start - 1))

        sp.scale = (rng.uniform(2.2, 3.8), 0.38, 0.38)
        sp.keyframe_insert('scale', frame=f_start)
        sp.keyframe_insert('location', frame=f_start)

        sp.location = (x0 + vx, 0.1, z0 + vz - 0.38)
        sp.scale = (0.0, 0.0, 0.0)
        sp.keyframe_insert('location', frame=f_end)
        sp.keyframe_insert('scale', frame=f_end)

    # Impact feathered needle cross-flare peaking at frame 4-6 (zero hard rectangles!)
    flare_mat, flare_fade = build_feathered_star_material(
        'SlashFlareMat',
        core_rgba=(1.0, 0.99, 0.90, 1.0),
        edge_rgba=(1.0, 0.42, 0.08, 1.0),
        strength=5.2,
    )

    for idx, rot_z in enumerate((38.0, 128.0)):
        bpy.ops.mesh.primitive_plane_add(size=1.0)
        fl = bpy.context.active_object
        fl.name = f'ImpactFlare_{idx}'
        fl.data.materials.append(flare_mat)
        fl.location = (0.35, -0.3, 0.14)
        fl.rotation_euler = (math.radians(90.0), math.radians(rot_z), 0.0)

        for frame, sx, sy in [(1, 0.0, 0.0), (3, 0.0, 0.0), (5, 3.0 if idx == 0 else 1.85, 0.34), (8, 1.8, 0.16), (11, 0.0, 0.0)]:
            fl.scale = (sx, sy, 1.0)
            fl.keyframe_insert('scale', frame=frame)

    for frame, al in [(1, 0.0), (3, 0.0), (5, 1.0), (8, 0.55), (11, 0.0), (frame_end, 0.0)]:
        flare_fade.outputs['Value'].default_value = al
        flare_fade.outputs['Value'].keyframe_insert('default_value', frame=frame)


def main():
    frame_end = 16
    scene = reset_scene_for_vfx(
        frame_end=frame_end,
        res=512,
        ortho_scale=5.2,
        glare_threshold=0.75,
        glare_strength=0.78,
        glare_size=0.65,
    )

    main_arc = create_crescent_mesh('SlashArc_Main', radius=1.55, max_width=1.05, arc_deg=210.0, start_deg=-138.0, tilt_deg=14.0)
    main_arc.data.materials.append(build_slash_material('SlashArcMainMat', frame_end, primary=True))

    echo_arc = create_crescent_mesh('SlashArc_Echo', radius=1.32, max_width=0.62, arc_deg=195.0, start_deg=-126.0, tilt_deg=18.0)
    echo_arc.location = (-0.12, 0.25, -0.08)
    echo_arc.data.materials.append(build_slash_material('SlashArcEchoMat', frame_end, primary=False))

    add_sparks_and_flare(frame_end)

    save_and_render(
        scene,
        ROOT / 'assets_src' / 'vfx' / 'vfx_slash_gold.blend',
        ROOT / 'tmp_vfx_preview' / 'slash_gold',
    )


if __name__ == '__main__':
    main()
