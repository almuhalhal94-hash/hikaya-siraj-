#!/usr/bin/env python3
"""يتأكد أن الرابط العام وصله آخر تعديل: يقارن كل ملفات الكود والمحتوى في main المحلي بما في الرابط.
الاستعمال بعد كل دمج (بعد git pull على main): python3 tools/check_live.py
GitHub Pages ينشر من main تلقائيًّا خلال دقيقة أو دقيقتين؛ إن ظهر فرق فانتظر وأعد التشغيل."""
import subprocess, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

LIVE = 'https://almuhalhal94-hash.github.io/hikaya-siraj-/'
git = lambda *a: subprocess.run(['git', *a], check=True, capture_output=True).stdout
files = git('ls-files', '-z', 'index.html', 'sw.js', 'manifest.webmanifest', 'js', 'css', 'content/*.json', 'assets/icons').decode().split('\0')[:-1]

def same(f):
    try:
        return urllib.request.urlopen(LIVE + urllib.parse.quote(f), timeout=30).read() == git('show', f'HEAD:{f}')
    except OSError:
        return False

with ThreadPoolExecutor(8) as ex:
    old = [f for f, ok in zip(files, ex.map(same, files)) if not ok]
print(f'{len(files) - len(old)} من {len(files)} ملفًا مطابق في {LIVE}')
if old: print('لم تصل بعد:', *old[:20], sep='\n  '); sys.exit(1)
