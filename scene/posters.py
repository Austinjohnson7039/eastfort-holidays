# Shrinks the double-size stills in shots/posters (made by posters() on lab.html) into the pictures the page uses.
import glob, os
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
def one(f):
    n = os.path.basename(f); im = Image.open(f).convert('RGB'); tall = '-tall' in n
    im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS); im.save(f'public/posters/{n}', quality=76 if tall else 80, method=6)
    return f"{n} {im.size} {os.path.getsize(f'public/posters/{n}') // 1024} KB"
with ThreadPoolExecutor(4) as p: print(*p.map(one, sorted(glob.glob('shots/posters/*.webp'))), sep='\n')
