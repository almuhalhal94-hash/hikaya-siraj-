cd /home/claude/hikaya-siraj-
for s in "$@"; do cp /tmp/al/$s.full.json tools/voice/ && python3 /tmp/al/patch.py $s && python3 tools/voice_build.py build $s /tmp/raw/$s.wav 'راوٍ بصوت طفل بالفصحى (Munsit faseeh: Mayssa، مُعدَّل الطبقة)' 2>&1 | grep -v حكاية، && python3 tools/voice_recite.py $s 2>&1 | tail -4; done
