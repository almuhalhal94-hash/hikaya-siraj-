#!/usr/bin/env python3
"""يبني content/catalog.json: فهرس خفيف للحكايات (العنوان والشاهد والدرس والمصادر ومشهد الغلاف ورسم الشاهد)
تقرؤه المكتبة وخزانة الشهود وصفحة الأهالي بدل stories.json وscenes.json الثقيلين (السرعة على الجوال).
لا يُعدَّل باليد؛ أعد تشغيله بعد أي حكاية جديدة: python3 tools/catalog_build.py"""
import json
from pathlib import Path

stories = json.loads(Path('content/stories.json').read_text())['stories']
scenes = json.loads(Path('content/scenes.json').read_text())
voice = json.loads(Path('content/voice.json').read_text())
def voiced(sid):  # الصوت يُحسب من الملفات الموجودة فعلًا: كل المشاهد مسجَّلة وملفاتها في المستودع
    sc = (voice.get(sid) or {}).get('scenes') or []
    return bool(sc) and all(Path(c['src']).is_file() for c in sc)
FALLBACK = {'set': 'mountain', 'state': {'time': 'night', 'cave': 'dim'}, 'camera': {'from': [600, 430, 760], 'to': [610, 340, 520], 'dur': 16}}
out = []
def ask(s):  # «سؤال المائدة» لصفحة الأهالي: سؤال الاختيار في الحكاية وجوابه الصحيح
    c = s.get('choice') or {}
    a = next((o['text'] for o in c.get('options', []) if o.get('correct')), '')
    return {'q': c['question'], 'a': a} if c.get('question') and a else None
for s in stories:
    d = scenes.get(s['id'], {})
    sc = d.get('scenes') or []
    i = d.get('thumb') or 0
    th = sc[i] if i < len(sc) else FALLBACK  # كما في المكتبة: مشهد الغلاف أو مشهد احتياطي
    out.append({'id': s['id'], 'title': s['title'], 'witness': s['witness'], 'lesson': s['lesson'], 'sources': s['sources'],
                'ask': ask(s), 'thumb': {k: th[k] for k in ('set', 'state', 'camera') if k in th}, 'art': d.get('witness'), 'voice': voiced(s['id'])})
Path('content/catalog.json').write_text(json.dumps({'_note': 'مولَّد بـ tools/catalog_build.py من stories.json وscenes.json؛ لا يُعدَّل باليد.', 'stories': out}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
print(len(out), 'حكاية،', sum(x['voice'] for x in out), 'منها بتعليق صوتي')
