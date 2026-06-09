import React, { useMemo, useRef, useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { collatzCache, collatzShapeCache } from "../lib/collatzCache";

interface CollatzGraphProps {
  pointsCount: number;
  maxStartValue: number;
  evenAngle: number;
  oddAngle: number;
  colorMethod: 'value' | 'frequency' | 'parity' | 'depth' | 'magnitude' | 'direction' | 'rotation' | 'stability' | 'pattern' | 'pattern_flow';
  colorSchema: 'one-dark' | 'sunset' | 'neon' | 'monochrome' | 'forest' | 'ocean' | 'cyber' | 'paper';
  seedMethod: 'random' | 'primes' | 'consecutive' | 'selective_odds' | 'odd_multiples_3' | 'fibonacci' | 'fibonacci_offsets' | 'triangular' | 'powers_of_three' | 'large_odds' | 'lucas' | 'mersenne' | 'catalan' | 'squares' | 'recaman' | 'lazy_caterer' | 'factorials' | 'cubes' | 'woodall' | 'cullen' | 'primorials' | 'highly_composite' | 'perfect' | 'collatz_maxima' | 'harshad' | 'manual' | 'oeis';
  manualSeeds?: string;
  oeisKey?: string;
  lineWidthMethod: 'constant' | 'frequency' | 'depth' | 'magnitude';
  lineWidthScale: number;
  lineWidthExponent: number;
  bgColor: string;
  lineOpacity: number;
  stretchColors?: boolean;
  stretchWidth?: boolean;
  whiteBalancing?: boolean;
  onStatsUpdate?: (stats: { computeTime: string; memory: string; nodes: number; edges: number }) => void;
}

export const SCHEMAS = {
  'one-dark': {
    dark: ["#61AFEF", "#C678DD", "#98C379", "#E5C07B", "#E06C75", "#D19A66"],
    light: ["#2979FF", "#AA00FF", "#2E7D32", "#F9A825", "#D32F2F", "#00838F"]
  },
  'sunset': {
    dark: ["#FFD700", "#FF8C00", "#FF4500", "#FF69B4", "#BA55D3", "#7B68EE"],
    light: ["#FBC02D", "#E67E22", "#D35400", "#C2185B", "#7B1FA2", "#512DA8"]
  },
  'neon': {
    dark: ["#00FF00", "#33FFFF", "#FF00FF", "#FFFF00", "#FF3300", "#BCFF00"],
    light: ["#00C853", "#00B8D4", "#D500F9", "#FFD600", "#FF3D00", "#AEEA00"]
  },
  'monochrome': {
    dark: ["#FFFFFF", "#E0E0E0", "#BDBDBD", "#9E9E9E", "#757575", "#616161"],
    light: ["#000000", "#212121", "#424242", "#616161", "#757575", "#9E9E9E"]
  },
  'forest': {
    dark: ["#AEEA00", "#76FF03", "#00E676", "#1DE9B6", "#00B0FF", "#F4FF81"],
    light: ["#33691E", "#1B5E20", "#004D40", "#006064", "#01579B", "#827717"]
  },
  'ocean': {
    dark: ["#00E5FF", "#18FFFF", "#40C4FF", "#00B0FF", "#2979FF", "#00B8D4"],
    light: ["#006064", "#00838F", "#0091EA", "#01579B", "#283593", "#004D40"]
  },
  'cyber': {
    dark: ["#00FF9F", "#00B8FF", "#001AFF", "#BD00FF", "#F300FF", "#FFFF00"],
    light: ["#00C853", "#00B0FF", "#2962FF", "#AA00FF", "#D500F9", "#FFD600"]
  },
  'paper': {
    dark: ["#FFFFFF", "#F5F5F5", "#EEEEEE", "#E0E0E0", "#BDBDBD", "#9E9E9E"],
    light: ["#1A1A1A", "#333333", "#4D4D4D", "#666666", "#808080", "#999999"]
  }
};

/**
 * CollatzGraph Component
 * 
 * Renders a geometric visualization of the Collatz conjecture trajectories.
 * Uses a Web Worker to calculate the tree structure and groups SVG paths 
 * by color and weight for optimal rendering performance.
 * 
 * @param props Configuration for the visualization including seed methods, angles, and colors.
 */
export const CollatzGraph: React.FC<CollatzGraphProps> = ({
  pointsCount,
  maxStartValue,
  evenAngle,
  oddAngle,
  colorMethod,
  colorSchema,
  seedMethod,
  manualSeeds,
  oeisKey,
  lineWidthMethod,
  lineWidthScale,
  lineWidthExponent,
  bgColor,
  lineOpacity,
  stretchColors = true,
  stretchWidth = true,
  whiteBalancing = true,
  onStatsUpdate
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 1000, height: 600 });
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressStatus, setProgressStatus] = useState("Initializing calculation...");
  const [progressDetail, setProgressDetail] = useState("Preparing Web Worker...");
  const [viewState, setViewState] = useState({ x: 0, y: 0, scale: 1 });
  const [isDragging, setIsDragging] = useState(false);
  const [lastMousePos, setLastMousePos] = useState({ x: 0, y: 0 });
  const [renderData, setRenderData] = useState<{
    pathGroups: Record<string, string>;
    bounds: { minX: number; minY: number; maxX: number; maxY: number };
    maxFrequency: number;
    seedsCount?: number;
    isHighPrecision?: boolean;
  } | null>(null);

  const bounds = renderData?.bounds || { minX: -100, minY: -100, maxX: 100, maxY: 100 };
  const viewPadding = 50;

  const activeSchema = SCHEMAS[colorSchema];
  
  // Simple brightness check for text contrast
  const isLightBg = useMemo(() => {
    const hex = bgColor.replace('#', '');
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    const brightness = (r * 299 + g * 587 + b * 114) / 1000;
    return brightness > 128;
  }, [bgColor]);

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0 && entry.contentRect.height > 0) {
          setDimensions({
            width: entry.contentRect.width,
            height: entry.contentRect.height,
          });
        }
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const cacheKey = JSON.stringify({ 
      pointsCount, 
      maxStartValue, 
      evenAngle, 
      oddAngle, 
      colorMethod, 
      seedMethod, 
      manualSeeds, 
      oeisKey,
      lineWidthMethod,
      stretchColors,
      stretchWidth,
      whiteBalancing,
      lineWidthExponent
    });

    const cached = collatzCache.get(cacheKey);
    if (cached) {
      setRenderData(cached);
      if (onStatsUpdate && cached.stats) {
        onStatsUpdate(cached.stats);
      }
      setIsProcessing(false);
      setProgress(100);
      return;
    }

    // Check if we have the heavy geometric shape data already cached
    const shapeKey = `${pointsCount}_${maxStartValue}_${evenAngle}_${oddAngle}_${seedMethod}_${manualSeeds}_${oeisKey}`;
    const shapeData = collatzShapeCache.get(shapeKey);

    const worker = new Worker(new URL('../lib/collatzWorker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    const taskId = Date.now();

    setIsProcessing(true);
    setProgress(0);
    setProgressStatus("Spawning calculation thread...");
    setProgressDetail(shapeData ? "Reusing cached graph topology..." : "Constructing sandbox environments...");
    
    worker.onmessage = (e) => {
      // Avoid reacting to messages from outdated/stale task runs
      if (e.data.taskId && e.data.taskId !== taskId) {
        return;
      }

      if (e.data.type === 'progress') {
        setProgress(Math.round(e.data.value));
        if (e.data.statusText) setProgressStatus(e.data.statusText);
        if (e.data.detailText) setProgressDetail(e.data.detailText);
      } else {
        if (e.data.generatedShapeData) {
          collatzShapeCache.set(shapeKey, e.data.generatedShapeData);
        }

        // Clone and clean up the message payload before storing in local UI cache
        const cleanData = { ...e.data };
        delete cleanData.generatedShapeData;

        collatzCache.set(cacheKey, cleanData);

        setRenderData(cleanData);
        if (onStatsUpdate && cleanData.stats) {
          onStatsUpdate(cleanData.stats);
        }
        setIsProcessing(false);
        setProgress(100);
        setViewState({ x: 0, y: 0, scale: 1 }); // Reset zoom on new data
      }
    };

    worker.postMessage({ 
      pointsCount, 
      maxStartValue, 
      evenAngle, 
      oddAngle, 
      colorMethod, 
      seedMethod, 
      manualSeeds, 
      oeisKey,
      lineWidthMethod,
      stretchColors,
      stretchWidth,
      whiteBalancing,
      lineWidthExponent,
      colorsCount: 16, // Palette size for indexing
      taskId,
      shapeData
    });

    return () => {
      worker.terminate();
      if (workerRef.current === worker) {
        workerRef.current = null;
      }
    };
  }, [pointsCount, maxStartValue, evenAngle, oddAngle, colorMethod, seedMethod, manualSeeds, oeisKey, lineWidthMethod, stretchColors, stretchWidth, whiteBalancing, lineWidthExponent]);

  const stopCalculation = () => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
      setIsProcessing(false);
      setProgress(0);
    }
  };

  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Memoize Path2D objects so dragging and zooming doesn't re-parse SVG path strings on every frame
  const cachedPathObjects = useMemo(() => {
    if (!renderData) return new Map<string, Path2D>();
    const map = new Map<string, Path2D>();
    (Object.entries(renderData.pathGroups) as [string, string][]).forEach(([groupKey, pathString]) => {
      map.set(groupKey, new Path2D(pathString));
    });
    return map;
  }, [renderData]);

  // Sync Canvas with renderData and ViewState
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !renderData) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear and match device pixel ratio for sharpness
    const dpr = window.devicePixelRatio || 1;
    canvas.width = dimensions.width * dpr;
    canvas.height = dimensions.height * dpr;
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, dimensions.width, dimensions.height);
    
    // Fill background
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, dimensions.width, dimensions.height);

    const palette = isLightBg ? activeSchema.light : activeSchema.dark;
    const logDensity = Math.log10(Math.max(100, pointsCount));
    const normBaseStroke = Math.max(0.3, 1.6 - (logDensity - 2) * 0.35) * lineWidthScale; 
    const normBaseOpacity = Math.max(0.35, 0.98 - (logDensity - 2) * 0.15);

    // Apply viewport transformation
    ctx.save();
    
    // Logic to center the forest based on bounds
    const viewBoxWidth = bounds.maxX - bounds.minX + viewPadding * 2;
    const viewBoxHeight = bounds.maxY - bounds.minY + viewPadding * 2;
    const scaleX = dimensions.width / viewBoxWidth;
    const scaleY = dimensions.height / viewBoxHeight;
    const fitScale = Math.min(scaleX, scaleY);

    // Move to center of screen
    ctx.translate(dimensions.width / 2, dimensions.height / 2);
    // Apply zoom
    ctx.scale(viewState.scale, viewState.scale);
    // Move relative to zoom center
    ctx.translate(viewState.x, viewState.y);
    // Apply "fit to screen" base scale and center the bounds
    ctx.scale(fitScale, fitScale);
    ctx.translate(-(bounds.minX + bounds.maxX) / 2, -(bounds.minY + bounds.maxY) / 2);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Draw paths grouped for performance
    (Object.entries(renderData.pathGroups) as [string, string][]).forEach(([groupKey]) => {
      const colorIdx = parseInt(groupKey.split('_')[0].substring(1));
      const thicknessBucket = parseInt(groupKey.split('_')[1].substring(1));
      const color = palette[colorIdx % palette.length];
      
      const strokeWidth = normBaseStroke * (1 + Math.log1p(thicknessBucket) * 1.8);
      const baseOpacity = isLightBg 
        ? Math.min(0.98, normBaseOpacity * 1.5) 
        : Math.min(1.0, normBaseOpacity + (thicknessBucket / 7) * (1.0 - normBaseOpacity));
      
      const opacity = baseOpacity * lineOpacity;

      // Convert hex to RGBA for opacity control in Canvas
      const r = parseInt(color.slice(1, 3), 16);
      const g = parseInt(color.slice(3, 5), 16);
      const b = parseInt(color.slice(5, 7), 16);
      
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${opacity})`;
      ctx.lineWidth = strokeWidth;

      const p = cachedPathObjects.get(groupKey);
      if (p) {
        ctx.stroke(p);
      }
    });

    ctx.restore();
  }, [renderData, cachedPathObjects, viewState, dimensions, colorSchema, isLightBg, pointsCount, lineOpacity, lineWidthScale, bgColor]);

  useEffect(() => {
    const handleExport = (e: Event) => {
      const type = (e as CustomEvent<string>).detail;
      // We still need the SVG ref for Exporting as high-quality vector
      // but we will generate it on-the-fly or keep a hidden one.
      // For now, let's keep the high-res PNG export from the existing logic 
      // but we can also just save the Canvas.
      
      if (type === 'svg') {
        // Create a temporary SVG for export
        const palette = isLightBg ? activeSchema.light : activeSchema.dark;
        const logDensity = Math.log10(Math.max(100, pointsCount));
        const normBaseStroke = Math.max(0.3, 1.6 - (logDensity - 2) * 0.35) * lineWidthScale; 
        const normBaseOpacity = Math.max(0.35, 0.98 - (logDensity - 2) * 0.15);
        
        const svgNS = "http://www.w3.org/2000/svg";
        const svgClone = document.createElementNS(svgNS, "svg");
        const exportMargin = 100;
        const vbX = bounds.minX - exportMargin;
        const vbY = bounds.minY - exportMargin;
        const vbW = (bounds.maxX - bounds.minX) + exportMargin * 2;
        const vbH = (bounds.maxY - bounds.minY) + exportMargin * 2;
        
        svgClone.setAttribute("viewBox", `${vbX} ${vbY} ${vbW} ${vbH}`);
        svgClone.setAttribute("xmlns", svgNS);
        
        const rect = document.createElementNS(svgNS, "rect");
        rect.setAttribute("x", vbX.toString());
        rect.setAttribute("y", vbY.toString());
        rect.setAttribute("width", vbW.toString());
        rect.setAttribute("height", vbH.toString());
        rect.setAttribute("fill", bgColor);
        svgClone.appendChild(rect);

        if (renderData) {
          (Object.entries(renderData.pathGroups) as [string, string][]).forEach(([groupKey, pathString]) => {
            const colorIdx = parseInt(groupKey.split('_')[0].substring(1));
            const thicknessBucket = parseInt(groupKey.split('_')[1].substring(1));
            const color = palette[colorIdx % palette.length];
            const strokeWidth = normBaseStroke * (1 + Math.log1p(thicknessBucket) * 1.8);
            const baseOpacity = isLightBg ? Math.min(0.98, normBaseOpacity * 1.5) : Math.min(1.0, normBaseOpacity + (thicknessBucket / 7) * (1.0 - normBaseOpacity));
            const opacity = baseOpacity * lineOpacity;

            const path = document.createElementNS(svgNS, "path");
            path.setAttribute("d", pathString);
            path.setAttribute("stroke", color);
            path.setAttribute("stroke-width", strokeWidth.toString());
            path.setAttribute("fill", "none");
            path.setAttribute("opacity", opacity.toString());
            path.setAttribute("stroke-linecap", "round");
            svgClone.appendChild(path);
          });
        }

        const serializer = new XMLSerializer();
        const source = '<?xml version="1.0" standalone="no"?>\r\n' + serializer.serializeToString(svgClone);
        const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `collatz-forest-${Date.now()}.svg`;
        link.click();
        URL.revokeObjectURL(url);
      } else if (type === 'png') {
        const canvas = canvasRef.current;
        if (!canvas) return;
        
        const link = document.createElement('a');
        link.href = canvas.toDataURL('image/png');
        link.download = `collatz-forest-${Date.now()}.png`;
        link.click();
      }
    };

    window.addEventListener('export-trigger', handleExport);
    return () => window.removeEventListener('export-trigger', handleExport);
  }, [bgColor, renderData, activeSchema, isLightBg, pointsCount, lineOpacity, lineWidthScale]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomSpeed = 0.0015;
    const delta = -e.deltaY;
    const zoomFactor = Math.pow(1.1, delta / 100);
    const newScale = Math.min(Math.max(viewState.scale * zoomFactor, 0.05), 100);
    setViewState(prev => ({ ...prev, scale: newScale }));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setLastMousePos({ x: e.clientX, y: e.clientY });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !renderData) return;
    
    // Simple screen pixels to internal view units conversion
    const dx = (e.clientX - lastMousePos.x) / viewState.scale;
    const dy = (e.clientY - lastMousePos.y) / viewState.scale;
    
    setViewState(prev => ({
      ...prev,
      x: prev.x + dx,
      y: prev.y + dy
    }));
    setLastMousePos({ x: e.clientX, y: e.clientY });
  };

  const handleMouseUp = () => setIsDragging(false);

  return (
    <div 
      ref={containerRef} 
      className="w-full h-full overflow-hidden relative touch-none transition-colors duration-500 print-full"
      style={{ backgroundColor: bgColor }}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />

      <AnimatePresence>
      {isProcessing && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 backdrop-blur-md"
        >
          <div className="flex flex-col items-center gap-4 w-64">
            <div className="relative w-12 h-12 flex items-center justify-center">
              <div className="absolute inset-0 border-4 border-[#61AFEF]/20 rounded-full"></div>
              <div 
                className="absolute inset-0 border-4 border-[#61AFEF] border-t-transparent rounded-full animate-spin"
                style={{ animationDuration: '0.6s' }}
              ></div>
            </div>
            
            <div className="w-full flex flex-col gap-2">
              <div className="flex justify-between items-end gap-2">
                <span className="text-[10px] text-white font-bold tracking-wider uppercase truncate max-w-[180px]">{progressStatus}</span>
                <span className="text-[10px] text-[#61AFEF] font-mono font-medium shrink-0">{progress}%</span>
              </div>
              <div className="h-1.5 w-full bg-[#141416] rounded-full overflow-hidden border border-[#2A2A2E]/60">
                <motion.div 
                   className="h-full bg-gradient-to-r from-[#61AFEF] via-[#A575DC] to-[#E06C75]"
                   initial={{ width: 0 }}
                   animate={{ width: `${progress}%` }}
                   transition={{ type: 'spring', damping: 25, stiffness: 120 }}
                />
              </div>
              <div className="text-[11px] text-[#D19A66] font-mono text-center min-h-[14px] truncate" title={progressDetail}>
                {progressDetail}
              </div>
              <button
                onClick={stopCalculation}
                className="mt-2 py-1.5 w-full text-center border border-[#E06C75]/35 hover:border-[#E06C75] text-[#E06C75] hover:bg-[#E06C75]/10 text-[11px] font-mono uppercase tracking-[0.15em] transition-all rounded active:scale-[0.98] cursor-pointer"
              >
                Terminate Job
              </button>
              <span className="text-[10px] text-gray-500 uppercase tracking-widest text-center mt-1 font-mono">Optimal SIMD Pipeline Active</span>
            </div>
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Overlay Labels */}
      <div className={`absolute top-6 left-6 p-4 border ${isLightBg ? 'border-gray-300 bg-white/80' : 'border-[#2A2A2E] bg-[#0D0D0F]/80'} backdrop-blur-sm pointer-events-none border-l-4 border-l-[#61AFEF] overlay-labels`}>
        <h2 className="text-[10px] text-gray-500 uppercase mb-1 tracking-widest font-mono">Sequence Insight</h2>
        <div className={`text-xl font-bold font-mono ${isLightBg ? 'text-black' : 'text-white'}`}>
          {renderData?.seedsCount ? renderData.seedsCount.toLocaleString() : pointsCount.toLocaleString()} Paths
        </div>
      </div>

      {/* Precision Indicator */}
      <div className={`absolute top-6 right-6 px-3 py-1.5 border ${isLightBg ? 'border-gray-200 bg-white/50' : 'border-[#2A2A2E] bg-black/40'} backdrop-blur-sm pointer-events-none rounded-full flex items-center gap-2 transition-all duration-500 precision-indicator`}>
        <div className={`w-1.5 h-1.5 rounded-full ${renderData?.isHighPrecision ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]' : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]'}`} />
        <span className={`text-[11px] font-mono uppercase tracking-widest ${isLightBg ? 'text-gray-600' : 'text-gray-400'}`}>
          {renderData?.isHighPrecision ? 'High Precision' : 'Standard Float'}
        </span>
      </div>

      {/* Coordinate Grid Labels */}
      <div className={`absolute bottom-4 left-4 text-[10px] ${isLightBg ? 'text-gray-900' : 'text-gray-600'} space-y-2 font-mono uppercase tracking-tighter coordinate-labels`}>
        <div className="space-y-1">
          <div>X_OFF: {viewState.x.toFixed(2)}</div>
          <div>Y_OFF: {viewState.y.toFixed(2)}</div>
          <div>ZOOM: {viewState.scale.toFixed(1)}x</div>
        </div>
        <button 
          onClick={() => setViewState({ x: 0, y: 0, scale: 1 })}
          className={`pointer-events-auto px-2 py-1 ${isLightBg ? 'bg-gray-100 border-gray-300 hover:text-black' : 'bg-[#1A1A1E] border-[#2A2A2E] hover:text-white'} border text-[10px] text-gray-400 hover:border-[#61AFEF] transition-colors reset-button`}
        >
          RESET_VIEW
        </button>
      </div>
    </div>
  );
};

