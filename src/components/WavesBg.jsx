import { useEffect, useRef } from "react";

export default function WavesBg({ opacity = 0.5, layers = 8, color = "#ffffff" }) {
  const canvasRef = useRef(null);
  const rafRef    = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const colorMatch = color.match(/^#([\da-f]{6})$/i);
    const colorHex = colorMatch ? colorMatch[1] : "ffffff";
    const red = Number.parseInt(colorHex.slice(0, 2), 16);
    const green = Number.parseInt(colorHex.slice(2, 4), 16);
    const blue = Number.parseInt(colorHex.slice(4, 6), 16);
    const rgba = (alpha) => `rgba(${red},${green},${blue},${alpha})`;
    let W = 0, H = 0;

    function resize() {
      const dpr  = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      W = rect.width;
      H = rect.height;
      canvas.width  = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    // Фиксированные конфиги — стабильны между рендерами
    const cfgs = Array.from({ length: layers }, (_, i) => {
      const t = i / Math.max(layers - 1, 1);
      return {
        yBase:     0.20 + t * 0.72,          // равномерно по высоте
        // три гармоники для каждой волны
        amps:  [ 14 + Math.random() * 24,    // основная
                  7 + Math.random() * 12,    // средняя
                  4 + Math.random() * 8  ],  // высокочастотная рябь
        freqs: [ 0.0018 + Math.random() * 0.0018,
                 0.0038 + Math.random() * 0.003,
                 0.008  + Math.random() * 0.005  ],
        speeds:[ (0.00018 + Math.random() * 0.00016) * (Math.random() > 0.5 ? 1 : -1),
                 (0.00028 + Math.random() * 0.00022) * (Math.random() > 0.5 ? 1 : -1),
                 (0.00042 + Math.random() * 0.0003 ) * (Math.random() > 0.5 ? 1 : -1) ],
        phases:[ Math.random() * Math.PI * 2,
                 Math.random() * Math.PI * 2,
                 Math.random() * Math.PI * 2 ],
        lineW:  0.9 + (1 - t) * 1.3,
        alpha:  (0.15 + (1 - t) * 0.23) * opacity,
        glow:   12 + (1 - t) * 21,
      };
    });

    let lastTs = null;
    const STEP = 3;

    function draw(ts) {
      rafRef.current = requestAnimationFrame(draw);
      if (lastTs === null) lastTs = ts;
      const dt = Math.min(ts - lastTs, 24);
      lastTs = ts;

      // Обновляем фазы
      for (const c of cfgs) {
        c.phases[0] += c.speeds[0] * dt;
        c.phases[1] += c.speeds[1] * dt;
        c.phases[2] += c.speeds[2] * dt;
      }

      ctx.clearRect(0, 0, W, H);

      for (const c of cfgs) {
        const yC = c.yBase * H;
        const points = [];
        for (let x = -STEP; x <= W + STEP; x += STEP) {
          const y = yC
            + Math.sin(x * c.freqs[0] + c.phases[0]) * c.amps[0]
            + Math.sin(x * c.freqs[1] + c.phases[1]) * c.amps[1]
            + Math.sin(x * c.freqs[2] + c.phases[2]) * c.amps[2];
          points.push([x, y]);
        }

        const makePath = (offsetY = 0) => {
          ctx.beginPath();
          points.forEach(([x, y], index) => {
            if (index === 0) ctx.moveTo(x, y + offsetY);
            else ctx.lineTo(x, y + offsetY);
          });
        };
        const depth = c.amps[0] + c.amps[1] + c.amps[2];

        // A faint volume under each ridge makes the strands read as layered ribbons.
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const volume = ctx.createLinearGradient(0, yC - depth, 0, yC + depth * 2.4);
        volume.addColorStop(0, rgba(c.alpha * 0.12));
        volume.addColorStop(0.28, rgba(c.alpha * 0.055));
        volume.addColorStop(1, rgba(0));
        makePath();
        ctx.lineTo(W + STEP, yC + depth * 2.4);
        ctx.lineTo(-STEP, yC + depth * 2.4);
        ctx.closePath();
        ctx.fillStyle = volume;
        ctx.fill();
        ctx.restore();

        // Soft colored bloom, then a tighter core to keep the glow defined.
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.shadowColor = rgba(Math.min(0.65, c.alpha * 1.5));
        ctx.shadowBlur = c.glow * 8;
        ctx.strokeStyle = rgba(c.alpha * 0.3);
        ctx.lineWidth = c.lineW * 8;
        ctx.lineCap      = "round";
        ctx.lineJoin     = "round";
        makePath();
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.shadowColor = rgba(Math.min(0.85, c.alpha * 2.6));
        ctx.shadowBlur = c.glow * 3.8;
        ctx.strokeStyle = rgba(c.alpha * 0.78);
        ctx.lineWidth = c.lineW * 1.8;
        ctx.lineCap      = "round";
        ctx.lineJoin     = "round";
        makePath();
        ctx.stroke();
        ctx.restore();

        // A subtle lower shadow and offset highlight create a raised, glassy edge.
        ctx.save();
        ctx.globalCompositeOperation = "multiply";
        ctx.strokeStyle = "rgba(0,0,0,0.24)";
        ctx.lineWidth = c.lineW * 2.4;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        makePath(2.2);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.shadowColor = rgba(Math.min(0.8, c.alpha * 2.2));
        ctx.shadowBlur = c.glow * 1.4;
        ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.28, c.alpha * 0.72)})`;
        ctx.lineWidth = Math.max(0.55, c.lineW * 0.48);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        makePath(-1.1);
        ctx.stroke();
        ctx.restore();
      }
    }

    rafRef.current = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(rafRef.current); ro.disconnect(); };
  }, [opacity, layers, color]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "absolute", inset: 0,
        width: "100%", height: "100%",
        pointerEvents: "none", zIndex: 1,
        willChange: "transform",
      }}
    />
  );
}
