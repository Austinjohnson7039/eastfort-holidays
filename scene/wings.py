"""Wall art for the side of the house: the left wing from the resort's own backdrop, mirrored, with plain brick where the visitor stands."""
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
im = Image.open('refs/11-wings.jpg').convert('RGB'); W, H = im.size; AX = 972
m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).polygon([(930, 1207), (850, 1207), (862, 1000), (858, 900), (820, 820), (792, 720), (792, 640), (822, 585), (888, 556), (935, 528), (938, 430), (958, 350), (1010, 300), (W, 280), (W, 1207)], fill=255)
k = np.asarray(m.filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(17)))[..., None] / 255.
a = np.asarray(im) / 255.; yy, xx = np.mgrid[0:H, 0:W]
row = (yy // 47).astype(int); gx = (xx + np.where(row % 2, 55, 0)) % 110; gy = yy % 47; mort = np.clip(np.minimum(np.minimum(gx, 110 - gx), np.minimum(gy, 47 - gy)) / 5., 0, 1)
rng = np.random.default_rng(3); tone = rng.uniform(.82, 1.16, (60, 40))[row % 60, ((xx + np.where(row % 2, 55, 0)) // 110) % 40]; n = np.asarray(Image.fromarray((rng.random((H // 6, W // 6)) * 255).astype('uint8')).resize((W, H), Image.BICUBIC)) / 255.
keys = [(300, (.10, .42, .70)), (430, (.09, .33, .60)), (560, (.17, .20, .47)), (720, (.24, .11, .36)), (900, (.27, .07, .25)), (1207, (.13, .05, .12))]
base = np.stack([np.interp(yy, [q[0] for q in keys], [q[1][c] for q in keys]) for c in range(3)], -1); near = np.clip(1.15 - np.abs(xx - AX) / 330., .55, 1.15)[..., None]
fill = np.clip(base * near * (tone * (.62 + .38 * mort) * (.85 + .3 * n))[..., None], 0, 1)
L = (a * (1 - k) + fill * k)[:, 24:AX]; full = np.clip((np.concatenate([L, L[:, ::-1]], 1) - .012) * 1.06, 0, 1)
out = Image.fromarray((full * 255).astype('uint8')).crop((0, 0, full.shape[1], 1190)).resize((1400, 879), Image.LANCZOS); out.save('public/tex/wings.webp', quality=84, method=6); out.resize((900, 565)).save('shots/wings.jpg')
