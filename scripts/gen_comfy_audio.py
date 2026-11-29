#!/usr/bin/env python3
"""Generate Kalain's one-shot foley and region loops using local ComfyUI."""
import argparse
from dataclasses import dataclass
import json
from pathlib import Path
import shutil
import subprocess
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'tmp_audio_raw'
AUDIO = ROOT / 'src' / 'ui' / 'audio'
NEGATIVE = ('harsh metallic clanging, tinny rattle, shrill treble, clipping, distortion, '
            'loud reverb tail, background noise, music, singing, speech')
MODELS = {
    'medium': ('stable_audio_3_medium.safetensors', 't5gemma_b_b_ul2.safetensors'),
    'open': ('stable-audio-open-1.0.safetensors', 't5-base.safetensors'),
}


@dataclass(frozen=True)
class Cue:
    prompt: str
    seconds: float
    trim: float | None = None


CUES = {
    'ui_open_1': Cue('Soft single parchment page turn, gentle dry paper rustle, warm vintage book foley, short and clean, no background noise, no sharp click', 1.5, 0.22),
    'ui_click_1': Cue('Subtle muted wooden and antique brass button tap, soft low-mid tactile UI click, warm medieval RPG interface sound, ultra short, no high-pitched beep', 1.5, 0.12),
    'slash_1': Cue('Crisp steel sword slash through air with solid clean impact on leather, tight punchy medieval combat SFX, warm low-mid body, dry studio foley, no harsh metallic ringing, no reverb', 1.5, 0.38),
    'bow_1': Cue('Taut wooden longbow string release and swift feathered arrow whoosh piercing leather target, crisp medieval archery foley, tight clean studio recording, no reverb', 1.5, 0.42),
    'hit_armor_1': Cue('Heavy steel blade dull thud against thick solid stone armor, muted weighty rock impact, low-mid thump, short and dry, no bright clanging, no tinny metal rattle', 1.5, 0.34),
    'break_1': Cue('Heavy stone armor shattering cleanly in one decisive crack, deep low-end impact followed by crisp collapsing granite rubble, cinematic fantasy RPG shield break SFX, tight decay, no shrill high frequencies', 2.0, 0.72),
    'counter_1': Cue('Sturdy iron-rimmed wooden shield blocking a heavy blow, solid low-mid wood thump with brief controlled steel resonance, clean medieval parry SFX, no noisy clatter, short tail', 1.5, 0.40),
    'arcane_1': Cue('Warm ethereal arcane crystal chime with soft airy magical whoosh, gentle golden fantasy spell cast, smooth mid-range shimmer, clean and restrained, no piercing high tones, no synth laser', 1.5, 0.60),
    'enchant_1': Cue('Mystical alchemy blade coating with soft crystalline shimmer and subtle warm elemental sizzle, restrained fantasy RPG weapon enchant SFX, clean and short', 1.5, 0.55),
    'enemy_hit_1': Cue('Heavy beast claw strike impacting medieval plate and leather armor, weighty low-mid thud with brief crisp scrape, punchy dark fantasy combat foley, dry and clean', 1.5, 0.42),
    'evade_1': Cue('Swift cloth cloak whip and nimble sidestep air whoosh, light agile dodge movement foley, clean and brief, no impact', 1.5, 0.28),
    'heal_1': Cue('Soft glass potion cork pop followed by gentle warm magical chime, subtle soothing fantasy RPG healing sound, clean and intimate, no harsh sparkle', 1.5, 0.58),
    'forge_hammer_1': Cue('Single heavy blacksmith hammer strike on hot iron anvil, deep warm resonant steel ring with fast natural decay, medieval forge foley, no rapid repeated clanging, no harsh overtones', 2.0, 0.55),
    'coin_1': Cue('Two small antique copper coins clinking softly into a leather pouch, subtle warm tactile clink, quiet restrained RPG shop SFX, no loud jingling pile', 1.5, 0.34),
    'quest_accept_1': Cue('Warm wax seal stamp pressed firmly onto heavy parchment scroll, subtle medieval guild contract accept foley, clean and tactile', 1.5, 0.38),
    'quest_complete_1': Cue('Warm subtle brass chime and parchment scroll tie, dignified medieval RPG quest completion cue, soft natural decay, no loud fanfare', 2.0, 0.72),
    'travel_1': Cue('Heavy leather travel cloak rustle with two muffled boots stepping on dirt trail, brief grounded medieval departure foley', 1.5, 0.45),
    'town': Cue('Warm medieval stone keep tavern ambience, gentle crackling hearth fireplace, very distant muffled warm wooden room tone, cozy and calm, seamless loop, no voices, no clinking dishes, no music', 12.0),
    'moss': Cue('Peaceful northern mossy pine forest ambience, gentle breeze rustling through soft needles, distant faint woodland brook, warm natural outdoor tone, seamless loop, no loud birds, no sharp gusts', 12.0),
    'gorge': Cue('Subtle underground iron canyon cavern ambience, very low warm geothermal rumble, distant gentle steam hiss through rock crevices, atmospheric dark fantasy tone, seamless loop, no loud drips, no harsh noise', 12.0),
    'frost': Cue('Calm high-altitude glacial valley ambience, soft smooth winter wind over snow and ice crystals, subtle distant ethereal low hum, cold serene fantasy atmosphere, seamless loop, no howling blizzard, no whistling treble', 12.0),
}


