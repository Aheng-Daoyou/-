#!/usr/bin/env python3
"""
《卡莱恩编年史》Phase 3 开幕无角色全景原画 + 本地 ComfyUI Wan2.2-I2V 微动背景生成脚本
默认产出全部严格隔离至 tmp_video_preview/（不修改 src/ui/）。
1. --key-art-only : 调用 AGENTS.md §6 默认生图配置 (foxbeeai.com / gpt-image-2.6-sunburst) 生成无角色 16:9 灰棘堡全景主视觉
2. --animate-only : 上传主视觉至本地 ComfyUI (127.0.0.1:8188)，运行 Wan2.2-I2V-A14B 4步双噪声微动工作流，导出 WebM + 试看台 HTML
"""
import argparse
import base64
import json
import shutil
import subprocess
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / 'tmp_video_preview'

LOCAL_MOSS_URL = 'http://127.0.0.1:8189'
IMG_API_URL = 'https://foxbeeai.com/v1/images/generations'
IMG_API_KEY = 'sk-3d05627581a244adebd895b77e850e6abab567c8bc57d689ce464e36182af69f'
IMG_MODEL = 'gpt-image-2.6-sunburst'

MOSS_KEY_ART_POSITIVE = (
    '高精手绘西幻风景全景插画，圣兽之王、火焰纹章风花雪月与碧蓝幻想最高水准古典半厚涂风景画，16:9全景构图，极致清晰通透无雾、纯风景空境构图。'
    '晴朗清冽的北境晨光下：画面左侧三分之一完全留白给纯净开阔的钴蓝晴空与淡淡洁白卷云，下方是生机盎然的苍翠冷杉松林与蜿蜒林间小径，天空完全空白干净无任何装饰与文字。'
    '画面右侧三分之二矗立着巍峨古朴的灰棘堡花岗岩要塞城墙、板岩尖顶哨塔与厚重拱门城垛，城墙铁艺烽火盆燃着温润暖金晨火，数面绣有古金八芒星纹章的深绯红战旗统一随北境晨风向右方轻轻飘扬。'
    '城堡下方古石桥横跨峡谷，远景层峦叠嶂的红褐赤铁峡谷岩壁与白雪皑皑的霜星群峰在金澈日光下锐利分明。柔和低饱和古典色彩、丝滑无噪点、纯风景画面。'
)
MOSS_KEY_ART_NEGATIVE = (
    '文字，字母，英文，标题，标志，logo，徽标水印，数字，人物，骑士，士兵，人类，行人，剪影，雕像人像，赛璐璐粗黑描边，油画颗粒，胶片噪点，昏暗浑浊，UI界面'
)

KEY_ART_PROMPT = (
    'Masterpiece panoramic high-fantasy RPG title screen landscape illustration in the exact crisp unified official art style of '
    'Unicorn Overlord, Granblue Fantasy, and Fire Emblem: Three Houses. '
    'Ultra-clean silky-smooth digital painterly fantasy landscape, luminous clear morning light, crisp architectural & pine detail, '
    'ABSOLUTELY ZERO film grain, ZERO canvas texture, ZERO noise, ZERO characters, ZERO people, ZERO knights, ZERO soldiers, ZERO text, ZERO UI. '
    'COMPOSITION: Wide 16:9 panoramic vista of Greythorn Keep overlooking the northern Kalain frontier at crisp dawn-to-morning light. '
    'On the LEFT THIRD: expansive serene cobalt-azure morning sky with soft sunlit cirrus clouds drifting gently over cool misty pine forests and a distant winding mossy trail in the valley—kept calm and uncluttered to frame title typography cleanly. '
    'On the RIGHT TWO-THIRDS: the monumental fortified grey-stone citadel of Greythorn Keep crowned with tall medieval slate watchtowers, battlements, stone archway, warm amber lantern braziers glowing softly along the ramparts, and deep burgundy-crimson banners emblazoned with antique-gold eight-point stars fluttering gently in the mountain breeze. '
    'Below the citadel, a grand stone bridge arches toward warm reddish-iron canyon cliffs and rising wisps of cool pale mist, while soaring snow-capped Froststar mountain peaks gleam crisp white against the blue sky in the far horizon. '
    'CRITICAL STRICT NEGATIVE: NO human beings, NO knights, NO heroes, NO standing figure on any battlement or wall, NO silhouettes of people, NO crowds, NO modern elements.'
)

