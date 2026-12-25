import sys
from PIL import Image
n=sys.argv[2:]; ims=[Image.open(f'shots/{x}.jpg') for x in n]; W=2; w,h=ims[0].size
sh=Image.new('RGB',(W*w,((len(n)+W-1)//W)*h))
for i,m in enumerate(ims): sh.paste(m.resize((w,h)),((i%W)*w,(i//W)*h))
sh.save(f'shots/{sys.argv[1]}.jpg',quality=88)
