#!/usr/bin/env python3
"""يبني نموذج «سمّعني» في assets/asr/ من نموذج ترتيل المفتوح tarteel-ai/whisper-base-ar-quran (Apache-2.0)
بنسخته ONNX في eventhorizon0/tarteel-ai-onnx-whisper-base-ar-quran (نسخة مثبّتة برقمها). ثلاثة تعديلات للسرعة، والدقة نفسها:
1. encoder.onnx: المشفّر (q4) يقبل طولًا متغيّرًا بدل ٣٠ ثانية ثابتة (يُقصّ جدول المواضع على طول المقطع).
2. cross_kv.onnx: مفاتيح انتباه المشفّر للطبقات الست تُحسب مرة واحدة لكل مقطع (مستخرجة من المفكّك نفسه بأوزانه).
3. decoder.onnx: المفكّك بذاكرة الخطوات (decoder_with_past، مكمَّم) ومفرداته مقصورة على رموز الحروف العربية
   والرموز الخاصة، فلا تُحسب ٥١٨٦٥ احتمالًا في كل خطوة. vocab.json: [[الرقم الأصلي، نص الرمز]…] بترتيب المفكّك.
الاستعمال من جذر المستودع: python3 tools/asr_build.py (يحتاج onnx وonnxruntime وnumpy)"""
import json, os, ssl, urllib.request
from pathlib import Path
import numpy as np, onnx
from onnx import helper, numpy_helper, TensorProto

SRC = 'https://huggingface.co/eventhorizon0/tarteel-ai-onnx-whisper-base-ar-quran/resolve/86aa2ae915f3b11c60b4c031774a7b5123477ba5/onnx/'
CACHE = Path('/tmp/asr-cache'); OUT = Path('assets/asr')
ctx = ssl.create_default_context(cafile='/root/.ccr/ca-bundle.crt') if os.path.exists('/root/.ccr/ca-bundle.crt') else ssl.create_default_context()
op = urllib.request.build_opener(urllib.request.ProxyHandler(), urllib.request.HTTPSHandler(context=ctx))

def get(name):
    p = CACHE / name
    if not p.exists():
        p.parent.mkdir(parents=True, exist_ok=True)
        with op.open(urllib.request.Request(SRC + name, headers={'User-Agent': 'Mozilla/5.0'}), timeout=600) as r: p.write_bytes(r.read())
    return str(p)

def encoder():
    m = onnx.load(get('encoder_model_q4.onnx')); g = m.graph
    add = next(n for n in g.node if n.name == '/Add_2'); pe = next(x for x in add.input if x in {i.name for i in g.initializer})
    other = next(x for x in add.input if x != pe)
    i = list(g.node).index(add)
    for k, n in enumerate([helper.make_node('Shape', [other], ['pe_shape']), helper.make_node('Gather', ['pe_shape', 'pe_one'], ['pe_len'], axis=0),
                           helper.make_node('Slice', [pe, 'pe_zero', 'pe_len', 'pe_zero'], ['pe_sliced'])]): g.node.insert(i + k, n)
    g.initializer.extend([helper.make_tensor('pe_one', TensorProto.INT64, [1], [1]), helper.make_tensor('pe_zero', TensorProto.INT64, [1], [0])])
    add.input[list(add.input).index(pe)] = 'pe_sliced'
    for d, name in ((g.input[0].type.tensor_type.shape.dim[2], 'frames'), (g.output[0].type.tensor_type.shape.dim[1], 'enc_len')): d.ClearField('dim_value'); d.dim_param = name
    onnx.checker.check_model(m); onnx.save(m, OUT / 'encoder.onnx')

