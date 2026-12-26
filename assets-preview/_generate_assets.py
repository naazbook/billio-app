"""
Billio — Team 2 Asset & Splash Video Generator
Outputs all shipping assets to assets-preview/ (no app code touched until approval).
"""
import math
import os
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

SRC_LOGO = Path(r"C:/Users/USER/.gemini/antigravity/brain/f09f8187-0634-4a93-9f1b-380810eaa438/.user_uploaded/media_1798204927372_7448822a.jpg")
OUT_DIR = Path(r"C:/Users/USER/.gemini/antigravity/scratch/billio/assets-preview")
FRAMES_DIR = OUT_DIR / "_splash_frames"
OUT_DIR.mkdir(parents=True, exist_ok=True)
FRAMES_DIR.mkdir(parents=True, exist_ok=True)

OBSIDIAN = (9, 9, 11)
CHARCOAL = (24, 24, 28)
WHITE = (255, 255, 255)
MUTED = (161, 161, 170)

def load_font(size: int, bold: bool = False):
    candidates = [
        r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
        r"C:\Windows\Fonts\calibrib.ttf" if bold else r"C:\Windows\Fonts\calibri.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()

def load_mono_font(size: int):
    for path in [r"C:\Windows\Fonts\consola.ttf", r"C:\Windows\Fonts\cour.ttf"]:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return load_font(size)

def make_radial_bg(w: int, h: int, center_rgb=(30, 30, 34), edge_rgb=OBSIDIAN, radius_factor=0.62) -> Image.Image:
    # Fast radial gradient by rendering smaller then upscaling smoothly
    sw, sh = max(256, w // 4), max(256, h // 4)
    img = Image.new("RGB", (sw, sh), edge_rgb)
    px = img.load()
    cx, cy = sw / 2.0, sh / 2.0
    max_d = math.hypot(sw, sh) * 0.5 * radius_factor
    for y in range(sh):
        dy = y - cy
        for x in range(sw):
            dx = x - cx
            t = min(1.0, math.hypot(dx, dy) / max_d)
            t = t * t * (3.0 - 2.0 * t)  # smoothstep
            r = int(center_rgb[0] + (edge_rgb[0] - center_rgb[0]) * t)
            g = int(center_rgb[1] + (edge_rgb[1] - center_rgb[1]) * t)
            b = int(center_rgb[2] + (edge_rgb[2] - center_rgb[2]) * t)
            px[x, y] = (r, g, b)
    return img.resize((w, h), Image.Resampling.LANCZOS)

def extract_receipt_rgba(src: Image.Image) -> Image.Image:
    """Extract the crisp white 3D receipt icon from the dark obsidian background."""
    rgb = src.convert("RGB")
    w, h = rgb.size
    rgba = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sp = rgb.load()
    dp = rgba.load()

    # Receipt is bright white against a very dark background (~10-45 luma)
    # Soft threshold preserves smooth anti-aliased edges and folded-corner shading
    for y in range(h):
        for x in range(w):
            r, g, b = sp[x, y]
            luma = 0.299 * r + 0.587 * g + 0.114 * b
            if luma < 52:
                a = 0
            elif luma > 135:
                a = 255
            else:
                a = int((luma - 52) / (135 - 52) * 255)
            dp[x, y] = (r, g, b, a)

    # Second pass: keep dark cut-out lines INSIDE the receipt opaque as dark? No — make them
    # transparent so the glossy white receipt floats cleanly over any dark radial gradient
    # with zero rectangular dark box beneath the serrated bottom edge.
    bbox = rgba.getbbox()
    if bbox:
        rgba = rgba.crop(bbox)
    return rgba

def generate_assets():
    raw = Image.open(SRC_LOGO).convert("RGB")
    receipt_rgba = extract_receipt_rgba(raw)

    # 1. Master App Icon (1024x1024 PNG) - exact match to uploaded logo, crisp full-bleed square
    master = raw.resize((1024, 1024), Image.Resampling.LANCZOS)
    master.save(OUT_DIR / "billio-icon-1024.png", "PNG", optimize=True)

    # 2. iOS Apple Touch Icon (180x180 PNG) - opaque full-bleed
    master.resize((180, 180), Image.Resampling.LANCZOS).save(
        OUT_DIR / "apple-touch-icon-180.png", "PNG", optimize=True
    )

    # 3. PWA Icons (192x192, 512x512 PNG)
    master.resize((192, 192), Image.Resampling.LANCZOS).save(
        OUT_DIR / "pwa-icon-192.png", "PNG", optimize=True
    )
    master.resize((512, 512), Image.Resampling.LANCZOS).save(
        OUT_DIR / "pwa-icon-512.png", "PNG", optimize=True
    )

    # 4. Android Notification Small Icon (96x96 PNG) - pure white monochrome silhouette, transparent bg
    notif_size = 96
    notif_canvas = Image.new("RGBA", (notif_size, notif_size), (0, 0, 0, 0))
    # Draw crisp vector-aligned receipt glyph at 4x supersampling for clean AA
    ss = 4
    s = notif_size * ss
    glyph = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glyph)
    # Receipt body coordinates matching uploaded mark
    pad_x, top, bot = 84, 48, 336
    rx = s - pad_x
    fold = 82
    r_corner = 26
    # Outer body polygon with folded corner cut + 4 serrated teeth at bottom
    pts = [
        (pad_x + r_corner, top),
        (rx - fold, top),
        (rx - fold, top + fold),
        (rx, top + fold),
        (rx, bot - 20),
    ]
    # Serrated bottom edge (4 valleys / 5 peaks across width)
    width = rx - pad_x
    steps = 8
    for i in range(steps + 1):
        px_i = rx - (width * i / steps)
        py_i = bot if (i % 2 == 0) else (bot - 22)
        pts.append((px_i, py_i))
    pts.extend([
        (pad_x, top + r_corner),
    ])
    gd.polygon(pts, fill=(255, 255, 255, 255))
    gd.ellipse([pad_x, top, pad_x + 2 * r_corner, top + 2 * r_corner], fill=(255, 255, 255, 255))
    # Folded top-right triangle flap (with tiny gap)
    gap = 12
    gd.polygon([(rx - fold + gap, top), (rx, top + fold - gap), (rx - fold + gap, top + fold - gap)], fill=(255, 255, 255, 255))
    # Three transparent horizontal pill cutouts
    for ly in (164, 212, 260):
        gd.rounded_rectangle([pad_x + 42, ly, rx - 42, ly + 22], radius=11, fill=(0, 0, 0, 0))
    notif_canvas = glyph.resize((notif_size, notif_size), Image.Resampling.LANCZOS)
    notif_canvas.save(OUT_DIR / "android-notification-96.png", "PNG", optimize=True)

    # 5. Splash Screen (2732x2732 PNG)
    splash = make_radial_bg(2732, 2732, center_rgb=(28, 28, 32), edge_rgb=OBSIDIAN, radius_factor=0.52)
    sd = ImageDraw.Draw(splash, "RGBA")
    cx, cy = 1366, 1280
    # Delicate concentric hairline obsidian rings matching Image 2 luxury aesthetic
    for rad, alpha in [(420, 28), (620, 18), (860, 10)]:
        sd.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], outline=(255, 255, 255, alpha), width=2)
    # Place extracted glossy receipt with soft drop shadow
    icon_target = 480
    scale = icon_target / max(receipt_rgba.size)
    iw, ih = int(receipt_rgba.width * scale), int(receipt_rgba.height * scale)
    icon_sm = receipt_rgba.resize((iw, ih), Image.Resampling.LANCZOS)
    # Pad alpha before blurring so the shadow never clips at the icon bounding box
    pad_s = 90
    s_padded = Image.new("L", (iw + pad_s * 2, ih + pad_s * 2), 0)
    s_padded.paste(icon_sm.split()[3], (pad_s, pad_s))
    shadow_alpha = s_padded.filter(ImageFilter.GaussianBlur(36)).point(lambda p: int(p * 0.65))
    shadow = Image.new("RGBA", shadow_alpha.size, (0, 0, 0, 255))
    shadow.putalpha(shadow_alpha)
    splash_rgba = splash.convert("RGBA")
    splash_rgba.alpha_composite(shadow, (cx - iw // 2 - pad_s, cy - ih // 2 - pad_s + 28))
    splash_rgba.alpha_composite(icon_sm, (cx - iw // 2, cy - ih // 2))
    splash = splash_rgba.convert("RGB")
    sd = ImageDraw.Draw(splash, "RGBA")
    # Wordmark beneath
    word_font = load_font(120, bold=True)
    sub_font = load_mono_font(30)
    wt = "Billio"
    wb = sd.textbbox((0, 0), wt, font=word_font)
    sd.text((cx - (wb[2] - wb[0]) // 2, cy + ih // 2 + 95), wt, font=word_font, fill=(250, 250, 250, 255))
    st = "RECEIPT  ·  DISPATCH"
    sb = sd.textbbox((0, 0), st, font=sub_font)
    sd.text((cx - (sb[2] - sb[0]) // 2, cy + ih // 2 + 245), st, font=sub_font, fill=(113, 113, 122, 255))
    splash.save(OUT_DIR / "billio-splash-2732.png", "PNG", optimize=True)

    # 6. Social Share OG Image (1200x630 PNG)
    og = make_radial_bg(1200, 630, center_rgb=(28, 28, 32), edge_rgb=OBSIDIAN, radius_factor=0.68)
    od = ImageDraw.Draw(og, "RGBA")
    # Hairline outer inset frame
    od.rounded_rectangle([28, 28, 1172, 602], radius=32, outline=(255, 255, 255, 28), width=1)
    # Subtle concentric rings behind icon on right side
    rcx, rcy = 910, 315
    for rad, alpha in [(175, 28), (240, 16)]:
        od.ellipse([rcx - rad, rcy - rad, rcx + rad, rcy + rad], outline=(255, 255, 255, alpha), width=1)
    og_icon_h = 260
    os_scale = og_icon_h / receipt_rgba.height
    oiw, oih = int(receipt_rgba.width * os_scale), og_icon_h
    o_icon = receipt_rgba.resize((oiw, oih), Image.Resampling.LANCZOS)
    pad_o = 64
    o_padded = Image.new("L", (oiw + pad_o * 2, oih + pad_o * 2), 0)
    o_padded.paste(o_icon.split()[3], (pad_o, pad_o))
    osh_alpha = o_padded.filter(ImageFilter.GaussianBlur(24)).point(lambda p: int(p * 0.65))
    osh = Image.new("RGBA", osh_alpha.size, (0, 0, 0, 255))
    osh.putalpha(osh_alpha)
    og_rgba = og.convert("RGBA")
    og_rgba.alpha_composite(osh, (rcx - oiw // 2 - pad_o, rcy - oih // 2 - pad_o + 18))
    og_rgba.alpha_composite(o_icon, (rcx - oiw // 2, rcy - oih // 2))
    og = og_rgba.convert("RGB")
    od = ImageDraw.Draw(og, "RGBA")
    # Left editorial copy
    pill_font = load_mono_font(16)
    h1_font = load_font(86, bold=True)
    desc_font = load_font(26, bold=False)
    od.rounded_rectangle([84, 152, 316, 188], radius=18, fill=(255, 255, 255, 16), outline=(255, 255, 255, 36), width=1)
    od.ellipse([100, 166, 108, 174], fill=(34, 197, 94, 255))
    od.text((118, 161), "ZERO-VPS DISPATCH", font=pill_font, fill=(228, 228, 231, 255))
    od.text((82, 212), "Billio", font=h1_font, fill=(250, 250, 250, 255))
    od.text((84, 330), "Instant receipts & dispatch updates", font=desc_font, fill=(161, 161, 170, 255))
    od.text((84, 368), "for modern book distributors.", font=desc_font, fill=(161, 161, 170, 255))
    od.text((84, 466), "iOS PWA  ·  Android APK  ·  billio.app/join", font=pill_font, fill=(113, 113, 122, 255))
    og.save(OUT_DIR / "billio-og-1200x630.png", "PNG", optimize=True)

    # 7. Wordmark Logo SVG
    wordmark_svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 88" fill="none">
  <defs>
    <linearGradient id="wm-body" x1="14" y1="8" x2="62" y2="80" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" />
      <stop offset="68%" stop-color="#F4F4F5" />
      <stop offset="100%" stop-color="#D4D4D8" />
    </linearGradient>
    <linearGradient id="wm-fold" x1="44" y1="8" x2="64" y2="28" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#E4E4E7" />
      <stop offset="100%" stop-color="#A1A1AA" />
    </linearGradient>
    <filter id="wm-shadow" x="0" y="0" width="84" height="92" filterUnits="userSpaceOnUse">
      <feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#000000" flood-opacity="0.45" />
    </filter>
  </defs>
  <rect width="360" height="88" rx="20" fill="#09090B" />
  <rect x="0.75" y="0.75" width="358.5" height="86.5" rx="19.25" stroke="rgba(255,255,255,0.12)" stroke-width="1.5" />
  <g transform="translate(22, 10)" filter="url(#wm-shadow)">
    <path d="M8 10C8 6.686 10.686 4 14 4H39L54 19V60L48.25 65L42.5 60L36.75 65L31 60L25.25 65L19.5 60L13.75 65L8 60V10Z" fill="url(#wm-body)" />
    <path d="M39 4V14C39 16.761 41.239 19 44 19H54L39 4Z" fill="url(#wm-fold)" />
    <rect x="16" y="29" width="29" height="4.2" rx="2.1" fill="#09090B" />
    <rect x="16" y="38.5" width="29" height="4.2" rx="2.1" fill="#18181B" fill-opacity="0.82" />
    <rect x="16" y="48" width="29" height="4.2" rx="2.1" fill="#18181B" fill-opacity="0.62" />
  </g>
  <text x="98" y="57" fill="#FAFAFA" font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="42" font-weight="600" letter-spacing="-1.6">Billio</text>
  <circle cx="222" cy="49" r="3.5" fill="#22C55E" />
  <text x="234" y="54" fill="#71717A" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="13" letter-spacing="1.4">DISPATCH</text>
</svg>
"""
    (OUT_DIR / "billio-wordmark.svg").write_text(wordmark_svg, encoding="utf-8")

    # 8. MPEG/MP4 Splash Screen Video Transition (1080x1920, 30fps, 84 frames = 2.8s)
    vw, vh = 1080, 1920
    fps = 30
    total_frames = 84
    base_bg = make_radial_bg(vw, vh, center_rgb=(28, 28, 32), edge_rgb=OBSIDIAN, radius_factor=0.58)
    v_cx, v_cy = vw // 2, vh // 2 - 60

    icon_base_h = 310
    v_scale = icon_base_h / receipt_rgba.height
    viw, vih = int(receipt_rgba.width * v_scale), icon_base_h
    icon_base = receipt_rgba.resize((viw, vih), Image.Resampling.LANCZOS)

    title_font = load_font(92, bold=True)
    mono_font = load_mono_font(22)

    def ease_out_cubic(t: float) -> float:
        t = max(0.0, min(1.0, t))
        return 1.0 - (1.0 - t) ** 3

    def ease_in_out(t: float) -> float:
        t = max(0.0, min(1.0, t))
        return t * t * (3.0 - 2.0 * t)

    for i in range(total_frames):
        t = i / (total_frames - 1)  # 0..1
        frame = base_bg.copy().convert("RGBA")
        overlay = Image.new("RGBA", (vw, vh), (0, 0, 0, 0))
        d = ImageDraw.Draw(overlay)

        # Ring expansion (0.0 .. 0.65)
        ring_p = ease_out_cubic(t / 0.65)
        for base_r, max_a in [(220, 42), (320, 26), (440, 14)]:
            r = int(base_r * (0.68 + 0.36 * ring_p))
            fade_out = 1.0 - ease_in_out((t - 0.78) / 0.22) if t > 0.78 else 1.0
            a = int(max_a * min(1.0, t / 0.28) * fade_out)
            if a > 0:
                d.ellipse([v_cx - r, v_cy - r, v_cx + r, v_cy + r], outline=(255, 255, 255, a), width=2)

        # Subtle top glow pulse behind receipt
        glow_p = ease_in_out(t / 0.5)
        glow_r = int(200 + 60 * glow_p)
        glow_a = int(22 * glow_p * (1.0 - ease_in_out((t - 0.8) / 0.2) if t > 0.8 else 1.0))
        if glow_a > 0:
            glow_layer = Image.new("RGBA", (vw, vh), (0, 0, 0, 0))
            gd = ImageDraw.Draw(glow_layer)
            gd.ellipse([v_cx - glow_r, v_cy - glow_r, v_cx + glow_r, v_cy + glow_r], fill=(255, 255, 255, glow_a))
            glow_layer = glow_layer.filter(ImageFilter.GaussianBlur(70))
            frame = Image.alpha_composite(frame, glow_layer)

        # Icon rise + scale settle (0.08 .. 0.55)
        if t >= 0.06:
            ip = ease_out_cubic((t - 0.06) / 0.46)
            sc = 0.82 + 0.18 * ip
            dy = int(52 * (1.0 - ip))
            fade = min(1.0, (t - 0.06) / 0.22)
            if t > 0.82:
                fade *= 1.0 - ease_in_out((t - 0.82) / 0.18)

            cw, ch = max(1, int(viw * sc)), max(1, int(vih * sc))
            cur_icon = icon_base.resize((cw, ch), Image.Resampling.LANCZOS)
            alpha_ch = cur_icon.split()[3].point(lambda p: int(p * fade))
            cur_icon.putalpha(alpha_ch)

            # Soft drop shadow (padded to avoid clipping box)
            sh_pad = 56
            sh_raw = Image.new("L", (cw + sh_pad * 2, ch + sh_pad * 2), 0)
            sh_raw.paste(alpha_ch, (sh_pad, sh_pad))
            sh_a = sh_raw.filter(ImageFilter.GaussianBlur(24)).point(lambda p: int(p * 0.65))
            sh = Image.new("RGBA", sh_a.size, (0, 0, 0, 255))
            sh.putalpha(sh_a)

            ix = v_cx - cw // 2
            iy = v_cy - ch // 2 + dy
            frame.alpha_composite(sh, (ix - sh_pad, iy - sh_pad + 20))
            frame.alpha_composite(cur_icon, (ix, iy))

        # Wordmark + subtitle reveal (0.34 .. 0.68)
        if t >= 0.34:
            wp = ease_out_cubic((t - 0.34) / 0.32)
            w_dy = int(28 * (1.0 - wp))
            w_fade = wp * (1.0 - ease_in_out((t - 0.82) / 0.18) if t > 0.82 else 1.0)
            wa = int(255 * w_fade)
            sa = int(145 * w_fade)

            wt = "Billio"
            wb = d.textbbox((0, 0), wt, font=title_font)
            d.text((v_cx - (wb[2] - wb[0]) // 2, v_cy + vih // 2 + 54 + w_dy), wt, font=title_font, fill=(250, 250, 250, wa))

            st = "RECEIPT  ·  DISPATCH"
            sb = d.textbbox((0, 0), st, font=mono_font)
            d.text((v_cx - (sb[2] - sb[0]) // 2, v_cy + vih // 2 + 168 + w_dy), st, font=mono_font, fill=(161, 161, 170, sa))

        frame = Image.alpha_composite(frame, overlay).convert("RGB")
        # Gentle fade from/to pure obsidian on very first/last frames
        if t < 0.08:
            frame = ImageEnhance.Brightness(frame).enhance(t / 0.08)
        elif t > 0.88:
            frame = ImageEnhance.Brightness(frame).enhance(max(0.0, 1.0 - (t - 0.88) / 0.12))

        frame.save(FRAMES_DIR / f"frame_{i:04d}.png", "PNG")

    # Encode MP4 (H.264, widely supported in Android/iOS/Web)
    mp4_path = OUT_DIR / "billio-splash-transition.mp4"
    subprocess.run(
        [
            "ffmpeg", "-y", "-framerate", str(fps),
            "-i", str(FRAMES_DIR / "frame_%04d.png"),
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18",
            "-movflags", "+faststart",
            str(mp4_path),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    # Also encode true MPEG-2 (.mpg) container
    mpg_path = OUT_DIR / "billio-splash-transition.mpg"
    subprocess.run(
        [
            "ffmpeg", "-y", "-framerate", str(fps),
            "-i", str(FRAMES_DIR / "frame_%04d.png"),
            "-c:v", "mpeg2video", "-q:v", "3", "-pix_fmt", "yuv420p",
            str(mpg_path),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    # Clean up temp frames
    for f in FRAMES_DIR.glob("*.png"):
        f.unlink()
    FRAMES_DIR.rmdir()

    print("GENERATED_ASSETS:")
    for p in sorted(OUT_DIR.iterdir()):
        print(f"  {p.name} ({p.stat().st_size:,} bytes)")

if __name__ == "__main__":
    generate_assets()