def request(url, payload=None):
    req = Request(url, headers={'Content-Type': 'application/json'},
                  data=None if payload is None else json.dumps(payload).encode())
    try:
        with urlopen(req, timeout=30) as response:
            return response.read()
    except HTTPError as error:
        raise RuntimeError(f'ComfyUI HTTP {error.code}: {error.read().decode(errors="replace")}') from error


def workflow(slot, cue, seed, model, clip, save_node):
    checkpoint, _ = MODELS[model]

    def node(kind, **inputs):
        return {'class_type': kind, 'inputs': inputs}

    # Expanded native Stable Audio graph: the supplied text goes straight to
    # T5; no Qwen/Music reprompt branch is submitted to the server.
    graph = {
        '1': node('CheckpointLoaderSimple', ckpt_name=checkpoint),
        '3': node('CLIPTextEncode', text=cue.prompt, clip=clip),
        '4': node('CLIPTextEncode', text=NEGATIVE, clip=clip),
        '5': node('EmptyLatentAudio', seconds=cue.seconds, batch_size=1),
        '6': node('KSampler', model=['1', 0], positive=['3', 0], negative=['4', 0],
                  latent_image=['5', 0], seed=seed, steps=8, cfg=1.2,
                  sampler_name='lcm', scheduler='simple', denoise=1.0),
        '7': node('VAEDecodeAudio', samples=['6', 0], vae=['1', 2]),
        '8': node(save_node, audio=['7', 0], filename_prefix=f'kalain/{slot}_{seed}'),
    }
    if save_node == 'SaveAudioAdvanced':
        graph['8']['inputs']['format'] = 'flac'
    if clip[0] == '2':
        graph['2'] = node('CLIPLoader', clip_name=MODELS[model][1], type='stable_audio', device='default')
    if model == 'open':
        graph['9'] = node('ConditioningStableAudio', positive=['3', 0], negative=['4', 0],
                          seconds_start=0.0, seconds_total=cue.seconds)
        graph['6']['inputs'].update(positive=['9', 0], negative=['9', 1],
                                    steps=30, cfg=4.5, sampler_name='dpmpp_3m_sde', scheduler='exponential')
    return graph


def find_nodes(base, model):
    info = json.loads(request(f'{base}/object_info'))
    save_node = 'SaveAudioAdvanced' if 'SaveAudioAdvanced' in info else 'SaveAudio'
    needed = {'CheckpointLoaderSimple', 'CLIPTextEncode', 'EmptyLatentAudio',
              'KSampler', 'VAEDecodeAudio', save_node}
    needed.add('CLIPLoader' if model == 'medium' else 'ConditioningStableAudio')
    if missing := needed - info.keys():
        raise RuntimeError(f'Missing ComfyUI nodes: {", ".join(sorted(missing))}')
    checkpoint, encoder = MODELS[model]
    if checkpoint not in info['CheckpointLoaderSimple']['input']['required']['ckpt_name'][0]:
        raise RuntimeError(f'Checkpoint not visible in ComfyUI: {checkpoint}')
    clip_options = info.get('CLIPLoader', {}).get('input', {}).get('required', {}).get('clip_name', [[]])[0]
    if encoder in clip_options:
        return ['2', 0], save_node
    if model == 'medium':
        raise RuntimeError(f'Text encoder not visible in ComfyUI: {encoder}')
    # Comfy-Org's Open 1.0 checkpoint already contains its T5 encoder.
    return ['1', 1], save_node


