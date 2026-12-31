import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Eraser, PenTool } from 'lucide-react';

export interface SignaturePadHandle {
  clear: () => void;
  isEmpty: () => boolean;
  toDataUrl: () => string;
}

interface SignaturePadProps {
  disabled?: boolean;
  onChange?: (hasStroke: boolean) => void;
}

export const SignaturePad = React.forwardRef<SignaturePadHandle, SignaturePadProps>(
  ({ disabled = false, onChange }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const drawingRef = useRef<boolean>(false);
    const lastPointRef = useRef<{ x: number; y: number } | null>(null);
    const strokePointsRef = useRef<number>(0);
    const [hasStroke, setHasStroke] = useState<boolean>(false);

    const resizeCanvas = () => {
      const canvas = canvasRef.current;
      const wrapper = wrapperRef.current;
      if (!canvas || !wrapper) return;

      const cssWidth = Math.max(260, Math.floor(wrapper.clientWidth));
      const cssHeight = 180;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      // Preserve existing drawing on minor resize if already drawn
      let snapshot: HTMLCanvasElement | null = null;
      if (strokePointsRef.current > 0 && canvas.width > 0 && canvas.height > 0) {
        snapshot = document.createElement('canvas');
        snapshot.width = canvas.width;
        snapshot.height = canvas.height;
        const sctx = snapshot.getContext('2d');
        if (sctx) sctx.drawImage(canvas, 0, 0);
      }

      canvas.width = Math.round(cssWidth * dpr);
      canvas.height = Math.round(cssHeight * dpr);
      canvas.style.width = `${cssWidth}px`;
      canvas.style.height = `${cssHeight}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2.6;

      if (snapshot) {
        ctx.drawImage(snapshot, 0, 0, snapshot.width, snapshot.height, 0, 0, cssWidth, cssHeight);
      }
    };

    useEffect(() => {
      resizeCanvas();
      window.addEventListener('resize', resizeCanvas);
      return () => window.removeEventListener('resize', resizeCanvas);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const clear = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
      strokePointsRef.current = 0;
      drawingRef.current = false;
      lastPointRef.current = null;
      setHasStroke(false);
      onChange?.(false);
    };

    useImperativeHandle(ref, () => ({
      clear,
      isEmpty: () => strokePointsRef.current < 3,
      toDataUrl: () => {
        const canvas = canvasRef.current;
        if (!canvas || strokePointsRef.current < 3) return '';
        // Export crisp transparent PNG scaled to safe compact dimensions for PDF & PHP (< 300 KB)
        const exportCanvas = document.createElement('canvas');
        const targetW = 640;
        const targetH = Math.round((canvas.height / Math.max(1, canvas.width)) * targetW);
        exportCanvas.width = targetW;
        exportCanvas.height = Math.max(160, targetH);
        const ectx = exportCanvas.getContext('2d');
        if (!ectx) return canvas.toDataURL('image/png');
        ectx.drawImage(canvas, 0, 0, exportCanvas.width, exportCanvas.height);
        return exportCanvas.toDataURL('image/png');
      },
    }));

    const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current!;
      const rect = canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (disabled) return;
      e.preventDefault();
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.setPointerCapture?.(e.pointerId);
      const pt = getPoint(e);
      drawingRef.current = true;
      lastPointRef.current = pt;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      strokePointsRef.current += 1;
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!drawingRef.current || disabled) return;
      e.preventDefault();
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx || !lastPointRef.current) return;

      const pt = getPoint(e);
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();

      lastPointRef.current = pt;
      strokePointsRef.current += 1;
      if (!hasStroke && strokePointsRef.current >= 3) {
        setHasStroke(true);
        onChange?.(true);
      }
    };

    const stopDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!drawingRef.current) return;
      e.preventDefault();
      drawingRef.current = false;
      lastPointRef.current = null;
      canvasRef.current?.releasePointerCapture?.(e.pointerId);
      if (strokePointsRef.current >= 3 && !hasStroke) {
        setHasStroke(true);
        onChange?.(true);
      }
    };

    return (
      <div className="space-y-2">
        <div
          ref={wrapperRef}
          className="relative rounded-2xl border-2 border-dashed border-gray-300 bg-white overflow-hidden select-none"
        >
          {!hasStroke && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-gray-400 gap-1 px-4 text-center">
              <PenTool className="w-5 h-5 text-gray-300" />
              <span className="text-xs font-medium">
                Assine aqui com o dedo ou mouse
              </span>
            </div>
          )}

          {/* Baseline guide */}
          <div className="pointer-events-none absolute left-6 right-6 bottom-8 border-b border-gray-200" />

          <canvas
            ref={canvasRef}
            data-testid="signature-canvas"
            aria-label="Quadro para desenhar a assinatura do contratante"
            className={`block w-full h-[180px] touch-none ${
              disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-crosshair'
            }`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={stopDrawing}
            onPointerCancel={stopDrawing}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-gray-500">
            {hasStroke
              ? 'Assinatura capturada. Confira o traço antes de finalizar.'
              : 'Use o dedo na tela do celular ou o mouse no computador.'}
          </span>
          <button
            type="button"
            onClick={clear}
            disabled={disabled || !hasStroke}
            className="min-h-[36px] px-3 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Limpar</span>
          </button>
        </div>
      </div>
    );
  }
);

SignaturePad.displayName = 'SignaturePad';
