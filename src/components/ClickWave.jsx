import { useEffect, useRef } from "react";

const DURATION = 1050;
const MAX_RIPPLES = 4;

export default function ClickWave({ color = "#ffffff" }) {
  const canvasRef = useRef(null);
  const frameRef = useRef(null);
  const ripplesRef = useRef([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return undefined;

    const match = color.match(/^#([\da-f]{6})$/i);
    const hex = match ? match[1] : "ffffff";
    const rgb = [
      Number.parseInt(hex.slice(0, 2), 16),
      Number.parseInt(hex.slice(2, 4), 16),
      Number.parseInt(hex.slice(4, 6), 16),
    ];
    const rgba = (alpha) => `rgba(${rgb.join(",")},${alpha})`;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now) => {
      ctx.clearRect(0, 0, width, height);
      ripplesRef.current = ripplesRef.current.filter(
        (ripple) => now - ripple.startedAt < DURATION
      );

      for (const ripple of ripplesRef.current) {
        const progress = Math.min(1, (now - ripple.startedAt) / DURATION);
        const eased = 1 - (1 - progress) ** 3;
        const radius = eased * ripple.maxRadius;
        const fade = (1 - progress) ** 1.3;
        const shimmer = 0.5 + Math.sin(progress * Math.PI * 8) * 0.5;
        const wobble = 1.4 + shimmer * 2.4;
        const steps = 144;

        const traceRing = (offset = 0) => {
          ctx.beginPath();
          for (let index = 0; index <= steps; index += 1) {
            const angle = (index / steps) * Math.PI * 2;
            const distortion = Math.sin(angle * 5 + progress * 11) * wobble
              + Math.sin(angle * 9 - progress * 7) * wobble * 0.35;
            const ringRadius = Math.max(0, radius + distortion + offset);
            const x = ripple.x + Math.cos(angle) * ringRadius;
            const y = ripple.y + Math.sin(angle) * ringRadius;
            if (index === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.closePath();
        };

        ctx.save();
        ctx.globalCompositeOperation = "screen";
        traceRing();
        ctx.strokeStyle = rgba(0.045 * fade);
        ctx.lineWidth = 30 * fade + 1;
        ctx.shadowColor = rgba(0.42 * fade);
        ctx.shadowBlur = 34 * fade;
        ctx.stroke();

        traceRing(-3);
        ctx.strokeStyle = rgba(0.32 * fade);
        ctx.lineWidth = 5 * fade + 0.5;
        ctx.shadowBlur = 19 * fade;
        ctx.stroke();

        traceRing(-1.1);
        ctx.strokeStyle = `rgba(255,255,255,${0.38 * fade})`;
        ctx.lineWidth = 1.15 * fade + 0.2;
        ctx.shadowColor = `rgba(255,255,255,${0.7 * fade})`;
        ctx.shadowBlur = 9 * fade;
        ctx.stroke();

        traceRing(4.5);
        ctx.globalCompositeOperation = "multiply";
        ctx.strokeStyle = `rgba(0,0,0,${0.13 * fade})`;
        ctx.lineWidth = 2.5 * fade + 0.3;
        ctx.shadowBlur = 0;
        ctx.stroke();
        ctx.restore();

        const centerGlow = ctx.createRadialGradient(
          ripple.x, ripple.y, Math.max(0, radius - 48),
          ripple.x, ripple.y, radius + 30
        );
        centerGlow.addColorStop(0, rgba(0));
        centerGlow.addColorStop(0.78, rgba(0.018 * fade));
        centerGlow.addColorStop(0.94, rgba(0.055 * fade));
        centerGlow.addColorStop(1, rgba(0));
        ctx.fillStyle = centerGlow;
        ctx.fillRect(0, 0, width, height);
      }

      if (ripplesRef.current.length) {
        frameRef.current = requestAnimationFrame(draw);
      } else {
        frameRef.current = null;
      }
    };

    const onPointerDown = (event) => {
      if (event.button !== 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const rect = canvas.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right
          || event.clientY < rect.top || event.clientY > rect.bottom) return;

      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      ripplesRef.current.push({
        x,
        y,
        startedAt: performance.now(),
        maxRadius: Math.hypot(
          Math.max(x, width - x),
          Math.max(y, height - y)
        ) + 42,
      });
      if (ripplesRef.current.length > MAX_RIPPLES) ripplesRef.current.shift();
      if (frameRef.current === null) frameRef.current = requestAnimationFrame(draw);
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    resize();
    window.addEventListener("pointerdown", onPointerDown);

    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      resizeObserver.disconnect();
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [color]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="click-wave-canvas"
    />
  );
}
