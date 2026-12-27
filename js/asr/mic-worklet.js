// يلتقط صوت المايك في خيط الصوت نفسه، فلا تضيع منه قطعة حين تنشغل الصفحة بالرسم أو قلب الصفحات.
class Tap extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; }
  process([input]) {
    const x = input[0]; if (!x) return true;
    for (let i = 0; i < x.length; i++) { this.b[this.n++] = x[i]; if (this.n === this.b.length) { this.port.postMessage(this.b); this.b = new Float32Array(2048); this.n = 0; } }
    return true;
  }
}
registerProcessor('siraj-tap', Tap);