I2V_POSITIVE = (
    'Locked static tripod camera, zero camera pan, zero zoom, zero tilt, ultra-subtle calm living background loop. '
    'The deep crimson banners on the stone castle ramparts flutter softly in a gentle morning breeze, '
    'wisps of pale valley mist drift slowly across the pine valley and stone bridge, '
    'sunlit clouds glide imperceptibly in the sky, and warm amber wall lanterns shimmer delicately. '
    'Architecture, mountains, and framing stay completely steady and sharp.'
)

I2V_NEGATIVE = (
    'camera movement, pan, zoom, shake, fast motion, people, characters, walking figures, knights appearing, '
    'flickering, distortion, warping buildings, blurry, text, watermark, explosion'
)


def generate_key_art_local_moss(moss_base: str = LOCAL_MOSS_URL, seed: int = 20261199) -> tuple[Path, Path]:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    raw_png = OUT_DIR / 'title_key_art_moss_raw.png'
    png_1080 = OUT_DIR / 'title_key_art_moss.png'
    webp_1080 = OUT_DIR / 'title_key_art_moss.webp'

    workflow = {
        '1': {'class_type': 'UNETLoader', 'inputs': {'unet_name': 'moss_image_sft_int8_convrot.safetensors', 'weight_dtype': 'default'}},
        '2': {'class_type': 'CLIPLoader', 'inputs': {'clip_name': 'qwen3.5_9b_w4a8_gptq.safetensors', 'type': 'moss_image', 'device': 'default'}},
        '3': {'class_type': 'VAELoader', 'inputs': {'vae_name': 'flux2-vae.safetensors'}},
        '4': {'class_type': 'CLIPTextEncode', 'inputs': {'clip': ['2', 0], 'text': MOSS_KEY_ART_POSITIVE}},
        '5': {'class_type': 'CLIPTextEncode', 'inputs': {'clip': ['2', 0], 'text': MOSS_KEY_ART_NEGATIVE}},
        '6': {'class_type': 'EmptyFlux2LatentImage', 'inputs': {'width': 1536, 'height': 864, 'batch_size': 1}},
        '7': {
            'class_type': 'KSampler',
            'inputs': {
                'model': ['1', 0],
                'positive': ['4', 0],
                'negative': ['5', 0],
                'latent_image': ['6', 0],
                'seed': seed,
                'steps': 22,
                'cfg': 4.2,
                'sampler_name': 'euler',
                'scheduler': 'simple',
                'denoise': 1.0,
            },
        },
        '8': {'class_type': 'VAEDecode', 'inputs': {'samples': ['7', 0], 'vae': ['3', 0]}},
        '9': {'class_type': 'SaveImage', 'inputs': {'images': ['8', 0], 'filename_prefix': f'kalain_title_moss_{seed}'}},
    }

    t0 = time.time()
    queued = json.loads(comfy_request(
        f'{moss_base}/prompt',
        data=json.dumps({'prompt': workflow}).encode('utf-8'),
        headers={'Content-Type': 'application/json'},
    ))
    prompt_id = queued['prompt_id']
    print(f'[MOSS-Image] Queued {prompt_id} on {moss_base} (1536x864, seed={seed})', flush=True)

    deadline = time.monotonic() + 300
    while time.monotonic() < deadline:
        hist = json.loads(comfy_request(f'{moss_base}/history/{prompt_id}')).get(prompt_id)
        if hist:
            st = hist['status']
            if st['status_str'] != 'success':
                errs = [m for m in st['messages'] if m[0] in {'execution_error', 'execution_interrupted'}]
                raise RuntimeError(f'MOSS-Image failed: {errs or st["status_str"]}')
            img = hist['outputs']['9']['images'][0]
            q = urlencode({k: img[k] for k in ('filename', 'subfolder', 'type') if k in img})
            raw_png.write_bytes(comfy_request(f'{moss_base}/view?{q}'))
            node_code = (
                'const sharp=require("sharp");'
                f'(async()=>{{'
                f'const s=sharp({json.dumps(str(raw_png))}).resize(1920,1080,{{fit:"cover",position:"centre",kernel:"lanczos3"}});'
                f'await s.clone().png().toFile({json.dumps(str(png_1080))});'
                f'await s.clone().webp({{quality:92,effort:5}}).toFile({json.dumps(str(webp_1080))});'
                f'}})();'
            )
            subprocess.run(['node', '-e', node_code], check=True, cwd=str(ROOT))
            free_vram(moss_base)
            print(f'[MOSS-Image] Done in {time.time() - t0:.1f}s -> {webp_1080} ({webp_1080.stat().st_size // 1024} KB)', flush=True)
            return png_1080, webp_1080
        time.sleep(1.5)
    raise RuntimeError(f'MOSS-Image timed out ({prompt_id})')


