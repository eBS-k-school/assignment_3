// 動きを減らす設定では、課題の状態だけを更新する。
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function animateChange(element, frames, duration = 280) {
  if (reducedMotion.matches) return;
  element.animate(frames, { duration, easing: 'cubic-bezier(.2,.8,.3,1)' });
}

function revealTasks(direction = 1) {
  const panel = document.querySelector('.tasks');
  animateChange(panel, [
    { transform: 'translateY(' + direction * 10 + 'px)', opacity: .55 },
    { transform: 'none', opacity: 1 }
  ]);
}

function pulse(element) {
  animateChange(element, [
    { transform: 'scale(.79)' }, { transform: 'scale(1.09)' }, { transform: 'none' }
  ]);
}

// いくつかの大きさの乱数格子を重ね、炎と煙用の凹凸を作る。
// 毎フレーム計算し直さず、時刻に合わせて読み取り位置をずらす。
function createTurbulence() {
  const field = new Float32Array(512 * 512);
  for (let size = 64; size >= 1; size /= 2) {
    const count = 512 / size;
    const layer = Float32Array.from({ length: count * count }, () => Math.random() - .5);
    const weight = Math.pow(size / 64, .56);
    for (let y = 0; y < 512; y++) {
      const top = Math.floor(y / size) * count;
      const bottom = (top + count) % layer.length;
      const fy = (y % size) / size;
      for (let x = 0; x < 512; x++) {
        const left = Math.floor(x / size);
        const right = (left + 1) % count;
        const fx = (x % size) / size;
        const a = layer[top + left] * (1 - fx) + layer[top + right] * fx;
        const b = layer[bottom + left] * (1 - fx) + layer[bottom + right] * fx;
        field[y * 512 + x] += (a * (1 - fy) + b * fy) * weight;
      }
    }
  }
  return field;
}

const blastCanvas = document.getElementById('boom');
const ctx = blastCanvas.getContext('2d');
const flame = document.createElement('canvas');
flame.width = flame.height = 320;
const fire = flame.getContext('2d');
const pixels = fire.createImageData(320, 320);
let turbulence;
let frameId;

function drawFire(t, seed, height) {
  const scale = .08 + .92 * (1 - Math.exp(-12 * t));
  const lift = t * 72;
  const drift = Math.floor(t * 55);
  const cooling = Math.min(.27, Math.max(0, t - .21) * 1.3) + Math.max(0, t - 1.04) * 1.65;
  const data = pixels.data;
  for (let j = 0, i = 0; j < 320; j++) {
    const y = j - 160;
    for (let x = -160; x < 160; x++, i += 4) {
      const r = Math.sqrt(x * x + y * y) / 160;
      const a = turbulence[((j + drift) & 511) * 512 + ((x + seed) & 511)];
      const b = turbulence[((x + drift - a * 35) & 511) * 512 + ((j * 2 - drift + seed) & 511)];
      const density = .78 - r + a * .54 + b * .25;
      const heat = density + .18 + b * .32 - cooling;
      // 冷えると白熱した中心から橙、赤、煙へ変わる。
      const smoke = 57 + a * 54 - b * 38;
      data[i] = smoke + Math.max(0, heat + .04) * 1020;
      data[i + 1] = smoke * .85 + Math.max(0, heat - .12) * 730;
      data[i + 2] = smoke * .76 + Math.max(0, heat - .39) * 850;
      data[i + 3] = 255 * Math.max(0, Math.min(1, density * 6, (1 - r) * 6, heat + .88));
    }
  }
  fire.putImageData(pixels, 0, 0);
  // 点火時に膨らんだ炎を細く絞り、行の右端まで燃え進ませる。
  const burst = Math.max(0, 1 - t * 1.85);
  const width = (93 + burst * 210) * scale;
  const radius = Math.max(125 + burst * 165, height * 1.05) * scale;
  ctx.globalAlpha = Math.min(1, (1.52 - t) * 3);
  ctx.drawImage(flame, -width, -radius - lift * .42, 2 * width, 2 * radius);
}

function explode(row) {
  if (reducedMotion.matches) return;
  cancelAnimationFrame(frameId);
  turbulence ??= createTurbulence();
  const size = Math.min(760, innerWidth * 1.6);
  blastCanvas.width = blastCanvas.height = 800;
  blastCanvas.style.width = blastCanvas.style.height = size + 'px';
  blastCanvas.hidden = false;
  ctx.translate(400, 400);
  const seed = Math.floor(Math.random() * 512);
  const sparks = Array.from({ length: 185 }, () => {
    const angle = Math.random() * Math.PI * 2;
    const speed = 100 + Math.random() * 860;
    return {
      vx: speed * Math.cos(angle), vy: speed * Math.sin(angle) - 100,
      life: .36 + Math.random() * .92, width: .6 + Math.random() * 2.2
    };
  });

  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 305);
  light.addColorStop(0, '#fff7c5');
  light.addColorStop(.35, '#ff7000a8');
  light.addColorStop(1, '#ff410000');
  const start = performance.now();
  function draw(now) {
    const t = Math.max(0, (now - start) / 1000);
    ctx.clearRect(-400, -400, 800, 800);
    if (t >= 1.52 || !row.isConnected || reducedMotion.matches) {
      blastCanvas.hidden = true;
      row.remove();
      return;
    }
    const box = row.getBoundingClientRect();
    const progress = Math.min(1, t / 1.23);
    const edge = progress * (box.width + 32) - 16;
    const center = Math.max(24, edge);
    blastCanvas.style.left = box.left + center - size / 2 + 'px';
    blastCanvas.style.top = box.top + (box.height - size) / 2 + 'px';
    row.style.maskImage = 'linear-gradient(90deg, transparent ' + (edge - 10) + 'px, black ' + (edge + 10) + 'px)';
    if (t >= 1.23 && !row.getAnimations().length) {
      row.animate([
        { height: box.height + 'px' },
        { height: '0', marginTop: '0', paddingBlock: '0', borderWidth: '0' }
      ], { duration: 265, easing: 'ease-in-out', fill: 'forwards' });
    }
    ctx.globalAlpha = Math.exp(-3.7 * t);
    ctx.fillStyle = light;
    ctx.fillRect(-305, -305, 610, 610);
    drawFire(t, seed, box.height * 800 / size);
    // 火の粉は空気抵抗で減速し、重力で下へ落ちる。
    const distance = (1 - Math.exp(-2.8 * t)) / 2.8;
    const tail = Math.min(t, .036) * Math.exp(-2.8 * t);
    ctx.globalCompositeOperation = 'lighter';
    for (const p of sparks) {
      if (t > p.life) continue;
      const x = p.vx * distance;
      const y = p.vy * distance + 165 * t * t;
      const radius = Math.hypot(x, y);
      if (radius >= 390) continue;
      ctx.globalAlpha = (1 - t / p.life) * Math.min(1, (390 - radius) / 60);
      ctx.beginPath();
      ctx.moveTo(x - p.vx * tail, y - p.vy * tail - t * 6);
      ctx.lineTo(x, y);
      ctx.lineWidth = p.width * 2;
      ctx.strokeStyle = '#ff440088';
      ctx.stroke();
      ctx.lineWidth = p.width * .68;
      ctx.strokeStyle = '#ffdc74';
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    frameId = requestAnimationFrame(draw);
  }
  draw(start);
}
