
import React, { useEffect, useRef } from 'react';
import { VisualizerVariant, VisualizerSettings } from '../types';

interface AudioVisualizerProps {
  analyserNode: AnalyserNode | null;
  isPlaying: boolean;
  variant?: VisualizerVariant;
  settings?: VisualizerSettings;
}

const AudioVisualizer: React.FC<AudioVisualizerProps> = ({ 
  analyserNode, 
  isPlaying, 
  variant = 'segmented',
  settings = { scaleX: 1, scaleY: 1, brightness: 100, contrast: 100, saturation: 100, hue: 0, opacity: 1, speed: 1, performanceMode: true }
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);
  const particlesRef = useRef<any[]>([]);
  const starsRef = useRef<any[]>([]);
  const lastVariantRef = useRef<string>(variant);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const resize = () => {
      const parent = canvas.parentElement;
      if (parent) {
        const dpr = window.devicePixelRatio || 1;
        const rect = parent.getBoundingClientRect();
        
        let width = rect.width;
        let height = rect.height;
        let scaleFactor = dpr;
        
        if (settings.performanceMode && rect.width > 1280) {
            scaleFactor = Math.min(dpr, 1.25); 
        }

        canvas.width = width * scaleFactor;
        canvas.height = height * scaleFactor;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.scale(scaleFactor, scaleFactor);
      }
    };

    resize();
    window.addEventListener('resize', resize);
    const resizeObserver = new ResizeObserver(resize);
    if (canvas.parentElement) resizeObserver.observe(canvas.parentElement);

    const renderFrame = () => {
      const dpr = (canvas.width / canvas.getBoundingClientRect().width) || 1;
      const width = canvas.width / dpr;
      const height = canvas.height / dpr;
      
      if (width <= 0 || height <= 0) {
        animationRef.current = requestAnimationFrame(renderFrame);
        return;
      }

      ctx.clearRect(0, 0, width, height);
      canvas.style.opacity = String(settings.opacity);
      canvas.style.filter = `brightness(${settings.brightness}%) contrast(${settings.contrast}%) saturate(${settings.saturation}%) hue-rotate(${settings.hue}deg)`;

      // Handle data array creation safely
      const bufferLength = analyserNode?.frequencyBinCount || 128;
      const dataArray = new Uint8Array(bufferLength);
      
      if (analyserNode && isPlaying) {
        analyserNode.getByteFrequencyData(dataArray);
      } else {
        // dataArray remains 0s, creating "static" or "stopped" visual state
      }

      if (lastVariantRef.current !== variant) {
        particlesRef.current = [];
        starsRef.current = [];
        lastVariantRef.current = variant;
      }

      const effectiveWidth = width * settings.scaleX;
      const offsetX = (width - effectiveWidth) / 2;
      const effectiveHeight = height * settings.scaleY;
      const offsetY = (height - effectiveHeight) / 2;
      const animationSpeed = settings.speed;

      if (variant === 'stage-dancer') {
        const cx = width / 2;
        const cy = height * 0.9;
        const scale = Math.min(width, height) / 400; 
        const intensity = dataArray.reduce((a,b)=>a+b,0) / (bufferLength || 1); 

        // Floor
        const grd = ctx.createLinearGradient(0, height, 0, height * 0.7);
        grd.addColorStop(0, 'rgba(255,0,128,0.2)');
        grd.addColorStop(1, 'transparent');
        ctx.fillStyle = grd;
        ctx.fillRect(0, height * 0.7, width, height * 0.3);

        // Spotlight (only when playing)
        if (isPlaying && intensity > 5) {
             const spotW = 100 * scale + intensity * scale;
             ctx.fillStyle = `rgba(255, 255, 255, ${0.05 + intensity/1000})`;
             ctx.beginPath();
             ctx.moveTo(cx - 20 * scale, 0);
             ctx.lineTo(cx + 20 * scale, 0);
             ctx.lineTo(cx + spotW, height);
             ctx.lineTo(cx - spotW, height);
             ctx.fill();
        }

        // Stickman
        const low = dataArray[4] || 0; 
        const mid = dataArray[30] || 0; 
        const high = dataArray[100] || 0; 

        // Movement
        const bounce = (low / 255) * 30 * scale;
        const headShake = (high / 255) * 10 * scale;

        const hipY = cy - 100 * scale - bounce;
        const shoulderY = hipY - 80 * scale;
        const headY = shoulderY - 30 * scale;

        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 8 * scale;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Legs
        ctx.beginPath();
        ctx.moveTo(cx - 30 * scale, cy); // L Foot
        ctx.lineTo(cx - 40 * scale - bounce/2, cy - 50 * scale); // L Knee
        ctx.lineTo(cx, hipY); // Hip
        ctx.lineTo(cx + 40 * scale + bounce/2, cy - 50 * scale); // R Knee
        ctx.lineTo(cx + 30 * scale, cy); // R Foot
        ctx.stroke();

        // Body
        ctx.beginPath();
        ctx.moveTo(cx, hipY);
        ctx.lineTo(cx, shoulderY);
        ctx.stroke();

        // Arms
        // Left
        ctx.beginPath();
        ctx.moveTo(cx, shoulderY);
        const lElbowX = cx - 50 * scale;
        const lElbowY = shoulderY + 20 * scale - (mid/255)*50*scale;
        ctx.lineTo(lElbowX, lElbowY); 
        ctx.lineTo(lElbowX - 40 * scale, lElbowY - 20 * scale - (high/255)*40*scale);
        ctx.stroke();

        // Right
        ctx.beginPath();
        ctx.moveTo(cx, shoulderY);
        const rElbowX = cx + 50 * scale;
        const rElbowY = shoulderY + 20 * scale - (mid/255)*50*scale;
        ctx.lineTo(rElbowX, rElbowY);
        ctx.lineTo(rElbowX + 40 * scale, rElbowY - 20 * scale + (high/255)*40*scale);
        ctx.stroke();

        // Head
        ctx.beginPath();
        ctx.arc(cx + (Math.random()-0.5) * headShake, headY, 25 * scale, 0, Math.PI*2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        
        // Face (simple)
        ctx.fillStyle = '#000';
        // Eyes
        ctx.beginPath();
        ctx.arc(cx - 8*scale, headY - 5*scale, 3*scale, 0, Math.PI*2);
        ctx.arc(cx + 8*scale, headY - 5*scale, 3*scale, 0, Math.PI*2);
        ctx.fill();
        
        // Smile
        if (isPlaying && low > 50) {
            ctx.beginPath();
            ctx.arc(cx, headY + 5*scale, 8*scale, 0, Math.PI, false);
            ctx.stroke();
        }

      } else if (variant === 'galaxy') {
        const centerX = width / 2;
        const centerY = height / 2;
        const bass = (dataArray[10] || 0) / 255;
        const treble = (dataArray[200] || 0) / 255;

        // Reduce count in performance mode
        const starCount = settings.performanceMode ? 80 : 150;
        const particleCount = settings.performanceMode ? 60 : 100;

        if (starsRef.current.length === 0) {
          starsRef.current = Array.from({ length: starCount }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            size: Math.random() * 1.5 + 0.5,
          }));
        }
        starsRef.current.forEach(s => {
          ctx.fillStyle = `rgba(255, 255, 255, ${0.4 + Math.random() * 0.4})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fill();
        });

        if (particlesRef.current.length === 0) {
            particlesRef.current = Array.from({ length: particleCount }, () => ({
              angle: Math.random() * Math.PI * 2,
              distance: Math.random() * 500,
              speed: 0.5 + Math.random() * 2,
              size: 2 + Math.random() * 4,
              hue: Math.random() * 360
            }));
        }
        particlesRef.current.forEach(p => {
          if (isPlaying) {
             p.distance += p.speed * (1 + bass * 2) * animationSpeed;
             if (p.distance > 800) p.distance = 0;
          }
          const px = centerX + Math.cos(p.angle) * p.distance * settings.scaleX;
          const py = centerY + Math.sin(p.angle) * p.distance * settings.scaleY;
          ctx.fillStyle = `hsla(${p.hue}, 80%, 60%, ${1 - p.distance/800})`;
          ctx.beginPath();
          ctx.arc(px, py, p.size * (1 + treble), 0, Math.PI * 2);
          ctx.fill();
        });

      } else if (variant === 'mixed-rings') {
        const ringCount = settings.performanceMode ? 6 : 10;
        const centerX = width / 2;
        const centerY = height / 2;
        const timeShift = Date.now() / 1000 * animationSpeed;
        
        for (let i = 0; i < ringCount; i++) {
          const val = (dataArray[i * 20] || 0) / 255;
          const pulse = isPlaying ? Math.sin(timeShift + i) * 10 : 0;
          const radius = (40 + i * 30 + pulse) * (1 + val * 0.5);
          ctx.strokeStyle = `hsla(${(i/ringCount)*360 + (isPlaying ? timeShift * 20 : 0)}, 70%, 50%, 0.6)`;
          ctx.lineWidth = settings.performanceMode ? (3 + val * 6) : (4 + val * 10);
          ctx.beginPath();
          ctx.ellipse(centerX, centerY, radius * settings.scaleX, radius * settings.scaleY, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

      } else if (variant === 'bubbles') {
        const bubbleCount = settings.performanceMode ? 25 : 50;
        if (particlesRef.current.length === 0) {
          particlesRef.current = Array.from({ length: bubbleCount }, () => ({
            x: Math.random() * width,
            y: height + Math.random() * 100,
            radius: 5 + Math.random() * 15,
            speed: 1 + Math.random() * 3
          }));
        }
        const avg = dataArray.reduce((a, b) => a + b, 0) / bufferLength;
        particlesRef.current.forEach(p => {
          if (isPlaying) {
             p.y -= p.speed * (1 + avg/100) * animationSpeed;
             if (p.y < -50) p.y = height + 50;
          }
          ctx.fillStyle = `hsla(${(p.x/width)*360}, 60%, 70%, 0.4)`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * (1 + avg/150), 0, Math.PI * 2);
          ctx.fill();
        });

      } else {
        const barCount = settings.performanceMode ? 80 : 120;
        const barWidth = effectiveWidth / barCount;
        const timeShift = Date.now() / 100 * animationSpeed;
        
        for (let i = 0; i < barCount; i++) {
          const freqIndex = Math.floor((i / barCount) * bufferLength * 0.8);
          const intensity = (dataArray[freqIndex] || 0) / 255;
          const barHeight = intensity * effectiveHeight;
          const x = offsetX + (i * barWidth);
          const hue = (i / barCount) * 360 + (isPlaying ? timeShift : 0);

          if (variant === 'segmented') {
            const centerY = height / 2;
            const segH = 4;
            const segG = 1;
            const count = Math.floor(barHeight / (segH + segG));
            ctx.fillStyle = `hsla(${hue}, 80%, 60%, 1)`;
            for(let s=0; s<count; s++) {
              ctx.fillRect(x, centerY - s*(segH+segG) - segH, barWidth - 1, segH);
              ctx.fillRect(x, centerY + s*(segH+segG), barWidth - 1, segH);
            }
          } else {
            ctx.fillStyle = `hsla(${hue}, 80%, 60%, 0.8)`;
            ctx.fillRect(x, height - barHeight - (height - effectiveHeight)/2, barWidth - 1, barHeight);
          }
        }
      }

      animationRef.current = requestAnimationFrame(renderFrame);
    };

    renderFrame();
    return () => {
      cancelAnimationFrame(animationRef.current);
      window.removeEventListener('resize', resize);
      resizeObserver.disconnect();
    };
  }, [analyserNode, isPlaying, variant, settings]);

  return <canvas ref={canvasRef} className="w-full h-full block" />;
};

export default AudioVisualizer;