def generate(base, slot, cue, seed, model, clip, save_node):
    queued = json.loads(request(f'{base}/prompt', {'prompt': workflow(slot, cue, seed, model, clip, save_node)}))
    prompt_id = queued['prompt_id']
    print(f'{slot}: queued {prompt_id} (seed {seed})', flush=True)
    deadline = time.monotonic() + 900
    while time.monotonic() < deadline:
        history = json.loads(request(f'{base}/history/{prompt_id}')).get(prompt_id)
        if history:
            status = history['status']
            if status['status_str'] != 'success':
                messages = [msg for msg in status['messages'] if msg[0] in {'execution_error', 'execution_interrupted'}]
                raise RuntimeError(f'ComfyUI failed for {slot}: {messages or status["status_str"]}')
            output = history['outputs']['8']['audio'][0]
            path = RAW / f'{slot}.{model}.{seed}.flac'
            path.write_bytes(request(f'{base}/view?{urlencode(output)}'))
            return path
        time.sleep(1)
    raise RuntimeError(f'{slot}: no completed output within 15 min; ComfyUI prompt {prompt_id}')


def probe(path):
    output = subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries',
                                      'format=duration,size', '-of', 'json', str(path)])
    values = json.loads(output)['format']
    return float(values['duration']), int(values['size'])


def free_comfy_vram(base):
    try:
        request(f'{base}/free', {'unload_models': True, 'free_memory': True})
        print('[ComfyUI] Requested VRAM unload & memory free.', flush=True)
    except Exception as err:
        print(f'[ComfyUI] /free warning: {err}', flush=True)


def clean(slot, cue, source, target_override=None):
    target = target_override if target_override is not None else AUDIO / ('sfx' if cue.trim is not None else 'bgm') / f'{slot}.ogg'
    target.parent.mkdir(parents=True, exist_ok=True)
    if cue.trim is not None:
        # R128 uses 400 ms windows. Analyze very short cues with silence after
        # the edit, then remove the analysis padding before applying the fade.
        filters = (f'[0:a]silenceremove=start_periods=1:start_threshold=-45dB,'
                   f'atrim=duration={cue.trim},lowpass=f=9000,apad=whole_dur=0.42,'
                   f'loudnorm=I=-18:TP=-1.5:LRA=11,atrim=duration={cue.trim},'
                   f'afade=t=out:st={cue.trim - 0.035:.3f}:d=0.035[out]')
        expected = cue.trim
    else:
        # Rotate the loop: original [1.5 s ... end] crossed into [0 ... 1.5 s].
        # End and start now meet at the same point in the original recording.
        seconds, _ = probe(source)
        end = min(seconds, cue.seconds)
        if end < cue.seconds - 0.1:
            raise RuntimeError(f'{slot}: raw ambience too short ({seconds:.3f}s)')
        filters = (f'[0:a]atrim=duration={end},asplit=2[head][body];'
                   '[head]atrim=end=1.5,asetpts=PTS-STARTPTS[h];'
                   '[body]atrim=start=1.5,asetpts=PTS-STARTPTS[b];'
                   '[b][h]acrossfade=d=1.5:c1=qsin:c2=qsin,lowpass=f=7500,'
                   'loudnorm=I=-26:TP=-2:LRA=11[out]')
        expected = end - 1.5
    temp = target.with_suffix('.tmp.ogg')
    try:
        subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-loglevel', 'error', '-y',
                        '-i', str(source), '-filter_complex', filters, '-map', '[out]',
                        '-map_metadata', '-1', '-ar', '48000', '-c:a', 'libvorbis', '-q:a', '5', str(temp)], check=True)
        duration, size = probe(temp)
        if abs(duration - expected) > 0.06:
            raise RuntimeError(f'{slot}: expected {expected:.3f}s but got {duration:.3f}s')
        temp.replace(target)
        print(f'{slot}: {duration:.3f} s, {size} bytes -> {target.relative_to(ROOT)}', flush=True)
        return target
    finally:
        temp.unlink(missing_ok=True)


def write_audition_html(entries):
    cards = []
    for slot, seed, rel_path, prompt, is_loop in entries:
        loop_attr = ' loop' if is_loop else ''
        cards.append(
            f'<div class="card">'
            f'<div class="head"><strong>{slot}</strong><span>seed: {seed}</span></div>'
            f'<p class="prompt">{prompt}</p>'
            f'<audio controls preload="metadata"{loop_attr} src="{rel_path}"></audio>'
            f'<code>python scripts/gen_comfy_audio.py {slot} --seed {seed}</code>'
            f'</div>'
        )
    html = f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>卡莱恩编年史 · Stable Audio 3 样音试听门禁</title>
