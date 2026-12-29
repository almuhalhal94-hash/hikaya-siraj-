D=/tmp/claude-tool-results/b5fca5f9-89d7-5e30-b8ca-4310057cd684
for f in $D/*.mp3; do [ -e "$f" ] && [ ! -e "${f%.mp3}.wav" ] && ffmpeg -loglevel error -y -i "$f" -ar 24000 -ac 1 "${f%.mp3}.wav"; done
timeout 500 python3 /tmp/al/got.py | tail -3
