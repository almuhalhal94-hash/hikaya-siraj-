#!/usr/bin/env python3
"""يجهّز نموذج التجويد لـ«سمّعني»: Hisnlabs/tajweed-v2 (رخصة Apache-2.0) + رأس التفخيم والترقيق.

  python3 tools/tajweed_model.py <model-int8.onnx> <model.safetensors>   ← من huggingface.co/Hisnlabs/tajweed-v2

النسخة المكمَّمة المنشورة تُخرج الأصوات فقط؛ والأوزان الكاملة فيها رأس للصفات. ننقل رأس tafkheem_or_taqeeq
(طبقة خطية 512×4) إلى النسخة المكمَّمة فتخرج معه log-prob: فراغ، مفخّم، مرقّق، مفخّم تفخيمًا يسيرًا.
الأوزان المستعملة الآن مدرَّبة تدريبًا إضافيًا (tools/tajweed_train.py ثم tools/tajweed_weights.py) قبل هذه الخطوة.
الناتج assets/tajweed/stream2.onnx (٢٣ م.ب). يحتاج: onnx، safetensors، numpy.
"""
import sys, pathlib, onnx, numpy as np
from onnx import helper as H, numpy_helper as N, TensorProto as T
from safetensors.numpy import load_file

root = pathlib.Path(__file__).resolve().parent.parent
m = onnx.load(sys.argv[1]); g = m.graph; w = load_file(sys.argv[2])
hidden = '/layer_norm/LayerNormalization_output_0'
g.initializer.extend([N.from_array(w['heads.tafkheem_or_taqeeq.weight'].T.copy(), 'taf_w'), N.from_array(w['heads.tafkheem_or_taqeeq.bias'].copy(), 'taf_b')])
g.node.extend([H.make_node('MatMul', [hidden, 'taf_w'], ['taf_m']), H.make_node('Add', ['taf_m', 'taf_b'], ['taf_l']), H.make_node('LogSoftmax', ['taf_l'], ['tafkhim'], axis=-1)])
g.output.append(H.make_tensor_value_info('tafkhim', T.FLOAT, ['batch', 'frames', 4]))
# ConvInteger غير موجودة في onnxruntime-web: تصير Conv عادية بأوزان تُفكّ عند التحميل (الحجم نفسه)
init = {i.name: i for i in g.initializer}; make = {o: n for n in g.node for o in n.output}
for n in [n for n in g.node if n.op_type == 'ConvInteger']:
    cast = next(x for x in g.node if n.output[0] in x.input); mul = next(x for x in g.node if cast.output[0] in x.input)
    wname = n.input[1]; base = wname.removesuffix('_quantized')
    fin = make[n.input[0]].input[0]
    new = [H.make_node('DequantizeLinear', [wname, base + '_scale', base + '_zero_point'], [base + '_f']),
           H.make_node('Conv', [fin, base + '_f'], [mul.output[0]], name=n.name + '_float')]
    new[1].attribute.extend(n.attribute)
    at = list(g.node).index(mul)
    for x in (n, cast, mul): g.node.remove(x)
    for k, x in enumerate(new): g.node.insert(at - 2 + k, x)

# القراءة المتدفقة: الصوت الذي سُمع لا يُعاد حسابه (js/asr/ear.js). يدخل مع آخر الصوت: موضعه (at)، وعدد إطارات تُترك من أوله لأنها
# جاءت سياقًا للالتفاف فقط (skip)، ومفاتيح ما سبق وقيمه في الطبقات الست (pk0، pv0 …)؛ ويخرج kv [12 × الإطارات × 512] ليُحفظ للمرة القادمة
make = {o: n for n in g.node for o in n.output}
def after(name, nodes, out):
    p = next(k for k, n in enumerate(g.node) if n is make[name] or n == make[name])
    for n in g.node:
        for k, i in enumerate(n.input):
            if i == name: n.input[k] = out
    for j, x in enumerate(nodes): g.node.insert(p + 1 + j, x)
g.initializer.extend([N.from_array(np.array([1], 'i8'), 's_axis'), N.from_array(np.array([1 << 40], 'i8'), 's_end')])
g.input.extend([H.make_tensor_value_info('at', T.INT64, [1]), H.make_tensor_value_info('skip', T.INT64, [1])])
after('/Transpose_output_0', [H.make_node('Slice', ['/Transpose_output_0', 'skip', 's_end', 's_axis'], ['s_x'])], 's_x')
pos = make['/Slice_output_0']; p = next(k for k, n in enumerate(g.node) if n == pos)
g.node.insert(p, H.make_node('Add', [pos.input[2], 'at'], ['s_to'])); pos = g.node[p + 1]; pos.input[1] = 'at'; pos.input[2] = 's_to'
kv = []
for L in range(6):
    for k, t in (('k', f'/layers.{L}/self_attn/k_proj/MatMul_output_0'), ('v', f'/layers.{L}/self_attn/v_proj/Add_output_0')):
        g.input.append(H.make_tensor_value_info(f'p{k}{L}', T.FLOAT, [1, 'past', 512]))
        after(t, [H.make_node('Concat', [f'p{k}{L}', t], [f'c{k}{L}'], axis=1)], f'c{k}{L}'); kv.append(t)
g.node.append(H.make_node('Concat', kv, ['kv'], axis=0)); g.output.append(H.make_tensor_value_info('kv', T.FLOAT, [12, 'frames', 512]))
used = {i for n in g.node for i in n.input} | {o.name for o in g.output}
for _ in range(5):
    for n in [n for n in g.node if not any(o in used for o in n.output)]: g.node.remove(n)
    used = {i for n in g.node for i in n.input} | {o.name for o in g.output}
for i in [i for i in g.initializer if i.name not in used]: g.initializer.remove(i)
onnx.checker.check_model(m)
out = root / 'assets/tajweed/stream2.onnx'; out.parent.mkdir(exist_ok=True); onnx.save(m, out)
print(out, out.stat().st_size)