<style>
  body {{ margin:0; padding:28px; background:#14110f; color:#f3e7ce; font-family:system-ui,sans-serif; }}
  h1 {{ margin:0 0 8px; color:#ecc77b; font-size:22px; }}
  .sub {{ margin:0 0 22px; color:#b8a88e; font-size:13px; }}
  .grid {{ display:grid; grid-template-columns:repeat(auto-fill,minmax(320px,1fr)); gap:14px; }}
  .card {{ padding:14px 16px; background:#1f1a16; border:1px solid rgba(218,182,110,0.3); border-radius:10px; display:flex; flex-direction:column; gap:8px; }}
  .head {{ display:flex; justify-content:space-between; align-items:center; color:#fff5df; }}
  .head span {{ font-size:12px; color:#c8b28a; }}
  .prompt {{ margin:0; font-size:12px; line-height:1.45; color:#bfb098; }}
  audio {{ width:100%; }}
  code {{ font-size:11px; color:#d8b778; background:#14110f; padding:4px 6px; border-radius:4px; overflow-x:auto; }}
</style>
</head>
<body>
  <h1>《卡莱恩编年史》Stable Audio 3 标杆样音试听台</h1>
  <p class="sub">逐条试听以下本地生成的实录质感音频；满意的槽位再正式入库至 src/ui/audio/，不满意的用卡片底部命令换 seed 重抽。</p>
  <div class="grid">{''.join(cards)}</div>
</body>
</html>"""
    out = RAW / 'audition.html'
    out.write_text(html, encoding='utf-8')
    print(f'[Audition] HTML player ready -> {out}', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('slots', nargs='*', metavar='SLOT', help='defaults to all cues')
    parser.add_argument('--seed', type=int, help='generate a different take for a single slot')
    parser.add_argument('--takes', type=int, default=1, help='number of seed variations per slot (preview audition)')
    parser.add_argument('--preview-only', action='store_true', help='write cleaned OGG previews to tmp_audio_raw/preview/ + audition.html without touching src/ui/audio/')
    parser.add_argument('--free-vram', action='store_true', help='request ComfyUI /free after finishing batch')
    parser.add_argument('--url', default='http://127.0.0.1:8188')
    parser.add_argument('--model', choices=MODELS, default='medium')
    parser.add_argument('--clean-only', action='store_true', help='rebuild the OGG from the specified cached raw take')
    args = parser.parse_args()
    slots = args.slots or list(CUES)
    if any(slot not in CUES for slot in slots):
        parser.error(f'available slots: {", ".join(CUES)}')
    if args.seed is not None and (len(slots) != 1 or not 0 <= args.seed < 2**64):
        parser.error('--seed requires one slot and an unsigned 64-bit integer')
    if not shutil.which('ffmpeg') or not shutil.which('ffprobe'):
        parser.error('ffmpeg and ffprobe must be in PATH')
    RAW.mkdir(exist_ok=True)
    ignore = RAW / '.gitignore'
    if not ignore.exists():
        ignore.write_text('*\n', encoding='ascii')
    base = args.url.rstrip('/')
    native_nodes = None
    audition_entries = []
    preview_dir = RAW / 'preview'
    for slot in slots:
        base_seed = args.seed if args.seed is not None else 314159 + list(CUES).index(slot) * 17
        for take_idx in range(max(1, args.takes)):
            seed = base_seed + take_idx * 101
            path = RAW / f'{slot}.{args.model}.{seed}.flac'
            if not path.is_file():
                if args.clean_only:
                    raise RuntimeError(f'Missing cached raw take: {path}')
                if native_nodes is None:
                    native_nodes = find_nodes(base, args.model)
                path = generate(base, slot, CUES[slot], seed, args.model, *native_nodes)
            target_override = (preview_dir / f'{slot}_s{seed}.ogg') if args.preview_only else None
            out_ogg = clean(slot, CUES[slot], path, target_override=target_override)
            if args.preview_only:
                audition_entries.append((
                    slot,
                    seed,
                    f'preview/{out_ogg.name}',
                    CUES[slot].prompt,
                    CUES[slot].trim is None,
                ))
    if args.preview_only and audition_entries:
        write_audition_html(audition_entries)
    if args.free_vram:
        free_comfy_vram(base)


if __name__ == '__main__':
    try:
        main()
    except (OSError, RuntimeError, subprocess.CalledProcessError) as error:
        raise SystemExit(str(error)) from error
