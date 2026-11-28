"""Build the high-resolution scarf textures from ChatGPT's hi-res art.

    python tools/build_scarf_hires.py

Reads assets/source/rosie-scarf-hires.png (RGBA), rosie-scarf-hires-normal.png (RGB) and rosie-scarf-hires-shadow.png
(grey: white lit, dark where the orb's light can't reach), all 6144x4096 and framed like the 1536x1024 base art, and
writes to assets/base/ scarf-unlit, scarf-normal and scarf-shadow .webp at three sizes:
  (no suffix)  1536x1024 (the base size, so every size shows the same scarf)
  @2x          3072x2048
  @4x          6144x4096
The page starts on the base art and loads a bigger set only when the screen (and the zoom) is big enough to show
the difference (see src/rosie/scarf.js). The painted lit / bright images and the reach mask stay at the base size:
the lit ones only exist at that size, and the mask is soft anyway.
Run it after tools/scarf_normals.py (which writes the base normal from the old art, and the reach mask).
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC, OUT = ROOT / 'assets/source', ROOT / 'assets/base'

art = Image.open(SRC / 'rosie-scarf-hires.png').convert('RGBA')
normal = Image.open(SRC / 'rosie-scarf-hires-normal.png').convert('RGB')
shadow = Image.open(SRC / 'rosie-scarf-hires-shadow.png').convert('L')
for scale in (1, 2, 4):
    size = (1536 * scale, 1024 * scale)
    for name, img, q in (('unlit', art, 90), ('normal', normal, 92), ('shadow', shadow, 90)):
        out = OUT / f'scarf-{name}{"" if scale == 1 else f"@{scale}x"}.webp'
        (img if img.size == size else img.resize(size, Image.LANCZOS)).save(out, quality=q, method=6, exact=name == 'normal')
        print('wrote', out, f'{out.stat().st_size / 1e6:.1f} MB')