def generate_key_art() -> tuple[Path, Path]:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    raw_png = OUT_DIR / 'title_key_art_v2_raw.png'
    png_1080 = OUT_DIR / 'title_key_art_v2.png'
    webp_1080 = OUT_DIR / 'title_key_art_v2.webp'

    payload = json.dumps({
        'model': IMG_MODEL,
        'prompt': KEY_ART_PROMPT,
        'size': '1536x1024',
        'n': 1,
    }).encode('utf-8')

    t0 = time.time()
    last_err = None
    raw_bytes = None
    for attempt in range(5):
        try:
            req = Request(
                IMG_API_URL,
                data=payload,
                headers={
                    'Authorization': f'Bearer {IMG_API_KEY}',
                    'Content-Type': 'application/json',
                    'User-Agent': 'curl/8.0',
                },
            )
            with urlopen(req, timeout=180) as r:
                res = json.loads(r.read().decode('utf-8'))
            item = res['data'][0]
            raw_bytes = (
                base64.b64decode(item['b64_json'])
                if item.get('b64_json')
                else urlopen(item['url'], timeout=90).read()
            )
            break
        except Exception as err:
            last_err = err
            wait_s = 5 * (attempt + 1)
            print(f'[Retry {attempt + 1}/5] {err} -> waiting {wait_s}s', flush=True)
            time.sleep(wait_s)
    if raw_bytes is None:
        raise RuntimeError(f'Key art generation failed: {last_err}')

    raw_png.write_bytes(raw_bytes)
    node_code = (
        'const sharp=require("sharp");'
        f'(async()=>{{'
        f'const s=sharp({json.dumps(str(raw_png))}).resize(1920,1080,{{fit:"cover",position:"centre",kernel:"lanczos3"}});'
        f'await s.clone().png().toFile({json.dumps(str(png_1080))});'
        f'await s.clone().webp({{quality:92,effort:5}}).toFile({json.dumps(str(webp_1080))});'
        f'}})();'
    )
    subprocess.run(['node', '-e', node_code], check=True, cwd=str(ROOT))
    print(f'[KeyArt] Generated in {time.time() - t0:.1f}s -> {webp_1080} ({webp_1080.stat().st_size // 1024} KB)', flush=True)
    return png_1080, webp_1080


def comfy_request(url: str, data=None, headers=None):
    req = Request(url, data=data, headers=headers or {})
    try:
        with urlopen(req, timeout=60) as resp:
            return resp.read()
    except HTTPError as err:
        raise RuntimeError(f'ComfyUI HTTP {err.code}: {err.read().decode(errors="replace")}') from err


