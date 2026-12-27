#!/usr/bin/env python3
"""يجهّز نموذج التجويد لـ«سمّعني»: Hisnlabs/tajweed-v2 (رخصة Apache-2.0) + رأس التفخيم والترقيق.

  python3 tools/tajweed_model.py <model-int8.onnx> <model.safetensors>   ← من huggingface.co/Hisnlabs/tajweed-v2

النسخة المكمَّمة المنشورة تُخرج الأصوات فقط؛ والأوزان الكاملة فيها رأس للصفات. ننقل رأس tafkheem_or_taqeeq
(طبقة خطية 512×4) إلى النسخة المكمَّمة فتخرج معه log-prob: فراغ، مفخّم، مرقّق، مفخّم تفخيمًا يسيرًا.
الناتج assets/tajweed/model.onnx (٢٣ م.ب). يحتاج: onnx، safetensors، numpy.
"""
import sys, pathlib, onnx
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
used = {i for n in g.node for i in n.input} | {o.name for o in g.output}
for _ in range(5):
    for n in [n for n in g.node if not any(o in used for o in n.output)]: g.node.remove(n)
    used = {i for n in g.node for i in n.input} | {o.name for o in g.output}
for i in [i for i in g.initializer if i.name not in used]: g.initializer.remove(i)
onnx.checker.check_model(m)
out = root / 'assets/tajweed/model.onnx'; out.parent.mkdir(exist_ok=True); onnx.save(m, out)
print(out, out.stat().st_size)