def cross_kv():
    m = onnx.load(get('decoder_model_quantized.onnx')); g = m.graph
    by = {n.name: n for n in g.node}; inits = {i.name: i for i in g.initializer}
    nodes, used, outs = [helper.make_node('DynamicQuantizeLinear', ['encoder_hidden_states'], ['eq', 'es', 'ez'])], set(), []
    for i in range(6):
        for kind, p in (('key', 'k'), ('value', 'v')):
            base = f'/model/decoder/layers.{i}/encoder_attn/{p}_proj/'; t = f'L{i}{p}'
            mm = by[base + 'MatMul_quant']; ws = next(x for x in by[base + 'MatMul_quant_scales_mul'].input if x in inits)
            used.update([mm.input[1], mm.input[3], ws])
            nodes += [helper.make_node('MatMulInteger', ['eq', mm.input[1], 'ez', mm.input[3]], [t + 'i']), helper.make_node('Cast', [t + 'i'], [t + 'f'], to=TensorProto.FLOAT),
                      helper.make_node('Mul', ['es', ws], [t + 's']), helper.make_node('Mul', [t + 'f', t + 's'], [t + 'm'])]
            cur = t + 'm'
            if base + 'Add' in by:
                b = next(x for x in by[base + 'Add'].input if x in inits); used.add(b)
                nodes.append(helper.make_node('Add', [b, cur], [t + 'b'])); cur = t + 'b'
            o = f'present.{i}.encoder.{kind}'
            nodes += [helper.make_node('Reshape', [cur, 'kv_shape'], [t + 'r']), helper.make_node('Transpose', [t + 'r'], [o], perm=[0, 2, 1, 3])]
            outs.append(helper.make_tensor_value_info(o, TensorProto.FLOAT, [1, 8, 'enc_len', 64]))
    graph = helper.make_graph(nodes, 'cross_kv', [helper.make_tensor_value_info('encoder_hidden_states', TensorProto.FLOAT, [1, 'enc_len', 512])], outs,
                              [inits[x] for x in sorted(used)] + [helper.make_tensor('kv_shape', TensorProto.INT64, [4], [1, -1, 8, 64])])
    mm = helper.make_model(graph, opset_imports=m.opset_import); mm.ir_version = m.ir_version
    onnx.checker.check_model(mm); onnx.save(mm, OUT / 'cross_kv.onnx')

def decoder():
    vocab = json.loads(Path(get('vocab.json')).read_text()); voc = {v: k for k, v in vocab.items()}
    bs = list(range(33, 127)) + list(range(161, 173)) + list(range(174, 256)); cs = bs[:]; n = 0
    for b in range(256):
        if b not in bs: bs.append(b); cs.append(256 + n); n += 1
    u2b = {chr(c): b for b, c in zip(bs, cs)}
    keep = {50257, 50258, 50272, 50359, 50363, 220}
    for i in range(50257):
        b = bytes(u2b[c] for c in voc[i]); body = b[1:] if b[:1] == b' ' else b
        if body and all(0x80 <= x <= 0xBF or 0xD8 <= x <= 0xDB for x in body): keep.add(i)  # بايتات الحروف العربية فقط
    S = sorted(keep)
    m = onnx.load(get('decoder_with_past_model_quantized.onnx')); g = m.graph
    for init in g.initializer:
        if init.name == 'model.decoder.embed_tokens.weight_quantized': init.CopyFrom(numpy_helper.from_array(numpy_helper.to_array(init)[S], init.name))
    vi = [v for v in g.value_info if not v.name.startswith('model.decoder.embed_tokens.weight_transposed')]
    del g.value_info[:]; g.value_info.extend(vi)
    d = next(o for o in g.output if o.name == 'logits').type.tensor_type.shape.dim[2]; d.ClearField('dim_value'); d.dim_param = 'vocab'
    onnx.checker.check_model(m); onnx.save(m, OUT / 'decoder.onnx')
    (OUT / 'vocab.json').write_text(json.dumps([[i, voc.get(i, '')] for i in S], ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    return len(S)

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    encoder(); cross_kv(); n = decoder()
    print('المفردات:', n, '—', {f.name: f.stat().st_size for f in OUT.iterdir()})