def upload_image(base: str, img_path: Path) -> str:
    boundary = '----KalainComfyUploadBoundary7MA4YWxkTrZu0gW'
    img_bytes = img_path.read_bytes()
    body = (
        f'--{boundary}\r\n'
        f'Content-Disposition: form-data; name="image"; filename="{img_path.name}"\r\n'
        f'Content-Type: image/png\r\n\r\n'
    ).encode('utf-8') + img_bytes + (
        f'\r\n--{boundary}\r\n'
        f'Content-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n'
        f'--{boundary}--\r\n'
    ).encode('utf-8')
    res = json.loads(comfy_request(
        f'{base}/upload/image',
        data=body,
        headers={'Content-Type': f'multipart/form-data; boundary={boundary}'},
    ))
    return res['name']


def build_wan22_i2v_graph(image_name: str, seed: int, width: int, height: int, length: int) -> dict:
    def n(kind: str, **inputs):
        return {'class_type': kind, 'inputs': inputs}

    return {
        '1': n('LoadImage', image=image_name),
        '2': n('CLIPLoader', clip_name='umt5_xxl_fp8_e4m3fn_scaled.safetensors', type='wan', device='default'),
        '3': n('VAELoader', vae_name='wan_2.1_vae.safetensors'),
        '4': n('UnetLoaderGGUF', unet_name='Wan2.2-I2V-A14B-HighNoise-Q4_K_M.gguf'),
        '5': n('UnetLoaderGGUF', unet_name='Wan2.2-I2V-A14B-LowNoise-Q4_K_M.gguf'),
        '6': n('LoraLoaderModelOnly', model=['4', 0], lora_name='wan2.2_i2v_lightx2v_4steps_lora_v1_high_noise.safetensors', strength_model=1.0),
        '7': n('LoraLoaderModelOnly', model=['5', 0], lora_name='wan2.2_i2v_lightx2v_4steps_lora_v1_low_noise.safetensors', strength_model=1.0),
        '8': n('ModelSamplingSD3', model=['6', 0], shift=8.0),
        '9': n('ModelSamplingSD3', model=['7', 0], shift=8.0),
        '10': n('CLIPTextEncode', text=I2V_POSITIVE, clip=['2', 0]),
        '11': n('CLIPTextEncode', text=I2V_NEGATIVE, clip=['2', 0]),
        '12': n(
            'WanImageToVideo',
            positive=['10', 0],
            negative=['11', 0],
            vae=['3', 0],
            width=width,
            height=height,
            length=length,
            batch_size=1,
            start_image=['1', 0],
        ),
        # 4-step LightX2V schedule: steps 0..2 on HighNoise, steps 2..4 on LowNoise
        '13': n(
            'KSamplerAdvanced',
            model=['8', 0],
            add_noise='enable',
            noise_seed=seed,
            steps=4,
            cfg=1.0,
            sampler_name='euler',
            scheduler='simple',
            positive=['12', 0],
            negative=['12', 1],
            latent_image=['12', 2],
            start_at_step=0,
            end_at_step=2,
            return_with_leftover_noise='enable',
        ),
        '14': n(
            'KSamplerAdvanced',
            model=['9', 0],
            add_noise='disable',
            noise_seed=seed,
            steps=4,
            cfg=1.0,
            sampler_name='euler',
            scheduler='simple',
            positive=['12', 0],
            negative=['12', 1],
            latent_image=['13', 0],
            start_at_step=2,
            end_at_step=10000,
            return_with_leftover_noise='disable',
        ),
        '15': n('VAEDecode', samples=['14', 0], vae=['3', 0]),
        '16': n(
            'VHS_VideoCombine',
            images=['15', 0],
            frame_rate=16.0,
            loop_count=0,
            filename_prefix=f'kalain/title_bg_s{seed}',
            format='video/webm',
            pix_fmt='yuv420p',
            crf=18,
            save_metadata=False,
            trim_to_audio=False,
            pingpong=True,
            save_output=True,
        ),
    }


def write_audition_html(webm_name: str, poster_name: str, seed: int):
    html = f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>卡莱恩编年史 · Phase 3 开幕无角色动态舞台验收</title>
