(() => {
  "use strict";

  const IMAGE_WIDTH = 736;
  const IMAGE_HEIGHT = 1308;
  const canvas = document.getElementById("background-effects");
  if (!canvas) return;

  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;

  const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const reduceMotion = Boolean(motionQuery?.matches);
  const FIRE = { x: 400, y: 1108 };
  const TENT = { x: 268, y: 1052 };

  let width = 0;
  let height = 0;
  let dpr = 1;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let lastTime = 0;
  let accumulator = 0;
  const sparks = [];

  const random = (min, max) => min + Math.random() * (max - min);

  function makeSprite(size, stops) {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = size;
    const g = sprite.getContext("2d");
    const radius = size / 2;
    const gradient = g.createRadialGradient(radius, radius, 0, radius, radius, radius);
    stops.forEach(([position, color]) => gradient.addColorStop(position, color));
    g.fillStyle = gradient;
    g.fillRect(0, 0, size, size);
    return sprite;
  }

  const fogSprite = makeSprite(128, [
    [0, "rgba(165,195,215,1)"],
    [0.5, "rgba(165,195,215,.45)"],
    [1, "rgba(165,195,215,0)"]
  ]);

  const stars = Array.from({ length: 70 }, (_, index) => ({
    x: index < 58 ? random(215, 570) : random(405, 535),
    y: index < 58 ? random(0, 290) : random(290, 480),
    radius: random(0.5, 1.5),
    speed: random(0.8, 3),
    phase: random(0, Math.PI * 2)
  }));

  const fogBanks = Array.from({ length: 6 }, () => ({
    y: random(760, 1230),
    speed: random(0.04, 0.1),
    phase: random(0, Math.PI * 2),
    width: random(0.9, 1.4),
    alpha: random(0.09, 0.16),
    range: random(0.15, 0.3)
  }));

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    scale = Math.max(width / IMAGE_WIDTH, height / IMAGE_HEIGHT);
    offsetX = (width - IMAGE_WIDTH * scale) / 2;
    // Match #bg's background-position: center 42%.
    offsetY = (height - IMAGE_HEIGHT * scale) * 0.42;
  }

  const imageX = x => offsetX + x * scale;
  const imageY = y => offsetY + y * scale;

  function drawGlow(x, y, radius, alpha, verticalScale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, verticalScale);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    gradient.addColorStop(0, `rgba(255,175,80,${alpha})`);
    gradient.addColorStop(0.35, `rgba(255,120,35,${alpha * 0.42})`);
    gradient.addColorStop(1, "rgba(255,90,20,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawStars(time) {
    for (const star of stars) {
      const alpha = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(time * star.speed + star.phase));
      ctx.fillStyle = `rgba(220,235,255,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(imageX(star.x), imageY(star.y), star.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFog(time) {
    for (const bank of fogBanks) {
      const bankWidth = width * 1.1 * bank.width;
      const bankHeight = bankWidth * 0.34;
      const centerX = width / 2 + Math.sin(time * bank.speed + bank.phase) * width * bank.range;
      ctx.globalAlpha = bank.alpha;
      ctx.drawImage(fogSprite, centerX - bankWidth / 2, imageY(bank.y) - bankHeight / 2, bankWidth, bankHeight);
    }
    ctx.globalAlpha = 1;
  }

  function drawFire(time, delta) {
    const flicker =
      0.5 +
      0.2 * Math.sin(time * 11) +
      0.15 * Math.sin(time * 17.3 + 1.2) +
      0.1 * Math.sin(time * 29 + 0.5) +
      0.05 * Math.sin(time * 43);

    drawGlow(imageX(FIRE.x), imageY(FIRE.y), 230 * scale * (0.85 + 0.25 * flicker), 0.5 * (0.7 + 0.3 * flicker), 0.6);
    drawGlow(imageX(FIRE.x), imageY(FIRE.y - 15), 70 * scale * (0.8 + 0.4 * flicker), 0.55 * (0.7 + 0.3 * flicker), 1);
    drawGlow(imageX(TENT.x), imageY(TENT.y), 120 * scale * (0.9 + 0.15 * flicker), 0.22 * (0.75 + 0.25 * flicker), 0.9);

    if (reduceMotion) return;

    accumulator += delta * 14;
    while (accumulator >= 1 && sparks.length < 30) {
      accumulator -= 1;
      sparks.push({
        x: FIRE.x + random(-10, 10),
        y: FIRE.y - 8,
        vx: random(-14, 14),
        vy: -random(45, 120),
        life: random(1.2, 2.6),
        age: 0,
        phase: random(0, Math.PI * 2)
      });
    }
    accumulator = Math.min(accumulator, 1);

    for (let index = sparks.length - 1; index >= 0; index--) {
      const spark = sparks[index];
      spark.age += delta;
      if (spark.age >= spark.life) {
        sparks.splice(index, 1);
        continue;
      }

      spark.x += (spark.vx + Math.sin(time * 3 + spark.phase) * 10) * delta;
      spark.y += spark.vy * delta;
      spark.vy *= 0.992;
      const life = 1 - spark.age / spark.life;

      ctx.fillStyle = `rgba(255,${Math.round(110 + 90 * life)},50,${(life * 0.55).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(imageX(spark.x), imageY(spark.y), 2.6 * life + 0.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255,230,160,${(life * 0.9).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(imageX(spark.x), imageY(spark.y), life + 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function render(timestamp = 0) {
    const time = timestamp / 1000;
    const delta = lastTime ? Math.min(0.05, Math.max(0, time - lastTime)) : 0;
    lastTime = time;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    drawStars(time);
    drawFog(time);
    drawFire(time, delta);

    if (!reduceMotion) window.requestAnimationFrame(render);
  }

  function refresh() {
    resize();
    if (reduceMotion) render(1500);
  }

  window.addEventListener("resize", refresh, { passive: true });
  resize();
  if (reduceMotion) render(1500);
  else window.requestAnimationFrame(render);
})();