<style>
  * {{ box-sizing: border-box; }}
  body {{ margin:0; background:#120e0b; color:#f6eede; font-family:"Noto Serif SC","Microsoft YaHei",system-ui,sans-serif; }}
  .stage {{ position:relative; width:100vw; height:100vh; overflow:hidden; }}
  video {{ position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }}
  .scrim {{
    position:absolute; inset:0; pointer-events:none;
    background: linear-gradient(90deg, rgba(16,12,9,0.78) 0%, rgba(16,12,9,0.40) 36%, rgba(16,12,9,0.03) 64%, transparent 100%),
                linear-gradient(180deg, rgba(16,12,9,0.38) 0%, transparent 18%, transparent 80%, rgba(16,12,9,0.6) 100%);
  }}
  .ui {{
    position:relative; z-index:4; height:100%; display:flex; flex-direction:column; justify-content:center;
    padding:40px 64px; max-width:580px;
  }}
  .eyebrow {{ font-size:13px; letter-spacing:.22em; color:#ecd297; margin-bottom:10px; }}
  h1 {{ margin:0; font-size:52px; letter-spacing:.12em; color:#fff9ee; text-shadow:0 6px 26px rgba(10,6,3,0.92); }}
  .sub {{ margin:10px 0 0; font-size:13px; letter-spacing:.35em; color:#d4b16a; }}
  .epi {{ margin:18px 0 28px; padding-left:14px; border-left:2px solid rgba(212,177,106,0.72); font-size:14px; line-height:1.8; color:rgba(246,238,222,0.9); }}
  .btn {{ display:block; padding:13px 16px; margin-bottom:6px; border-bottom:1px solid rgba(212,177,106,0.25);
    background:linear-gradient(90deg, rgba(124,34,46,0.68) 0%, rgba(30,21,16,0.38) 72%, transparent 100%);
    color:#fff8ec; font-size:16px; font-weight:600; }}
  .badge {{ position:fixed; right:18px; bottom:18px; z-index:10; background:rgba(16,12,9,0.82); border:1px solid rgba(212,177,106,0.45);
    padding:8px 14px; border-radius:8px; font-size:12px; color:#ecd297; }}
</style>
</head>
<body>
  <div class="stage">
    <video src="{webm_name}" poster="{poster_name}" autoplay loop muted playsinline></video>
    <div class="scrim"></div>
    <div class="ui">
      <div class="eyebrow">卷一 · 灰棘堡与地脉潮汐</div>
      <h1>卡莱恩编年史</h1>
      <div class="sub">THE KALAIN CHRONICLES</div>
      <div class="epi">东门的星苔雾还未散尽，北门的赤铁矿车已经压上木栈。<br />生态潮汐每日更迭，灰棘堡的第一份开拓契约正待落笔。</div>
      <div class="btn">开启新篇 · 开拓者建档（预览占位）</div>
    </div>
    <div class="badge">Wan2.2-I2V-A14B 无缝往复微动预览（Seed {seed} · 无前景单人角色）</div>
  </div>
</body>
</html>"""
    out = OUT_DIR / 'title_audition.html'
    out.write_text(html, encoding='utf-8')
    print(f'[TitleAudition] HTML ready -> {out}', flush=True)


def run_i2v_animation(base: str, png_path: Path, poster_name: str, seed: int, width: int, height: int, length: int):
    if not shutil.which('ffmpeg'):
        raise RuntimeError('ffmpeg is required in PATH')
    uploaded = upload_image(base, png_path)
    graph = build_wan22_i2v_graph(uploaded, seed=seed, width=width, height=height, length=length)
    queued = json.loads(comfy_request(
        f'{base}/prompt',
        data=json.dumps({'prompt': graph}).encode('utf-8'),
        headers={'Content-Type': 'application/json'},
    ))
    prompt_id = queued['prompt_id']
    print(f'[Wan2.2-I2V] Queued {prompt_id} ({width}x{height}, {length} frames, seed={seed})', flush=True)

    t0 = time.time()
    deadline = time.monotonic() + 900
    raw_webm = OUT_DIR / f'title_loop_s{seed}_raw.webm'
    final_webm = OUT_DIR / 'title_loop.webm'
    final_frame = OUT_DIR / 'title_loop_midframe.png'

    while time.monotonic() < deadline:
        hist = json.loads(comfy_request(f'{base}/history/{prompt_id}')).get(prompt_id)
        if hist:
            st = hist['status']
            if st['status_str'] != 'success':
                errs = [m for m in st['messages'] if m[0] in {'execution_error', 'execution_interrupted'}]
                raise RuntimeError(f'ComfyUI Wan2.2 failed: {errs or st["status_str"]}')
            gif_list = hist['outputs']['16']['gifs']
            vid = gif_list[0]
            q = urlencode({k: vid[k] for k in ('filename', 'subfolder', 'type') if k in vid})
            raw_webm.write_bytes(comfy_request(f'{base}/view?{q}'))
            # Re-encode smoothly at 1280x720 VP9 high quality for ultra-clean web playback
            subprocess.run([
                'ffmpeg', '-hide_banner', '-nostdin', '-loglevel', 'error', '-y',
                '-i', str(raw_webm),
                '-vf', 'scale=1280:720:flags=lanczos',
                '-c:v', 'libvpx-vp9', '-crf', '24', '-b:v', '0', '-an',
                str(final_webm),
            ], check=True)
            subprocess.run([
                'ffmpeg', '-hide_banner', '-nostdin', '-loglevel', 'error', '-y',
                '-ss', '1.5', '-i', str(final_webm), '-vframes', '1',
                str(final_frame),
            ], check=True)
            print(f'[Wan2.2-I2V] Done in {time.time() - t0:.1f}s -> {final_webm} ({final_webm.stat().st_size // 1024} KB)', flush=True)
            write_audition_html(final_webm.name, poster_name, seed)
            return final_webm
        time.sleep(2)
    raise RuntimeError(f'Wan2.2 timed out after 15 min ({prompt_id})')


def free_vram(base: str):
    try:
        comfy_request(f'{base}/free', data=json.dumps({'unload_models': True, 'free_memory': True}).encode('utf-8'), headers={'Content-Type': 'application/json'})
        print('[ComfyUI] VRAM unloaded.', flush=True)
    except Exception as err:
        print(f'[ComfyUI] /free warning: {err}', flush=True)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--key-art-only', action='store_true')
    p.add_argument('--local-moss', action='store_true', help='Use local ComfyUI 8189 MOSS-Image instead of cloud API')
    p.add_argument('--moss-url', default=LOCAL_MOSS_URL)
    p.add_argument('--animate-only', action='store_true')
    p.add_argument('--url', default='http://127.0.0.1:8188')
    p.add_argument('--seed', type=int, default=20261129)
    p.add_argument('--width', type=int, default=1024)
    p.add_argument('--height', type=int, default=576)
    p.add_argument('--length', type=int, default=49)
    p.add_argument('--free-vram', action='store_true')
    args = p.parse_args()

    png_path = OUT_DIR / ('title_key_art_moss.png' if args.local_moss else 'title_key_art_v2.png')
    if not args.animate_only:
        png_path, _ = (
            generate_key_art_local_moss(args.moss_url.rstrip('/'), seed=args.seed)
            if args.local_moss
            else generate_key_art()
        )
    if not args.key_art_only:
        if not png_path.is_file():
            raise RuntimeError(f'Missing key art at {png_path}; run without --animate-only first')
        poster_name = 'title_key_art_moss.webp' if args.local_moss else 'title_key_art_v2.webp'
        run_i2v_animation(args.url.rstrip('/'), png_path, poster_name=poster_name, seed=args.seed, width=args.width, height=args.height, length=args.length)
        if args.free_vram:
            free_vram(args.url.rstrip('/'))


if __name__ == '__main__':
    main()
