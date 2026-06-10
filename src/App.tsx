/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useDebounce } from 'use-debounce';
import { CollatzGraph, SCHEMAS } from './components/CollatzGraph';
import { collatzCache } from './lib/collatzCache';
import { OEIS_LIBRARY } from './lib/oeisData';
import { OEIS_GENERATORS, OEIS_GEN_SAFE, OEIS_GEN_MAX } from './lib/oeisGenerators';
import { Zap, Download, RefreshCw, Layers, Info, MousePointer2, HelpCircle, X, BookOpen, ExternalLink, Bookmark, Sparkles, Trash2, Save, Upload } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface CollatzPreset {
  id?: string;
  name: string;
  pointsCount: number;
  maxStartValue: number;
  evenAngle: number;
  oddAngle: number;
  colorMethod: 'value' | 'frequency' | 'parity' | 'depth' | 'magnitude' | 'direction' | 'rotation' | 'stability' | 'pattern' | 'pattern_flow';
  colorSchema: 'one-dark' | 'sunset' | 'neon' | 'monochrome' | 'forest' | 'ocean' | 'cyber' | 'paper';
  seedMethod: string;
  manualSeeds?: string;
  lineWidthMethod: 'constant' | 'frequency' | 'depth' | 'magnitude';
  lineWidthScale: number;
  lineWidthExponent: number;
  lineOpacity: number;
  stretchColors: boolean;
  stretchWidth: boolean;
  whiteBalancing: boolean;
  bgColor: string;
}

const BUILTIN_PRESETS: CollatzPreset[] = [
  {
    name: 'Vintage Oceanic Map',
    pointsCount: 1200,
    maxStartValue: 1500000,
    evenAngle: 5.0,
    oddAngle: 10.0,
    colorMethod: 'direction',
    colorSchema: 'ocean',
    seedMethod: 'triangular',
    lineWidthMethod: 'depth',
    lineWidthScale: 1.4,
    lineWidthExponent: 0.7,
    lineOpacity: 0.75,
    stretchColors: true,
    stretchWidth: true,
    whiteBalancing: true,
    bgColor: '#F5F5ED'
  },
  {
    name: 'Mersenne Nebula Network',
    pointsCount: 50,
    maxStartValue: 10000000,
    evenAngle: 8.65,
    oddAngle: 16.0,
    colorMethod: 'depth',
    colorSchema: 'cyber',
    seedMethod: 'mersenne',
    lineWidthMethod: 'frequency',
    lineWidthScale: 1.2,
    lineWidthExponent: 0.7,
    lineOpacity: 0.85,
    stretchColors: true,
    stretchWidth: true,
    whiteBalancing: true,
    bgColor: '#020205'
  },
  {
    name: 'Symmetric Coral Reef',
    pointsCount: 2000,
    maxStartValue: 1000000,
    evenAngle: 8.65,
    oddAngle: 16.0,
    colorMethod: 'frequency',
    colorSchema: 'one-dark',
    seedMethod: 'random',
    lineWidthMethod: 'frequency',
    lineWidthScale: 1.0,
    lineWidthExponent: 0.7,
    lineOpacity: 0.8,
    stretchColors: true,
    stretchWidth: true,
    whiteBalancing: true,
    bgColor: '#000000'
  },
  {
    name: 'Golden Spiral Reef',
    pointsCount: 1800,
    maxStartValue: 2000000,
    evenAngle: 13.75,
    oddAngle: 22.5,
    colorMethod: 'depth',
    colorSchema: 'sunset',
    seedMethod: 'fibonacci',
    lineWidthMethod: 'depth',
    lineWidthScale: 1.2,
    lineWidthExponent: 0.7,
    lineOpacity: 0.85,
    stretchColors: true,
    stretchWidth: true,
    whiteBalancing: true,
    bgColor: '#020617'
  },
  {
    name: 'Neon Cyber Forest',
    pointsCount: 2000,
    maxStartValue: 500000,
    evenAngle: -12.0,
    oddAngle: 18.0,
    colorMethod: 'parity',
    colorSchema: 'neon',
    seedMethod: 'consecutive',
    lineWidthMethod: 'magnitude',
    lineWidthScale: 0.8,
    lineWidthExponent: 0.7,
    lineOpacity: 0.9,
    stretchColors: true,
    stretchWidth: true,
    whiteBalancing: true,
    bgColor: '#090909'
  },
  {
    name: 'Perfect Prism Math Web',
    pointsCount: 300,
    maxStartValue: 5000,
    evenAngle: -45.0,
    oddAngle: 45.0,
    colorMethod: 'rotation',
    colorSchema: 'cyber',
    seedMethod: 'primes',
    lineWidthMethod: 'frequency',
    lineWidthScale: 1.5,
    lineWidthExponent: 0.7,
    lineOpacity: 1.0,
    stretchColors: true,
    stretchWidth: true,
    whiteBalancing: true,
    bgColor: '#000000'
  },
  {
    name: 'Monochromatic Matrix',
    pointsCount: 2500,
    maxStartValue: 800000,
    evenAngle: -90.0,
    oddAngle: 90.0,
    colorMethod: 'stability',
    colorSchema: 'monochrome',
    seedMethod: 'selective_odds',
    lineWidthMethod: 'constant',
    lineWidthScale: 1.0,
    lineWidthExponent: 0.7,
    lineOpacity: 0.5,
    stretchColors: false,
    stretchWidth: true,
    whiteBalancing: true,
    bgColor: '#000000'
  }
];

const ANGLE_PRESETS = [
  { name: 'Symmetric', even: 8.65, odd: 16 },
  { name: 'Orthogonal (±45°)', even: -45, odd: 45 },
  { name: 'Structured (±30°)', even: -30, odd: 30 },
  { name: 'Golden Ratio', even: 13.75, odd: 22.5 },
  { name: 'Grid (±90°)', even: -90, odd: 90 },
  { name: 'Coral', even: 12, odd: 12 },
  { name: 'Radial', even: -5, odd: 25 },
  { name: 'Spiral', even: -12, odd: 18 },
  { name: 'Acute', even: 5, odd: 10 },
  { name: 'Wide Wing', even: -60, odd: 60 },
  { name: 'Burst', even: -20, odd: 40 },
];

const SEED_METHOD_OPTIONS = [
  { value: 'random', label: 'Random Distribution' },
  { value: 'primes', label: 'Primes Only (A000040)' },
  { value: 'consecutive', label: 'Sequential (A000027)' },
  { value: 'selective_odds', label: 'Odd Increments' },
  { value: 'odd_multiples_3', label: 'Odd Multiples of 3 (A016945)' },
  { value: 'fibonacci', label: 'Fibonacci (A000045)' },
  { value: 'fibonacci_offsets', label: 'Fibonacci + Offsets' },
  { value: 'triangular', label: 'Triangular (A000217)' },
  { value: 'powers_of_three', label: 'Powers of 3 (A000244)' },
  { value: 'lucas', label: 'Lucas Numbers (A000032)' },
  { value: 'mersenne', label: 'Mersenne Series (A000225)' },
  { value: 'catalan', label: 'Catalan Series (A000108)' },
  { value: 'squares', label: 'Perfect Squares (A000290)' },
  { value: 'recaman', label: "Recamán's (A005132)" },
  { value: 'lazy_caterer', label: 'Lazy Caterer (A000124)' },
  { value: 'factorials', label: 'Factorials (A000142)' },
  { value: 'cubes', label: 'Perfect Cubes (A000578)' },
  { value: 'woodall', label: 'Woodall (A003261)' },
  { value: 'cullen', label: 'Cullen (A002064)' },
  { value: 'primorials', label: 'Primorials (A002110)' },
  { value: 'highly_composite', label: 'Highly Composite (A002182)' },
  { value: 'perfect', label: 'Perfect Numbers (A000396)' },
  { value: 'collatz_maxima', label: 'Trajectory Records (A006884)' },
  { value: 'harshad', label: 'Harshad Numbers (A005349)' },
  { value: 'large_odds', label: 'Extreme Range Odds' },
  { value: 'manual', label: 'Manual Entry / Single Number' },
].sort((a, b) => a.label.localeCompare(b.label));

const AngleIndicator = ({ angle, label }: { angle: number, label: string }) => (
  <div className="flex flex-col items-center gap-1 mb-2">
    <div className="w-8 h-8 rounded-full border border-[#2A2A2E] relative flex items-center justify-center bg-[#050505]">
      <div 
        className="w-0.5 h-4 bg-[#61AFEF] absolute bottom-1/2 origin-bottom transition-transform duration-300"
        style={{ transform: `rotate(${angle}deg)` }}
      />
      <div className="w-1 h-1 rounded-full bg-gray-600" />
    </div>
    <span className="text-[10px] text-gray-500 uppercase">{label}</span>
  </div>
);

const HEAVY_THRESHOLDS: Record<string, { threshold: number; name: string; warningText: string }> = {
  fibonacci: { 
    threshold: 75, 
    name: 'Fibonacci Sequence', 
    warningText: 'Fibonacci numbers scale exponentially, producing massive integers quickly. Calculating many paths can cause intense BigInt operations.' 
  },
  powers_of_three: { 
    threshold: 50, 
    name: 'Powers of Three', 
    warningText: 'Powers of 3 scale exponentially, leading to extremely large digits that make BigInt arithmetic intensive.' 
  },
  lucas: { 
    threshold: 75, 
    name: 'Lucas Numbers', 
    warningText: 'Lucas numbers scale exponentially, creating very large digits that take longer to calculate.' 
  },
  mersenne: { 
    threshold: 500, 
    name: 'Mersenne Numbers (2^n - 1)', 
    warningText: 'Mersenne numbers have notoriously deep trajectories and large values in Collatz branches. The optimized compute engine now handles them far more efficiently, but very high path counts can still be memory-intensive on slower devices.' 
  },
  catalan: { 
    threshold: 60, 
    name: 'Catalan Numbers', 
    warningText: 'Catalan numbers increase extremely fast, resulting in giant integers that slow down calculations.' 
  },
  factorials: { 
    threshold: 30, 
    name: 'Factorials Sequence', 
    warningText: 'Factorials grow extraordinarily fast (e.g. 100! has over 150 digits), creating very heavy BigInt calculations.' 
  },
  woodall: { 
    threshold: 80, 
    name: 'Woodall Numbers (n*2^n - 1)', 
    warningText: 'Woodall series grow exponentially, generating extremely large integers and deep Collatz paths.' 
  },
  cullen: { 
    threshold: 80, 
    name: 'Cullen Numbers (n*2^n + 1)', 
    warningText: 'Cullen series grow exponentially, generating extremely large integers and deep Collatz paths.' 
  },
  primorials: { 
    threshold: 40, 
    name: 'Primorials', 
    warningText: 'Primorial values multiply consecutive primes together, causing rapid growth in digit length.' 
  },
  highly_composite: { 
    threshold: 80, 
    name: 'Highly Composite Numbers', 
    warningText: 'Locating highly composite numbers requires searching divisors through wide ranges of integers.' 
  }
};


export default function App() {
  const [pointsCount, setPointsCount] = useState(1200);
  const [unlockedHeavyMethods, setUnlockedHeavyMethods] = useState<Record<string, boolean>>({});
  const [heavyPrompt, setHeavyPrompt] = useState<{
    method: string;
    requestedCount: number;
    threshold: number;
    warningText: string;
    unlockMax?: number;
    onConfirm: () => void;
    onCancel: () => void;
  } | null>(null);

  const [maxStartValue, setMaxStartValue] = useState(1500000);
  const [evenAngle, setEvenAngle] = useState(5.0);
  const [oddAngle, setOddAngle] = useState(10.0);
  const [colorMethod, setColorMethod] = useState<'value' | 'frequency' | 'parity' | 'depth' | 'magnitude' | 'direction' | 'rotation' | 'stability' | 'pattern' | 'pattern_flow'>('direction');
  const [colorSchema, setColorSchema] = useState<'one-dark' | 'sunset' | 'neon' | 'monochrome' | 'forest' | 'ocean' | 'cyber' | 'paper'>('ocean');
  const [seedMethod, setSeedMethod] = useState<'random' | 'primes' | 'consecutive' | 'selective_odds' | 'odd_multiples_3' | 'fibonacci' | 'fibonacci_offsets' | 'triangular' | 'powers_of_three' | 'large_odds' | 'lucas' | 'mersenne' | 'catalan' | 'squares' | 'recaman' | 'lazy_caterer' | 'factorials' | 'cubes' | 'woodall' | 'cullen' | 'primorials' | 'manual' | 'oeis'>('triangular');
  const [manualSeeds, setManualSeeds] = useState("27");
  const [lineWidthMethod, setLineWidthMethod] = useState<'constant' | 'frequency' | 'depth' | 'magnitude'>('depth');
  const [lineWidthScale, setLineWidthScale] = useState(1.4);
  const [lineWidthExponent, setLineWidthExponent] = useState(0.7);
  const [lineOpacity, setLineOpacity] = useState(0.75);
  const [stretchColors, setStretchColors] = useState(true);
  const [stretchWidth, setStretchWidth] = useState(true);
  const [whiteBalancing, setWhiteBalancing] = useState(true);
  const [bgColor, setBgColor] = useState('#F5F5ED');
  const [isBgSelectorOpen, setIsBgSelectorOpen] = useState(false);
  const [isPaletteSelectorOpen, setIsPaletteSelectorOpen] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isPresetsMenuOpen, setIsPresetsMenuOpen] = useState(false);
  const [presetSaveName, setPresetSaveName] = useState('');
  const [customPresets, setCustomPresets] = useState<CollatzPreset[]>(() => {
    try {
      const saved = localStorage.getItem('collatz_custom_presets');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const [presetMessage, setPresetMessage] = useState<{ text: string, type: 'success' | 'error' } | null>(null);

  const [oeisQuery, setOeisQuery] = useState('');
  const [oeisOpen, setOeisOpen] = useState(false);
  const [oeisHighlight, setOeisHighlight] = useState(0);
  const [oeisKey, setOeisKey] = useState('');
  const [oeisLoadedKey, setOeisLoadedKey] = useState('');
  const [oeisCommittedLabel, setOeisCommittedLabel] = useState('');

  const oeisEntries = useMemo(
    () => Object.entries(OEIS_LIBRARY).map(([key, entry]) => ({ key, ...entry })),
    []
  );

  const oeisMatches = useMemo(() => {
    const q = oeisQuery.trim().toLowerCase();
    if (!q) return [];
    const digits = q.replace(/[^0-9]/g, '');
    return oeisEntries
      .filter(e =>
        e.key.toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        (digits.length > 0 && e.key.includes(digits))
      )
      .slice(0, 100);
  }, [oeisQuery, oeisEntries]);

  const loadOeisKey = (key: string) => {
    const entry = OEIS_LIBRARY[key];
    if (!entry) return;
    const label = `${key} — ${entry.name}`;
    setOeisQuery(label);
    setOeisCommittedLabel(label);
    setOeisOpen(false);
    setOeisLoadedKey(key);
    if (OEIS_GENERATORS[key]) {
      // Formula-backed: generate as many paths as the slider allows.
      setOeisKey(key);
      setSeedMethod('oeis');
    } else {
      // No closed form: fall back to the bundled finite term list.
      setOeisKey('');
      setManualSeeds(entry.terms.join(', '));
      setSeedMethod('manual');
    }
  };

  // Resizable left control panel
  const SIDEBAR_MIN_WIDTH = 240;
  const SIDEBAR_MAX_WIDTH = 560;
  const SIDEBAR_DEFAULT_WIDTH = 288;
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('collatz_sidebar_width');
      const parsed = saved ? parseInt(saved, 10) : NaN;
      if (!Number.isNaN(parsed)) {
        return Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, parsed));
      }
    } catch (e) {
      // ignore
    }
    return SIDEBAR_DEFAULT_WIDTH;
  });
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('collatz_sidebar_width', String(sidebarWidth));
    } catch (e) {
      // ignore
    }
  }, [sidebarWidth]);

  useEffect(() => {
    if (!isResizingSidebar) return;
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
    };
  }, [isResizingSidebar]);

  const startSidebarResize = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsResizingSidebar(true);
    const startX = e.clientX;
    const startWidth = sidebarWidth;

    const onMove = (moveEvent: PointerEvent) => {
      const delta = moveEvent.clientX - startX;
      const next = Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, startWidth + delta));
      setSidebarWidth(next);
    };
    const onUp = () => {
      setIsResizingSidebar(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, [sidebarWidth]);

  const resetSidebarWidth = useCallback(() => {
    setSidebarWidth(SIDEBAR_DEFAULT_WIDTH);
  }, []);

  // Auto clear message after 5 seconds
  useEffect(() => {
    if (presetMessage) {
      const timer = setTimeout(() => {
        setPresetMessage(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [presetMessage]);

  const downloadPreset = (preset: CollatzPreset) => {
    try {
      const pCopy = { ...preset };
      delete pCopy.id;
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(pCopy, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      const sanitizedName = preset.name.toLowerCase().replace(/[^a-z0-9]/gi, '_');
      downloadAnchor.setAttribute("download", `collatz_preset_${sanitizedName}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      setPresetMessage({ text: `Downloaded "${preset.name}" JSON file`, type: 'success' });
    } catch (e) {
      setPresetMessage({ text: 'Failed to download preset', type: 'error' });
    }
  };

  const exportAllPresets = () => {
    try {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(customPresets, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `collatz_presets_backup.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      setPresetMessage({ text: `Exported ${customPresets.length} presets to backup file`, type: 'success' });
    } catch (e) {
      setPresetMessage({ text: 'Failed to export backup', type: 'error' });
    }
  };

  const handleImportPreset = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target?.result as string);
        
        const isValidPreset = (obj: any): obj is CollatzPreset => {
          return obj && typeof obj === 'object' && typeof obj.name === 'string';
        };

        if (Array.isArray(json)) {
          // Bulk import
          const validPresets = json.filter(isValidPreset).map((p, idx) => ({
            ...p,
            id: p.id || (Date.now() + idx).toString() + Math.random().toString(36).substring(2, 5)
          }));
          if (validPresets.length > 0) {
            setCustomPresets(prev => [...validPresets, ...prev]);
            setPresetMessage({ text: `Imported ${validPresets.length} presets successfully!`, type: 'success' });
          } else {
            setPresetMessage({ text: 'No valid presets found in JSON array', type: 'error' });
          }
        } else if (isValidPreset(json)) {
          // Single import
          const newPreset = {
            ...json,
            id: json.id || Date.now().toString()
          };
          setCustomPresets(prev => [newPreset, ...prev]);
          applyPreset(newPreset);
          setPresetMessage({ text: `Imported and applied "${newPreset.name}"!`, type: 'success' });
        } else {
          setPresetMessage({ text: 'Invalid file structure', type: 'error' });
        }
      } catch (err) {
        setPresetMessage({ text: 'Error parsing JSON file. Is it valid JSON?', type: 'error' });
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const [cacheStats, setCacheStats] = useState(() => collatzCache.getStats());

  useEffect(() => {
    return collatzCache.subscribe(() => {
      setCacheStats(collatzCache.getStats());
    });
  }, []);

  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
  const [isChangelogOpen, setIsChangelogOpen] = useState(false);
  const [activeTooltip, setActiveTooltip] = useState<{ text: string, x: number, y: number } | null>(null);
  const [key, setKey] = useState(0);
  const [stats, setStats] = useState({ computeTime: '0.00ms', memory: '0.0 MB', nodes: 0, edges: 0 });

  useEffect(() => {
    try {
      localStorage.setItem('collatz_custom_presets', JSON.stringify(customPresets));
    } catch (e) {
      console.error(e);
    }
  }, [customPresets]);

  const applyPreset = (preset: CollatzPreset) => {
    if (preset.seedMethod && HEAVY_THRESHOLDS[preset.seedMethod]) {
      const config = HEAVY_THRESHOLDS[preset.seedMethod];
      const needsUnlock = preset.pointsCount !== undefined && preset.pointsCount > config.threshold;
      setUnlockedHeavyMethods(prev => ({ ...prev, [preset.seedMethod]: needsUnlock }));
    }
    if (preset.pointsCount !== undefined) setPointsCount(preset.pointsCount);
    if (preset.maxStartValue !== undefined) setMaxStartValue(preset.maxStartValue);
    if (preset.evenAngle !== undefined) setEvenAngle(preset.evenAngle);
    if (preset.oddAngle !== undefined) setOddAngle(preset.oddAngle);
    if (preset.colorMethod !== undefined) setColorMethod(preset.colorMethod);
    if (preset.colorSchema !== undefined) setColorSchema(preset.colorSchema);
    if (preset.seedMethod !== undefined) setSeedMethod(preset.seedMethod as any);
    if (preset.manualSeeds !== undefined) setManualSeeds(preset.manualSeeds);
    if (preset.lineWidthMethod !== undefined) setLineWidthMethod(preset.lineWidthMethod);
    if (preset.lineWidthScale !== undefined) setLineWidthScale(preset.lineWidthScale);
    if (preset.lineWidthExponent !== undefined) setLineWidthExponent(preset.lineWidthExponent);
    if (preset.lineOpacity !== undefined) setLineOpacity(preset.lineOpacity);
    if (preset.stretchColors !== undefined) setStretchColors(preset.stretchColors);
    if (preset.stretchWidth !== undefined) setStretchWidth(preset.stretchWidth);
    if (preset.whiteBalancing !== undefined) setWhiteBalancing(preset.whiteBalancing);
    if (preset.bgColor !== undefined) setBgColor(preset.bgColor);
  };

  const [debouncedPointsCount] = useDebounce(pointsCount, 600);
  const [debouncedMaxStartValue] = useDebounce(maxStartValue, 600);
  const [debouncedEvenAngle] = useDebounce(evenAngle, 400);
  const [debouncedOddAngle] = useDebounce(oddAngle, 400);
  const [debouncedLineWidthExponent] = useDebounce(lineWidthExponent, 400);

  const COLOR_METHOD_DESCRIPTIONS = {
    value: "Color by literal number value (Normalized bits)",
    frequency: "Heatmap of path popularity (Traffic intensity)",
    parity: "Binary state (Even vs Odd transitions)",
    depth: "Generational distance from root (1)",
    magnitude: "Number scale (Logarithmic size)",
    direction: "Compass heading based on visual angle",
    rotation: "Total winding number (Accumulated turns)",
    stability: "Sustained spirals (Consecutive same-direction turns)",
    pattern: "Bitmask repetition (OE, EEO, etc sequence detection)",
    pattern_flow: "Hybrid intensity: Pattern hue + Traffic flow brightness"
  };

  const SEED_METHOD_DESCRIPTIONS = {
    random: "Starts with random numbers. [Efficiency: High]",
    primes: "Calculates prime numbers sequentially (A000040). [Complexity: High]",
    consecutive: "Sequential seeds 2, 3... (A000027). [Efficiency: High]",
    selective_odds: "Large odd increments. [Efficiency: High]",
    odd_multiples_3: "Odd multiples of 3: 3, 9, 15, 21... = 6k+3 (A016945). [Efficiency: High]",
    fibonacci: "Fibonacci sequence growth (A000045). [Complexity: Medium, Cap: 800]",
    fibonacci_offsets: "Fibonacci bases with localized clusters. [Complexity: Medium]",
    triangular: "Geometric triangular growth (A000217). [Efficiency: High]",
    powers_of_three: "Exponential powers of 3 (A000244). [Complexity: Medium, Cap: 1200]",
    large_odds: "Heavy search at the upper seed bound. [Complexity: Extreme]",
    lucas: "Lucas number seeds (A000032). [Complexity: Medium, Cap: 800]",
    mersenne: "Mersenne numbers 2^n - 1 (A000225). [Complexity: Extreme, Cap: 800]",
    catalan: "Catalan structure (A000108). [Complexity: High, Cap: 400]",
    squares: "Perfect squares (A000290). [Efficiency: High]",
    recaman: "Recamán's Sequence (A005132). [Complexity: Medium]",
    lazy_caterer: "Lazy Caterer's Sequence (A000124). [Efficiency: High]",
    factorials: "Extreme Factorial growth (A000142). [Complexity: Extreme, Cap: 300]",
    cubes: "Perfect Cubes (A000578). [Efficiency: High]",
    woodall: "Woodall numbers n*2^n-1 (A003261). [Complexity: High, Cap: 450]",
    cullen: "Cullen numbers n*2^n+1 (A002064). [Complexity: High, Cap: 650]",
    primorials: "Primorials p_n# (A002110). [Complexity: Extreme, Cap: 180]",
    highly_composite: "Highly Composite Numbers (A002182). [Complexity: High, Cap: 120]",
    perfect: "Perfect Numbers (A000396). [Complexity: Extreme, Cap: 8]",
    collatz_maxima: "Collatz trajectory record-breakers (A006884). [Complexity: Extreme, Cap: 60]",
    harshad: "Harshad Numbers (A005349). [Efficiency: High]",
    manual: "Manual numeric input. Enter one or more values. [Efficiency: Direct]"
  };

  const BG_OPTIONS = [
    { name: 'Pure Black', value: '#000000' },
    { name: 'Pitch Gray', value: '#090909' },
    { name: 'Deep Navy', value: '#020617' },
    { name: 'Dark Slate', value: '#0F172A' },
    { name: 'Night Forest', value: '#064E3B' },
    { name: 'Dark Violet', value: '#1E1B4B' },
    { name: 'Studio White', value: '#FFFFFF' },
    { name: 'Cloud White', value: '#F8FAFC' },
    { name: 'Pale Rose', value: '#FFF1F2' },
    { name: 'Mint Cream', value: '#F0FFF4' },
    { name: 'Sky Glimmer', value: '#F0F9FF' },
    { name: 'Lemon Tint', value: '#FEFCE8' },
    { name: 'Amber Glow', value: '#FFFBEB' },
    { name: 'Violet Blush', value: '#F5F3FF' },
    { name: 'Soft Peach', value: '#FFF5F1' },
    { name: 'Alice Blue', value: '#F0F8FF' },
    { name: 'Classic Paper', value: '#F5F5ED' },
  ];

  const brightness = (hex: string) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return (r * 299 + g * 587 + b * 114) / 1000;
  };

  const SEED_METHOD_MAX_VALUES: Record<string, number> = {
    random: 100000,
    primes: 20000,
    consecutive: 100000,
    selective_odds: 100000,
    odd_multiples_3: 100000,
    fibonacci: 800,
    fibonacci_offsets: 100000,
    triangular: 100000,
    powers_of_three: 1200,
    lucas: 800,
    mersenne: 800,
    catalan: 400,
    squares: 100000,
    recaman: 100000,
    lazy_caterer: 100000,
    factorials: 300,
    cubes: 100000,
    woodall: 450,
    cullen: 650,
    primorials: 180,
    highly_composite: 120,
    perfect: 8,
    collatz_maxima: 60,
    harshad: 100000,
    large_odds: 10000,
    manual: 100000,
  };

  // OEIS formula mode gating: exponential sequences have a safe default cap that
  // can be unlocked (per-sequence, keyed by oeisKey) up to a higher ceiling.
  const oeisSafeCap = seedMethod === 'oeis' ? (OEIS_GEN_SAFE[oeisKey] || 1200) : 0;
  const oeisCeiling = seedMethod === 'oeis' ? (OEIS_GEN_MAX[oeisKey] || 1200) : 0;
  const oeisGated = seedMethod === 'oeis' && oeisCeiling > oeisSafeCap;
  const oeisUnlocked = !!unlockedHeavyMethods[oeisKey];
  const oeisExponential = oeisCeiling <= 2500; // exponential set has the tightest ceiling
  const oeisWarningText = oeisExponential
    ? 'This OEIS sequence grows exponentially, producing very large BigInt values. Generating many starting paths can be memory- and CPU-intensive and may briefly freeze the tab on slower devices.'
    : 'Generating this many starting paths is compute- and memory-intensive and may briefly freeze the tab on slower devices.';

  const currentMaxPoints = seedMethod === 'oeis'
    ? (oeisGated && !oeisUnlocked ? oeisSafeCap : oeisCeiling)
    : (unlockedHeavyMethods[seedMethod] || !HEAVY_THRESHOLDS[seedMethod])
      ? (SEED_METHOD_MAX_VALUES[seedMethod] || 100000)
      : HEAVY_THRESHOLDS[seedMethod].threshold;

  const handlePointsInput = (val: number) => {
    if (seedMethod === 'oeis') {
      const clampedVal = Math.max(1, Math.min(oeisCeiling, val));
      if (oeisGated && clampedVal > oeisSafeCap && !oeisUnlocked) {
        setHeavyPrompt({
          method: 'oeis',
          requestedCount: clampedVal,
          threshold: oeisSafeCap,
          warningText: oeisWarningText,
          unlockMax: oeisCeiling,
          onConfirm: () => {
            setUnlockedHeavyMethods(prev => ({ ...prev, [oeisKey]: true }));
            setPointsCount(clampedVal);
            setHeavyPrompt(null);
          },
          onCancel: () => {
            setPointsCount(oeisSafeCap);
            setHeavyPrompt(null);
          }
        });
      } else {
        setPointsCount(clampedVal);
      }
      return;
    }
    const config = HEAVY_THRESHOLDS[seedMethod];
    const absMax = SEED_METHOD_MAX_VALUES[seedMethod] || 100000;
    const clampedVal = Math.max(1, Math.min(absMax, val));

    if (config && clampedVal > config.threshold && !unlockedHeavyMethods[seedMethod]) {
      setHeavyPrompt({
        method: seedMethod,
        requestedCount: clampedVal,
        threshold: config.threshold,
        warningText: config.warningText,
        onConfirm: () => {
          setUnlockedHeavyMethods(prev => ({ ...prev, [seedMethod]: true }));
          setPointsCount(clampedVal);
          setHeavyPrompt(null);
        },
        onCancel: () => {
          setPointsCount(config.threshold);
          setHeavyPrompt(null);
        }
      });
    } else {
      setPointsCount(clampedVal);
    }
  };

  // Sync pointsCount and proactively lower it for heavy methods when switching
  useEffect(() => {
    // OEIS formula mode: clamp to the safe cap unless this sequence is unlocked.
    if (seedMethod === 'oeis') {
      const cap = (oeisGated && !oeisUnlocked) ? oeisSafeCap : oeisCeiling;
      if (pointsCount > cap) {
        setPointsCount(cap);
      }
      return;
    }

    const config = HEAVY_THRESHOLDS[seedMethod];
    const absoluteMax = SEED_METHOD_MAX_VALUES[seedMethod] || 100000;
    
    if (config) {
      const isUnlocked = !!unlockedHeavyMethods[seedMethod];
      if (pointsCount > config.threshold && !isUnlocked) {
        // Show the prompt rather than silently clamping!
        setHeavyPrompt({
          method: seedMethod,
          requestedCount: Math.min(absoluteMax, pointsCount),
          threshold: config.threshold,
          warningText: config.warningText,
          onConfirm: () => {
            setUnlockedHeavyMethods(prev => ({ ...prev, [seedMethod]: true }));
            setPointsCount(Math.min(absoluteMax, pointsCount));
            setHeavyPrompt(null);
          },
          onCancel: () => {
            setPointsCount(config.threshold);
            setHeavyPrompt(null);
          }
        });
      } else if (pointsCount > absoluteMax) {
        setPointsCount(absoluteMax);
      }
    } else {
      if (pointsCount > absoluteMax) {
        setPointsCount(absoluteMax);
      }
    }
  }, [seedMethod, oeisKey]); // Re-run when method or formula sequence changes

  const handleRefresh = () => {
    setKey(prev => prev + 1);
  };

  const toggleTooltip = (e: React.MouseEvent, text: string) => {
    e.stopPropagation();
    if (activeTooltip?.text === text) {
      setActiveTooltip(null);
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      setActiveTooltip({
        text,
        x: rect.right + 10,
        y: rect.top
      });
    }
  };

  const CHANGELOG = [
    { version: 'v1.8.2', date: '2026-06-10', changes: ['Open-sourced! Added a "Contribute on GitHub" link so anyone can explore the code and contribute'] },
    { version: 'v1.8.1', date: '2026-06-09', changes: ['Expanded the offline OEIS library to ~100 sequences with 59 formula-backed entries (nonagonal/decagonal & centered figurate numbers, pyramidal numbers, sums of cubes, binomial columns, more power and Lucas-style recurrences)', 'OEIS dropdown now lists every match (scrollable) and tags each result as "formula" (unlimited paths) or "fixed" (bundled terms)', 'Sequences without a closed form now explain that their path count is fixed to the bundled terms'] },
    { version: 'v1.8.0', date: '2026-06-09', changes: ['New OEIS Lookup with autosuggest — search by A-number or name and a match loads instantly', 'Offline library of ~100 classic integer sequences (primes, Fibonacci, Catalan, partitions, Bell, Motzkin, figurate numbers, and more)', 'Formula-backed sequences generate as many starting paths as the slider allows, instead of being capped at the bundled term count'] },
    { version: 'v1.7.0', date: '2026-06-09', changes: ['New "Odd Multiples of 3" seed method (3, 9, 15, 21... = 6k+3, A016945)', 'Raised Mersenne safe path cap to 500 thanks to the faster engine', 'Recalibrated heavy-sequence unlock limits to empirically computable values'] },
    { version: 'v1.6.0', date: '2026-06-08', changes: ['Full integer-interned compute engine (dense indices replace decimal-string node keys)', 'Shared-tail trajectory tracing & array-backed frequency pass', 'Optimized SVG render loop (hoisted invariants, batched path assembly) — visually identical output'] },
    { version: 'v1.5.0', date: '2026-06-07', changes: ['Dual-Tier Multi-Threaded Cache (separate physics topology vs. color render cache)', 'Asynchronous worker serialization to prevent overlapping process locks', 'Real-time virtual memory telemetry & cache manager interface'] },
    { version: 'v1.4.2', date: '2026-05-19', changes: ['Added contextual Info tooltips', 'Interactive project documentation modal', 'New Info menu in navigation bar'] },
    { version: 'v1.4.1', date: '2026-05-19', changes: ['High-performance Canvas-based renderer', 'Improved zoom/pan fluidity', 'Optimized memory usage for large forests'] },
    { version: 'v1.4.0', date: '2026-05-18', changes: ['BigInt support for arbitrary magnitude seeds', 'Bitwise trajectory calculation', 'Fixed 5000-point path limit (True full paths)'] },
    { version: 'v1.3.5', date: '2026-05-18', changes: ['Added Heavy Seed methods (Woodall, Cullen)', 'Proactive path-count throttling for complex sequences'] },
    { version: 'v1.3.0', date: '2026-05-18', changes: ['Custom Color Engine integration', 'Traffic Flow and Bit Parity color mapping', 'Advanced width normalization controls'] },
  ];

  return (
    <div 
      className="h-screen w-full bg-[#0A0A0B] text-[#D1D1D1] font-mono flex flex-col overflow-hidden select-none"
      onClick={() => setActiveTooltip(null)}
    >
      {/* Tooltip Portal / Overlay */}
      <AnimatePresence>
        {activeTooltip && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.9, x: -10 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.9, x: -10 }}
            className="fixed z-[100] bg-[#1E1E24] border border-[#61AFEF] p-3 shadow-2xl max-w-[200px] rounded"
            style={{ 
              top: activeTooltip.y, 
              left: activeTooltip.x,
              boxShadow: '0 0 20px rgba(97, 175, 239, 0.2)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-[10px] leading-relaxed text-gray-200">{activeTooltip.text}</p>
            <div className="mt-2 text-[10px] text-[#61AFEF] uppercase font-bold tracking-widest animate-pulse italic">Contextual Insight</div>
            {/* Arrow */}
            <div className="absolute top-3 -left-1 w-2 h-2 bg-[#1E1E24] border-l border-b border-[#61AFEF] rotate-45" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Heavy computation safety prompt */}
      <AnimatePresence>
        {heavyPrompt && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={heavyPrompt.onCancel}
              className="absolute inset-0 bg-black/85 backdrop-blur-md"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md bg-[#0D0D0F] border border-[#D19A66]/40 shadow-2xl rounded flex flex-col overflow-hidden"
              style={{ boxShadow: '0 0 30px rgba(209, 154, 102, 0.15)' }}
            >
              <div className="p-4 border-b border-[#2A2A2E] flex items-center gap-3 bg-[#111114]">
                <div className="w-8 h-8 rounded-full bg-[#D19A66]/10 flex items-center justify-center text-[#D19A66]">
                  <span className="text-xl">⚠️</span>
                </div>
                <div>
                  <h2 className="text-xs font-bold text-white tracking-widest uppercase font-mono">Heavy Load Warning</h2>
                  <p className="text-[11px] text-[#D19A66] font-mono tracking-wider uppercase font-semibold">{HEAVY_THRESHOLDS[heavyPrompt.method]?.name || "Exponential Sequence Calculation"}</p>
                </div>
              </div>
              
              <div className="p-6 space-y-4">
                <p className="text-xs leading-relaxed text-gray-300 font-mono">
                  {heavyPrompt.warningText}
                </p>
                <div className="p-3 bg-[#1C1C1F] border border-red-500/20 text-[10px] rounded text-[#E06C75] leading-relaxed font-mono">
                  <span className="font-bold uppercase tracking-wider block mb-1">Estimated Load: EXPONENTIAL</span>
                  {heavyPrompt.requestedCount > heavyPrompt.threshold ? (
                    <>
                      You are attempting to calculate <span className="font-bold underline text-white">{heavyPrompt.requestedCount} starting paths</span>. 
                      This will override the recommended safe barrier of {heavyPrompt.threshold} paths. On slower devices, this computation can freeze the browser thread.
                    </>
                  ) : (
                    <>
                      You are unlocking the full range (up to <span className="font-bold underline text-white">{heavyPrompt.unlockMax || SEED_METHOD_MAX_VALUES[heavyPrompt.method] || 1000} paths</span>). 
                      This allows selecting deep starting paths that can trigger highly intensive calculations on slower devices.
                    </>
                  )}
                </div>
                <p className="text-xs text-gray-400 font-mono">Are you sure you want to proceed with this computation?</p>
              </div>

              <div className="p-4 bg-[#111114] border-t border-[#2A2A2E] flex justify-end gap-3">
                <button
                  onClick={heavyPrompt.onCancel}
                  className="px-3 py-1.5 border border-[#2A2A2E] bg-[#1A1A1E] text-gray-400 hover:text-white transition-colors text-[10px] uppercase font-mono rounded cursor-pointer"
                >
                  No, keep safe
                </button>
                <button
                  onClick={heavyPrompt.onConfirm}
                  className="px-4 py-1.5 bg-[#D19A66] text-black hover:bg-[#E5AA75] font-bold text-[10px] uppercase font-mono rounded cursor-pointer transition-transform active:scale-95 shadow-lg"
                >
                  Yes, calculate anyway
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Info Modal */}
      <AnimatePresence>
        {isInfoModalOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsInfoModalOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-md"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-2xl bg-[#0D0D0F] border border-[#2A2A2E] shadow-2xl rounded-sm overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-6 border-b border-[#2A2A2E] flex items-center justify-between bg-[#111114]">
                <div className="flex items-center gap-3">
                  <BookOpen className="w-5 h-5 text-[#61AFEF]" />
                  <h2 className="text-sm font-bold text-white tracking-widest uppercase italic">Project: Collatz Forest</h2>
                </div>
                <button 
                  onClick={() => setIsInfoModalOpen(false)}
                  className="text-gray-500 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="p-8 overflow-y-auto custom-scrollbar space-y-8">
                <section className="space-y-3">
                  <h3 className="text-[#61AFEF] text-[10px] uppercase font-bold tracking-widest">The Conjecture</h3>
                  <p className="text-xs leading-relaxed text-gray-400">
                    The Collatz conjecture is one of the most famous unsolved problems in mathematics. 
                    Take any positive integer <span className="text-[#E06C75]">n</span>. 
                    If it's even, divide by 2 (<span className="text-[#98C379]">n/2</span>). 
                    If it's odd, multiply by 3 and add 1 (<span className="text-[#D19A66]">3n+1</span>). 
                    The conjecture claims that no matter what value you start with, you will always eventually reach 1.
                  </p>
                </section>

                <section className="space-y-3">
                  <h3 className="text-[#61AFEF] text-[10px] uppercase font-bold tracking-widest">The Visualization</h3>
                  <p className="text-xs leading-relaxed text-gray-400">
                    In this explorer, we represent trajectories as branches in a forest. 
                    Each node (number) connects back to its successor. 
                    <span className="text-[#61AFEF]">Even</span> numbers turn by a specific angle, and <span className="text-[#E06C75]">Odd</span> numbers turn by another. 
                    Over thousands of paths, organic "trees" and "coral" structures emerge, revealing the mathematical architecture of the loop.
                  </p>
                </section>

                <section className="space-y-3">
                  <h3 className="text-[#61AFEF] text-[10px] uppercase font-bold tracking-widest">Two-Layer Cache Engine</h3>
                  <p className="text-xs leading-relaxed text-gray-400">
                    To maintain high performance, a <span className="text-[#98C379]">Dual-Tier Cache Engine</span> is utilized. The geometric topology cache stores the heavy math coordinate plotting calculations, allowing instant on-the-fly rendering when adjusting visual-only variables like color schemes or line width formulas. Lightweight SVG path-groups are cached independently, yielding immediate UI feedback without calculation lag.
                  </p>
                </section>

                <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-black/20 p-4 border border-white/5 rounded">
                    <h4 className="text-[10px] text-gray-500 uppercase mb-2">Controls</h4>
                    <ul className="text-[10px] space-y-2 text-gray-400 list-disc pl-4">
                      <li><span className="text-white">Path Count:</span> Total starting numbers to compute.</li>
                      <li><span className="text-white">Target Magnitude:</span> Limits the maximum start value.</li>
                      <li><span className="text-white">Branch Geometry:</span> Defines the 'bend' of even/odd steps.</li>
                      <li><span className="text-white">Color Engine:</span> Maps path data to visual colors.</li>
                    </ul>
                  </div>
                  <div className="bg-black/20 p-4 border border-white/5 rounded">
                    <h4 className="text-[10px] text-gray-500 uppercase mb-2">Navigation</h4>
                    <ul className="text-[10px] space-y-2 text-gray-400 list-disc pl-4">
                      <li><span className="text-white">Scroll:</span> Zoom in/out of the forest.</li>
                      <li><span className="text-white">Drag:</span> Pan across the mathematical space.</li>
                      <li><span className="text-white">Export:</span> High-res SVG/PNG for desktop use.</li>
                    </ul>
                  </div>
                </section>

                <div className="pt-4 border-t border-[#2A2A2E] flex justify-between items-center">
                  <div className="flex items-center gap-4">
                    <a 
                      href="https://en.wikipedia.org/wiki/Collatz_conjecture" 
                      target="_blank" 
                      rel="noreferrer"
                      className="text-[11px] text-gray-500 flex items-center gap-1 hover:text-[#61AFEF] transition-colors"
                    >
                      Read on Wikipedia <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                    <a 
                      href="https://github.com/zegerk/collatz" 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-[11px] text-gray-500 flex items-center gap-1 hover:text-[#98C379] transition-colors"
                    >
                      Contribute on GitHub <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                  <p className="text-[10px] text-gray-600 italic uppercase">Theoretical Math Lab v1.8.2</p>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Changelog Modal */}
      <AnimatePresence>
        {isChangelogOpen && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsChangelogOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md bg-[#1A1A1E] border border-[#2A2A2E] shadow-2xl rounded-sm overflow-hidden flex flex-col"
            >
              <div className="p-4 border-b border-[#2B2B2F] flex items-center justify-between bg-[#212126]">
                <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Version History</h3>
                <button onClick={() => setIsChangelogOpen(false)} className="text-gray-500 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 max-h-[400px] overflow-y-auto custom-scrollbar space-y-6">
                {CHANGELOG.map((entry) => (
                  <div key={entry.version} className="space-y-2">
                    <div className="flex justify-between items-baseline">
                      <span className="text-[#61AFEF] text-sm font-bold">{entry.version}</span>
                      <span className="text-[11px] text-gray-600 font-mono italic">{entry.date}</span>
                    </div>
                    <ul className="space-y-1.5">
                      {entry.changes.map((change, i) => (
                        <li key={i} className="text-[10px] text-gray-400 flex gap-2">
                          <span className="text-[#98C379]">•</span>
                          {change}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Header Navigation */}
      <header className="h-12 border-b border-[#2A2A2E] flex items-center justify-between px-4 bg-[#111114]">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-[#E06C75] rounded-full shadow-[0_0_8px_#E06C75]"></div>
            <span className="font-bold text-white tracking-tighter">Collatz Sequence Visualizer</span>
          </div>
          <nav className="hidden md:flex gap-4 text-[10px] text-gray-500 uppercase tracking-widest">
            <span className="text-[#61AFEF] border-b border-[#61AFEF] pb-1 cursor-pointer">Visualization</span>
            <div className="relative">
              <button
                type="button"
                aria-haspopup="true"
                aria-expanded={isExportMenuOpen}
                onClick={() => setIsExportMenuOpen(!isExportMenuOpen)}
                className={`uppercase tracking-widest cursor-pointer flex items-center gap-1 transition-colors ${isExportMenuOpen ? 'text-[#61AFEF]' : 'hover:text-gray-300'}`}
              >
                Export
                <svg className={`w-2.5 h-2.5 transition-transform duration-200 ${isExportMenuOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
              </button>
              <AnimatePresence>
                {isExportMenuOpen && (
                  <motion.div 
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.95 }}
                    className="absolute top-full left-0 mt-3 w-40 bg-[#1A1A1E] border border-[#2A2A2E] z-50 shadow-2xl overflow-hidden rounded-sm"
                  >
                    <button 
                      type="button"
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent('export-trigger', { detail: 'png' }));
                        setIsExportMenuOpen(false);
                      }}
                      className="w-full px-4 py-2.5 hover:bg-[#2A2A2E] cursor-pointer text-[10px] text-gray-300 hover:text-white transition-colors border-b border-[#2A2A2E]/50 flex items-center justify-between"
                    >
                      Save as PNG
                      <div className="w-1.5 h-1.5 rounded-full bg-[#E06C75]/40" />
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent('export-trigger', { detail: 'svg' }));
                        setIsExportMenuOpen(false);
                      }}
                      className="w-full px-4 py-2.5 hover:bg-[#2A2A2E] cursor-pointer text-[10px] text-gray-300 hover:text-white transition-colors border-b border-[#2A2A2E]/50 flex items-center justify-between"
                    >
                      Save as SVG
                      <div className="w-1.5 h-1.5 rounded-full bg-[#61AFEF]/40" />
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        window.print();
                        setIsExportMenuOpen(false);
                      }}
                      className="w-full px-4 py-2.5 hover:bg-[#2A2A2E] cursor-pointer text-[10px] text-gray-300 hover:text-white transition-colors flex items-center justify-between"
                    >
                      Print View
                      <div className="w-1.5 h-1.5 rounded-full bg-[#98C379]/40" />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="relative">
              <button
                type="button"
                aria-haspopup="true"
                aria-expanded={isPresetsMenuOpen}
                onClick={() => setIsPresetsMenuOpen(!isPresetsMenuOpen)}
                className={`uppercase tracking-widest cursor-pointer flex items-center gap-1 transition-colors ${isPresetsMenuOpen ? 'text-[#61AFEF]' : 'hover:text-gray-300'}`}
              >
                Presets
                <svg className={`w-2.5 h-2.5 transition-transform duration-200 ${isPresetsMenuOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
              </button>
              <AnimatePresence>
                {isPresetsMenuOpen && (
                  <motion.div 
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.95 }}
                    className="absolute top-full left-0 mt-3 w-80 bg-[#141416] border border-[#2A2A2E] z-50 shadow-2xl overflow-hidden rounded-sm flex flex-col max-h-[480px]"
                  >
                    <div className="px-3 py-2 border-b border-[#2A2A2E] bg-[#1A1A1E] flex items-center justify-between">
                      <span className="font-bold text-[#61AFEF] uppercase tracking-wider flex items-center gap-1 font-sans text-[11px]">
                        <Sparkles className="w-3 h-3 text-[#61AFEF]" /> Preset Manager
                      </span>
                    </div>

                    {/* Feedback Message notification banner */}
                    {presetMessage && (
                      <div className={`px-3 py-1.5 text-[10px] font-mono tracking-wide flex items-center justify-between shrink-0 ${
                        presetMessage.type === 'success' ? 'bg-[#98C379]/10 text-[#98C379] border-b border-[#98C379]/25' : 'bg-[#E06C75]/10 text-[#E06C75] border-b border-[#E06C75]/25'
                      }`}>
                        <span className="truncate">{presetMessage.text}</span>
                        <button 
                          onClick={(e) => { e.stopPropagation(); setPresetMessage(null); }}
                          className="hover:opacity-80 p-0.5 ml-1 shrink-0"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    )}

                    {/* Save Current State Form */}
                    <div className="p-3 border-b border-[#2A2A2E] bg-[#111113]">
                      <div className="text-[10px] text-gray-500 uppercase tracking-widest mb-1 font-bold">Save Current Config</div>
                      <div className="flex gap-1.5">
                        <input 
                          type="text"
                          placeholder="My preset name..."
                          value={presetSaveName}
                          onChange={(e) => setPresetSaveName(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          className="flex-1 bg-[#0A0A0B] border border-[#2A2A2E] px-2 py-1 outline-none text-[11px] text-white focus:border-[#61AFEF] rounded-sm placeholder:text-gray-600 font-mono"
                        />
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!presetSaveName.trim()) return;
                            const newPreset: CollatzPreset = {
                              id: Date.now().toString(),
                              name: presetSaveName.trim(),
                              pointsCount,
                              maxStartValue,
                              evenAngle,
                              oddAngle,
                              colorMethod,
                              colorSchema,
                              seedMethod,
                              manualSeeds,
                              lineWidthMethod,
                              lineWidthScale,
                              lineWidthExponent,
                              lineOpacity,
                              stretchColors,
                              stretchWidth,
                              whiteBalancing,
                              bgColor
                            };
                            setCustomPresets(prev => [newPreset, ...prev]);
                            setPresetSaveName('');
                            setPresetMessage({ text: `Saved custom preset: "${newPreset.name}"`, type: 'success' });
                          }}
                          className="bg-[#2A2A2E] hover:bg-[#61AFEF] hover:text-black border border-[#2A2A2E] text-white font-bold px-2 py-1 tracking-widest uppercase transition-colors rounded-sm text-[10px] active:scale-95 flex items-center gap-1 shrink-0"
                        >
                          <Save className="w-2.5 h-2.5" /> Save
                        </button>
                      </div>
                    </div>

                    {/* Custom Presets */}
                    {customPresets.length > 0 && (
                      <div className="border-b border-[#2A2A2E] flex flex-col">
                        <div className="px-3 py-1 bg-[#1A1A1E] text-[10px] text-gray-500 uppercase tracking-wider font-bold">Saved Configurations ({customPresets.length})</div>
                        <div className="max-h-28 overflow-y-auto custom-scrollbar">
                          {customPresets.map((preset) => (
                            <div 
                              key={preset.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => {
                                applyPreset(preset);
                                setIsPresetsMenuOpen(false);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  applyPreset(preset);
                                  setIsPresetsMenuOpen(false);
                                }
                              }}
                              className="px-3 py-1.5 hover:bg-[#2A2A2E] cursor-pointer flex items-center justify-between group transition-colors border-b border-[#2A2A2E]/20 focus:outline-none focus:bg-[#2A2A2E]"
                            >
                              <div className="flex flex-col gap-0.5 max-w-[70%]">
                                <span className="text-white font-bold truncate tracking-tight">{preset.name}</span>
                                <span className="text-[7px] text-gray-500 font-nano truncate uppercase">
                                  {preset.seedMethod} • {preset.pointsCount} pts • {preset.evenAngle}° / {preset.oddAngle}°
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    downloadPreset(preset);
                                  }}
                                  className="text-gray-500 hover:text-[#61AFEF] p-0.5 transition-colors"
                                  title="Download Preset JSON"
                                >
                                  <Download className="w-2.5 h-2.5" />
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setCustomPresets(prev => prev.filter(p => p.id !== preset.id));
                                  }}
                                  className="text-gray-500 hover:text-[#E06C75] p-0.5 transition-colors"
                                  title="Delete Preset"
                                >
                                  <Trash2 className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Builtin presets */}
                    <div className="flex-1 flex flex-col min-h-0">
                      <div className="px-3 py-1 bg-[#1A1A1E] text-[10px] text-gray-500 uppercase tracking-wider font-bold shrink-0">Built-in Configurations</div>
                      <div className="max-h-48 overflow-y-auto custom-scrollbar flex-1">
                        {BUILTIN_PRESETS.map((preset) => {
                          const isMatch = Math.abs(evenAngle - preset.evenAngle) < 0.01 && 
                                          Math.abs(oddAngle - preset.oddAngle) < 0.01 && 
                                          seedMethod === preset.seedMethod && 
                                          colorSchema === preset.colorSchema && 
                                          colorMethod === preset.colorMethod;
                          return (
                            <button 
                              type="button"
                              key={preset.name}
                              onClick={() => {
                                applyPreset(preset);
                                setIsPresetsMenuOpen(false);
                              }}
                              className={`w-full text-left px-3 py-1.5 hover:bg-[#2A2A2E] cursor-pointer flex items-center justify-between transition-colors border-b border-[#2A2A2E]/20 ${isMatch ? 'bg-[#1E1E24]' : ''}`}
                            >
                              <div className="flex flex-col gap-0.5">
                                <span className={`${isMatch ? 'text-[#61AFEF] font-bold' : 'text-gray-300'} tracking-tight`}>{preset.name}</span>
                                <span className="text-[7px] text-gray-500 font-nano uppercase">
                                  {preset.seedMethod} • {preset.pointsCount} pts • {preset.evenAngle}° / {preset.oddAngle}°
                                </span>
                              </div>
                              {isMatch && <div className="w-1 h-1 rounded-full bg-[#61AFEF]" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* JSON Import/Export Bar */}
                    <div className="px-3 py-2 border-t border-[#2A2A2E] bg-[#111113] flex items-center justify-between gap-2 shrink-0">
                      <span className="text-[10px] text-gray-500 uppercase tracking-widest font-bold font-mono">JSON Tools</span>
                      <div className="flex gap-1.5 items-center">
                        <label className="flex items-center gap-1 px-2 py-0.5 border border-[#2A2A2E] bg-[#1A1A1E] text-gray-300 hover:text-white hover:bg-[#2A2A2E] hover:border-[#61AFEF]/50 transition-all rounded-sm font-mono text-[10px] tracking-wider uppercase cursor-pointer active:scale-95">
                          <Upload className="w-2.5 h-2.5 text-[#61AFEF]" />
                          Import
                          <input 
                            type="file" 
                            accept=".json" 
                            className="hidden" 
                            onChange={handleImportPreset}
                            onClick={(e) => e.stopPropagation()}
                          />
                        </label>
                        {customPresets.length > 0 && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              exportAllPresets();
                            }}
                            className="flex items-center gap-1 px-2 py-0.5 border border-[#2A2A2E] bg-[#1A1A1E] text-gray-300 hover:text-white hover:bg-[#2A2A2E] hover:border-[#61AFEF]/50 transition-all rounded-sm font-mono text-[10px] tracking-wider uppercase cursor-pointer active:scale-95 text-left"
                          >
                            <Download className="w-2.5 h-2.5 text-[#98C379]" />
                            Export All
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <button 
              type="button"
              onClick={() => setIsInfoModalOpen(true)}
              className="uppercase tracking-widest hover:text-[#61AFEF] cursor-pointer transition-colors flex items-center gap-1"
            >
              Info <HelpCircle className="w-2.5 h-2.5" />
            </button>
          </nav>
        </div>
        <div className="flex items-center gap-4 text-[11px]">
          <button 
            type="button"
            onClick={() => setIsChangelogOpen(true)}
            className="bg-[#2A2A2E] px-2 py-0.5 rounded text-gray-400 cursor-pointer hover:bg-[#323238] hover:text-[#61AFEF] transition-all flex items-center gap-1.5 active:scale-95"
          >
            v1.8.2
            <div className="w-1 h-1 rounded-full bg-[#61AFEF] animate-pulse" />
          </button>
        </div>
      </header>

      <main className="flex-1 flex overflow-hidden">
        {/* Left Control Sidebar */}
        <aside
          className="border-r border-[#2A2A2E] flex flex-col bg-[#0F0F12] shrink-0"
          style={{ width: sidebarWidth }}
        >
          <div className="p-4 flex flex-col gap-6 overflow-y-auto flex-1 custom-scrollbar">
            <section>
              <div className="flex items-center justify-between mb-2">
                <label className="text-[10px] text-gray-500 uppercase tracking-widest">Input Parameters</label>
                <HelpCircle 
                  className={`w-3 h-3 cursor-help transition-colors ${activeTooltip?.text.includes("breadth") ? 'text-[#61AFEF]' : 'text-gray-600 hover:text-[#61AFEF]'}`}
                  onClick={(e) => toggleTooltip(e, "Configure the breadth and depth of the mathematical search.")}
                />
              </div>
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-[11px] mb-1 items-center">
                    <span>Path Count</span>
                    <input 
                      type="number"
                      value={pointsCount}
                      max={currentMaxPoints}
                      onChange={(e) => handlePointsInput(parseInt(e.target.value) || 0)}
                      className="w-20 bg-[#1A1A1E] border border-[#2A2A2E] text-right px-2 py-0.5 outline-none focus:border-[#61AFEF] text-[10px] rounded-sm transition-colors tabular-nums"
                      style={{ color: pointsCount > 20000 ? '#E06C75' : pointsCount > 5000 ? '#D19A66' : '#61AFEF' }}
                    />
                  </div>
                  <input 
                    type="range" 
                    min="1" max={currentMaxPoints} step={pointsCount > 1000 ? 100 : 1}
                    value={pointsCount}
                    onChange={(e) => setPointsCount(parseInt(e.target.value))}
                    className="w-full h-1 bg-[#1A1A1E] rounded-full appearance-none outline-none accent-current cursor-pointer" 
                    style={{ color: pointsCount > 20000 ? '#E06C75' : pointsCount > 5000 ? '#D19A66' : '#61AFEF' }}
                  />
                  <div className="flex justify-between mt-1">
                    <span className="text-[10px] text-gray-600 uppercase">Sparse</span>
                    <span className={`text-[10px] uppercase tracking-tighter transition-all duration-300 ${
                      (seedMethod === 'large_odds' && pointsCount > 8000) || 
                      (seedMethod === 'primes' && pointsCount > 15000) || 
                      (pointsCount > 50000) 
                        ? 'text-[#E06C75] animate-pulse font-bold' 
                        : (pointsCount > 25000) ? 'text-[#D19A66]' : 'text-gray-600'
                    }`}>
                      {(seedMethod === 'large_odds' && pointsCount > 8000) || (seedMethod === 'primes' && pointsCount > 15000) || (pointsCount > 50000) ? '⚠ Extreme Load' : (pointsCount > 25000) ? 'Heavy Load' : ''}
                    </span>
                    <span className="text-[10px] text-gray-600 uppercase">Dense</span>
                  </div>

                  {oeisGated && !oeisUnlocked && (
                    <div className="mt-2.5 p-2.5 border border-[#D19A66]/30 bg-[#D19A66]/5 rounded-sm flex flex-col gap-1.5 text-left transition-all">
                      <span className="text-[10px] text-[#D19A66] font-bold uppercase tracking-wider flex items-center gap-1">
                        <span>⚠</span> SAFE RANGE ACTIVE
                      </span>
                      <span className="text-[7.5px] text-gray-400 font-mono leading-relaxed">
                        {oeisKey} is capped at {oeisSafeCap} paths to keep the visualization responsive. You can push it further.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setHeavyPrompt({
                            method: 'oeis',
                            requestedCount: oeisCeiling,
                            threshold: oeisSafeCap,
                            warningText: oeisWarningText,
                            unlockMax: oeisCeiling,
                            onConfirm: () => {
                              setUnlockedHeavyMethods(prev => ({ ...prev, [oeisKey]: true }));
                              setHeavyPrompt(null);
                            },
                            onCancel: () => {
                              setHeavyPrompt(null);
                            }
                          });
                        }}
                        className="mt-1 self-start font-mono text-[7.5px] font-bold text-black bg-[#D19A66] hover:bg-[#E5AA75] border border-[#D19A66] px-2 py-0.5 rounded-sm uppercase tracking-wider transition-all cursor-pointer active:scale-95 text-center"
                      >
                        Unlock Full Range (up to {oeisCeiling})
                      </button>
                    </div>
                  )}

                  {HEAVY_THRESHOLDS[seedMethod] && !unlockedHeavyMethods[seedMethod] && (
                    <div className="mt-2.5 p-2.5 border border-[#D19A66]/30 bg-[#D19A66]/5 rounded-sm flex flex-col gap-1.5 text-left transition-all">
                      <span className="text-[10px] text-[#D19A66] font-bold uppercase tracking-wider flex items-center gap-1">
                        <span>⚠</span> SAFE RANGE ACTIVE
                      </span>
                      <span className="text-[7.5px] text-gray-400 font-mono leading-relaxed">
                        Capped at {HEAVY_THRESHOLDS[seedMethod].threshold} starting paths to prevent browser timeouts and freezing.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setHeavyPrompt({
                            method: seedMethod,
                            requestedCount: pointsCount,
                            threshold: HEAVY_THRESHOLDS[seedMethod].threshold,
                            warningText: HEAVY_THRESHOLDS[seedMethod].warningText,
                            onConfirm: () => {
                              setUnlockedHeavyMethods(prev => ({ ...prev, [seedMethod]: true }));
                              setHeavyPrompt(null);
                            },
                            onCancel: () => {
                              setHeavyPrompt(null);
                            }
                          });
                        }}
                        className="mt-1 self-start font-mono text-[7.5px] font-bold text-black bg-[#D19A66] hover:bg-[#E5AA75] border border-[#D19A66] px-2 py-0.5 rounded-sm uppercase tracking-wider transition-all cursor-pointer active:scale-95 text-center"
                      >
                        Unlock Full Range (up to {SEED_METHOD_MAX_VALUES[seedMethod] || 1000})
                      </button>
                    </div>
                  )}
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span>Target Magnitude</span>
                    <span className={`transition-colors duration-300 ${maxStartValue > 1e12 ? 'text-[#E06C75]' : maxStartValue > 1e6 ? 'text-[#D19A66]' : 'text-[#61AFEF]'}`}>
                      {maxStartValue >= 1e9 ? (maxStartValue / 1e9).toFixed(1) + 'B' : maxStartValue >= 1e6 ? (maxStartValue / 1e6).toFixed(1) + 'M' : maxStartValue.toLocaleString()}
                    </span>
                  </div>
                  <input 
                    type="range" 
                    min="1000" max="100000000000" step="1000000"
                    value={maxStartValue}
                    onChange={(e) => setMaxStartValue(parseInt(e.target.value))}
                    className="w-full h-1 bg-[#1A1A1E] rounded-full appearance-none outline-none accent-current"
                    style={{ color: maxStartValue > 1e9 ? '#E06C75' : maxStartValue > 1e6 ? '#D19A66' : '#61AFEF' }}
                  />
                  <div className="flex justify-between mt-1">
                    <span className="text-[10px] text-gray-600 uppercase">32-Bit</span>
                    <span className={`text-[10px] uppercase tracking-tighter ${maxStartValue > Number.MAX_SAFE_INTEGER ? 'text-amber-500' : 'text-gray-600'}`}>
                      {maxStartValue > Number.MAX_SAFE_INTEGER ? '✧ Sub-Atomic Detail' : ''}
                    </span>
                    <span className="text-[10px] text-gray-600 uppercase">64+ Bit</span>
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] text-gray-600 uppercase">Number Selector</span>
                   <select 
                    value={seedMethod}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v !== 'oeis') { setOeisKey(''); }
                      setSeedMethod(v as any);
                    }}
                    className="bg-[#1A1A1E] border border-[#2A2A2E] px-2 py-1.5 text-[10px] text-white outline-none focus:border-[#61AFEF] appearance-none"
                  >
                    {seedMethod === 'oeis' && (
                      <option value="oeis">OEIS Formula: {oeisKey}{OEIS_LIBRARY[oeisKey] ? ` — ${OEIS_LIBRARY[oeisKey].name}` : ''}</option>
                    )}
                    {SEED_METHOD_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                  <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed italic border-l border-[#2A2A2E] pl-2 py-0.5">
                    {seedMethod === 'oeis'
                      ? `OEIS ${oeisKey}${OEIS_LIBRARY[oeisKey] ? ` — ${OEIS_LIBRARY[oeisKey].name}` : ''}, generated from its formula. [Up to ${OEIS_GEN_MAX[oeisKey] || 1200} paths]`
                      : SEED_METHOD_DESCRIPTIONS[seedMethod as keyof typeof SEED_METHOD_DESCRIPTIONS]}
                  </p>
                </div>
                <div className="flex flex-col gap-1 relative">
                  <span className="text-[11px] text-gray-600 uppercase">OEIS Lookup</span>
                  <input
                    value={oeisQuery}
                    onChange={(e) => {
                      const v = e.target.value;
                      setOeisQuery(v); setOeisOpen(true); setOeisHighlight(0); setOeisCommittedLabel('');
                      const digits = v.replace(/[^0-9]/g, '');
                      if (digits.length === 6) {
                        const key = 'A' + digits;
                        if (OEIS_LIBRARY[key]) loadOeisKey(key);
                      }
                    }}
                    onMouseDown={() => {
                      // Clicking a box that still shows a committed selection clears it
                      // for a fresh search (focus won't re-fire if already focused).
                      if (oeisQuery && oeisQuery === oeisCommittedLabel) {
                        setOeisQuery(''); setOeisCommittedLabel(''); setOeisHighlight(0); setOeisOpen(false);
                      }
                    }}
                    onFocus={() => {
                      if (oeisQuery && oeisQuery === oeisCommittedLabel) {
                        setOeisQuery(''); setOeisCommittedLabel(''); setOeisHighlight(0); setOeisOpen(false);
                      }
                    }}
                    onBlur={() => setTimeout(() => setOeisOpen(false), 150)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown') { e.preventDefault(); setOeisOpen(true); setOeisHighlight(h => Math.min(h + 1, oeisMatches.length - 1)); }
                      else if (e.key === 'ArrowUp') { e.preventDefault(); setOeisHighlight(h => Math.max(h - 1, 0)); }
                      else if (e.key === 'Enter') { e.preventDefault(); const m = oeisMatches[oeisHighlight]; if (m) loadOeisKey(m.key); }
                      else if (e.key === 'Escape') { setOeisOpen(false); }
                    }}
                    placeholder="Search id or name, e.g. A000045 or Fibonacci"
                    className="bg-[#1A1A1E] border border-[#2A2A2E] px-2 py-1.5 text-[10px] text-[#61AFEF] outline-none focus:border-[#61AFEF] font-mono"
                  />
                  {oeisOpen && oeisMatches.length > 0 && (
                    <div className="absolute top-full left-0 right-0 z-20 mt-1 max-h-48 overflow-y-auto bg-[#1A1A1E] border border-[#2A2A2E] shadow-lg">
                      {oeisMatches.map((m, i) => (
                        <button
                          key={m.key}
                          type="button"
                          onMouseDown={(e) => { e.preventDefault(); loadOeisKey(m.key); }}
                          onMouseEnter={() => setOeisHighlight(i)}
                          className={`w-full text-left px-2 py-1.5 flex flex-col gap-0.5 cursor-pointer ${i === oeisHighlight ? 'bg-[#2A2A2E]' : ''} hover:bg-[#2A2A2E]`}
                        >
                          <span className="text-[10px] font-mono flex items-center gap-1.5">
                            <span className="text-[#61AFEF]">{m.key}</span>
                            {OEIS_GENERATORS[m.key] ? (
                              <span className="text-[8px] uppercase tracking-wide text-[#98C379] border border-[#98C379]/40 px-1 rounded-sm">formula</span>
                            ) : (
                              <span className="text-[8px] uppercase tracking-wide text-gray-500 border border-gray-600/40 px-1 rounded-sm">fixed</span>
                            )}
                          </span>
                          <span className="text-[10px] text-gray-400 truncate">{m.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {oeisLoadedKey && OEIS_LIBRARY[oeisLoadedKey] && (
                    <a
                      href={`https://oeis.org/${oeisLoadedKey}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-[#61AFEF] hover:text-[#98C379] transition-colors"
                    >
                      View {oeisLoadedKey} on OEIS.org
                      <ExternalLink size={10} />
                    </a>
                  )}
                  {oeisLoadedKey && OEIS_LIBRARY[oeisLoadedKey] && !OEIS_GENERATORS[oeisLoadedKey] && (
                    <span className="text-[10px] text-gray-600 italic">
                      No closed-form generator for this sequence — it loads {OEIS_LIBRARY[oeisLoadedKey].terms.length} bundled terms, so the path count is fixed.
                    </span>
                  )}
                </div>
                {seedMethod === 'manual' && (
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] text-gray-600 uppercase">Input Seed(s)</span>
                    <textarea
                      value={manualSeeds}
                      onChange={(e) => setManualSeeds(e.target.value)}
                      placeholder="e.g. 27, 871, 6171"
                      className="bg-[#1A1A1E] border border-[#2A2A2E] px-2 py-1.5 text-[10px] text-[#61AFEF] outline-none focus:border-[#61AFEF] min-h-[60px] resize-none font-mono"
                    />
                    <span className="text-[10px] text-gray-700 italic">Separate multiple values with commas or spaces.</span>
                  </div>
                )}
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between mb-4">
                <label className="text-[10px] text-gray-500 uppercase tracking-widest">Branch Geometry</label>
                <HelpCircle 
                  className={`w-3 h-3 cursor-help transition-colors ${activeTooltip?.text.includes("bend") ? 'text-[#61AFEF]' : 'text-gray-600 hover:text-[#61AFEF]'}`}
                  onClick={(e) => toggleTooltip(e, "Determines the 'bend' of the lines. Rotate even and odd steps to discover tree, coral, or spiral structures.")}
                />
              </div>
              
              <div className="flex justify-around mb-4 bg-[#050505] py-4 border border-[#2A2A2E] rounded">
                <AngleIndicator angle={evenAngle} label="Even" />
                <AngleIndicator angle={oddAngle} label="Odd" />
              </div>

              <div className="space-y-4 mb-4">
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-gray-500 uppercase text-[11px]">Even θ</span>
                    <span className="text-[#61AFEF]">{evenAngle.toFixed(2)}°</span>
                  </div>
                  <input 
                    type="range" 
                    min="-200" max="200" step="0.05"
                    value={evenAngle}
                    onChange={(e) => setEvenAngle(parseFloat(e.target.value))}
                    className="w-full accent-[#61AFEF] h-1 bg-[#1A1A1E]" 
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-gray-500 uppercase text-[11px]">Odd θ</span>
                    <span className="text-[#61AFEF]">{oddAngle.toFixed(2)}°</span>
                  </div>
                  <input 
                    type="range" 
                    min="-200" max="200" step="0.05"
                    value={oddAngle}
                    onChange={(e) => setOddAngle(parseFloat(e.target.value))}
                    className="w-full accent-[#61AFEF] h-1 bg-[#1A1A1E]" 
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1 mb-4">
                <span className="text-[11px] text-gray-600 uppercase">Geometry Presets</span>
                <select 
                  value={ANGLE_PRESETS.find(p => p.even === evenAngle && p.odd === oddAngle)?.name || 'custom'}
                  onChange={(e) => {
                    const preset = ANGLE_PRESETS.find(p => p.name === e.target.value);
                    if (preset) {
                      setEvenAngle(preset.even);
                      setOddAngle(preset.odd);
                    }
                  }}
                  className="bg-[#1A1A1E] border border-[#2A2A2E] px-2 py-1.5 text-[10px] text-white outline-none focus:border-[#61AFEF] appearance-none"
                >
                  {ANGLE_PRESETS.map(p => (
                    <option key={p.name} value={p.name}>{p.name}</option>
                  ))}
                  <option value="custom" disabled={!!ANGLE_PRESETS.find(p => p.even === evenAngle && p.odd === oddAngle)}>Custom Configuration</option>
                </select>
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between mb-2">
                <label className="text-[10px] text-gray-500 uppercase tracking-widest">Color Engine</label>
                <HelpCircle 
                  className={`w-3 h-3 cursor-help transition-colors ${activeTooltip?.text.includes("Map path") ? 'text-[#61AFEF]' : 'text-gray-600 hover:text-[#61AFEF]'}`}
                  onClick={(e) => toggleTooltip(e, "Map path metadata like 'traffic flow' or 'bit parity' to the visualization palette.")}
                />
              </div>
              <div className="space-y-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] text-gray-600 uppercase">Method</span>
                  <select 
                    value={colorMethod}
                    onChange={(e) => setColorMethod(e.target.value as any)}
                    className="bg-[#1A1A1E] border border-[#2A2A2E] px-2 py-1.5 text-[10px] text-white outline-none focus:border-[#61AFEF] appearance-none"
                  >
                    <option value="value">Node Value (Hash)</option>
                    <option value="frequency">Traffic Density</option>
                    <option value="parity">Modular Parity</option>
                    <option value="depth">Iteration Depth</option>
                    <option value="magnitude">Log Magnitude</option>
                    <option value="direction">Compass Heading (θ)</option>
                    <option value="rotation">Winding Number (Σθ)</option>
                    <option value="stability">Curve Stability</option>
                    <option value="pattern">Sequence Pattern</option>
                    <option value="pattern_flow">Pattern Flow (Hybrid)</option>
                  </select>
                  <p className="text-[11px] text-gray-500 italic mt-0.5 opacity-60">
                    {COLOR_METHOD_DESCRIPTIONS[colorMethod as keyof typeof COLOR_METHOD_DESCRIPTIONS]}
                  </p>
                </div>
                <div className="flex flex-col gap-1 relative">
                  <span className="text-[11px] text-gray-600 uppercase">Palette</span>
                  <div 
                    onClick={() => {
                      setIsPaletteSelectorOpen(!isPaletteSelectorOpen);
                      setIsBgSelectorOpen(false);
                    }}
                    className="bg-[#1A1A1E] border border-[#2A2A2E] px-2 py-1.5 text-[10px] text-white flex items-center justify-between cursor-pointer hover:border-[#61AFEF] transition-colors"
                  >
                    <div className="flex items-center gap-2 overflow-hidden">
                      <div className="flex shrink-0">
                        {SCHEMAS[colorSchema].dark.slice(0, 3).map((c, i) => (
                          <div key={i} className="w-2 h-2" style={{ backgroundColor: c }} />
                        ))}
                      </div>
                      <span className="truncate">{colorSchema.split('-').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' ')}</span>
                    </div>
                    <svg className={`w-2 h-2 shrink-0 transition-transform ${isPaletteSelectorOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M19 9l-7 7-7-7"></path></svg>
                  </div>

                  <AnimatePresence>
                    {isPaletteSelectorOpen && (
                      <motion.div 
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 5, scale: 0.95 }}
                        className="absolute bottom-full left-0 w-full mb-1 bg-[#1A1A1E] border border-[#2A2A2E] shadow-2xl z-[60] max-h-48 overflow-y-auto custom-scrollbar"
                      >
                        {(Object.keys(SCHEMAS) as Array<keyof typeof SCHEMAS>).map((key) => (
                          <div
                            key={key}
                            onClick={() => {
                              setColorSchema(key);
                              setIsPaletteSelectorOpen(false);
                            }}
                            className="flex items-center gap-2 px-2 py-1.5 hover:bg-[#2A2A2E] cursor-pointer text-[10px] text-gray-300 hover:text-white transition-all"
                          >
                            <div className="flex shrink-0 border border-black/50">
                              {(brightness(bgColor) > 128 ? SCHEMAS[key].light : SCHEMAS[key].dark).map((c, i) => (
                                <div key={i} className="w-1.5 h-3" style={{ backgroundColor: c }} />
                              ))}
                            </div>
                            <span>{key.split('-').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' ')}</span>
                            {colorSchema === key && <div className="ml-auto w-1 h-1 rounded-full bg-[#61AFEF]" />}
                          </div>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                <div className="flex flex-col gap-2 pt-2 bg-black/10 rounded border border-white/5 p-2">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] text-gray-500 font-bold uppercase">Rendering Tweaks</span>
                    <HelpCircle 
                      className={`w-3 h-3 cursor-help transition-colors ${activeTooltip?.text.includes("normalization") ? 'text-[#61AFEF]' : 'text-gray-600 hover:text-[#61AFEF]'}`}
                      onClick={(e) => toggleTooltip(e, "Fine-tune how data ranges are mapped to visual properties like color and width normalization.")}
                    />
                  </div>
                  
                  <label className="flex items-center gap-2 cursor-pointer group">
                    <input 
                      type="checkbox" 
                      className="w-3 h-3 accent-indigo-500"
                      checked={stretchColors}
                      onChange={(e) => setStretchColors(e.target.checked)}
                    />
                    <div className="flex flex-col">
                      <span className="text-[11px] text-gray-300 group-hover:text-white transition-colors leading-tight">Stretch Colors</span>
                      <span className="text-[11px] text-gray-500 italic leading-none">Maximize palette usage</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer group">
                    <input 
                      type="checkbox" 
                      className="w-3 h-3 accent-indigo-500"
                      checked={whiteBalancing}
                      onChange={(e) => setWhiteBalancing(e.target.checked)}
                    />
                    <div className="flex flex-col">
                      <span className="text-[11px] text-gray-300 group-hover:text-white transition-colors leading-tight">White Balancing</span>
                      <span className="text-[11px] text-gray-500 italic leading-none">Auto contrast adjustment</span>
                    </div>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer group">
                    <input 
                      type="checkbox" 
                      className="w-3 h-3 accent-indigo-500"
                      checked={stretchWidth}
                      onChange={(e) => setStretchWidth(e.target.checked)}
                    />
                    <div className="flex flex-col">
                      <span className="text-[11px] text-gray-300 group-hover:text-white transition-colors leading-tight">Stretch Width</span>
                      <span className="text-[11px] text-gray-500 italic leading-none">Normalize thickness range</span>
                    </div>
                  </label>
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-gray-600 uppercase">Line Weight</span>
                    <HelpCircle 
                      className={`w-3 h-3 cursor-help transition-colors ${activeTooltip?.text.includes("thickness") ? 'text-[#61AFEF]' : 'text-gray-600 hover:text-[#61AFEF]'}`}
                      onClick={(e) => toggleTooltip(e, "Determine how branch thickness is calculated—based on traffic flow, depth, or magnitude.")}
                    />
                  </div>
                  <select 
                    value={lineWidthMethod}
                    onChange={(e) => setLineWidthMethod(e.target.value as any)}
                    className="bg-[#1A1A1E] border border-[#2A2A2E] px-2 py-1.5 text-[10px] text-white outline-none focus:border-[#61AFEF] appearance-none"
                  >
                    <option value="constant">Uniform Weight</option>
                    <option value="frequency">Traffic Flow (Normal)</option>
                    <option value="depth">Attenuated Depth</option>
                    <option value="magnitude">Logarithmic Scale</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1 mb-2">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-gray-500 uppercase text-[11px]">Thickness</span>
                    <span className="text-[#61AFEF]">{lineWidthScale.toFixed(2)}x</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.1" max="5" step="0.05"
                    value={lineWidthScale}
                    onChange={(e) => setLineWidthScale(parseFloat(e.target.value))}
                    className="w-full accent-[#61AFEF] h-1 bg-[#1A1A1E] rounded-full appearance-none outline-none" 
                  />
                </div>
                <div className="flex flex-col gap-1 mb-2">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-gray-500 uppercase text-[11px]">Exponent (Bias)</span>
                    <span className="text-[#61AFEF]">{lineWidthExponent.toFixed(2)}</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.05" max="3" step="0.05"
                    value={lineWidthExponent}
                    onChange={(e) => setLineWidthExponent(parseFloat(e.target.value))}
                    className="w-full accent-[#61AFEF] h-1 bg-[#1A1A1E] rounded-full appearance-none outline-none" 
                  />
                  <div className="flex justify-between mt-1 px-1">
                    <span className="text-[7px] text-gray-600 uppercase">Aggressive</span>
                    <span className="text-[7px] text-gray-600 uppercase">Subtle</span>
                    <span className="text-[7px] text-gray-600 uppercase">Linear+</span>
                  </div>
                </div>
                <div className="flex flex-col gap-1 mb-2">
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-gray-500 uppercase text-[11px]">Opacity</span>
                    <span className="text-[#61AFEF]">{Math.round(lineOpacity * 100)}%</span>
                  </div>
                  <input 
                    type="range" 
                    min="0.05" max="1" step="0.01"
                    value={lineOpacity}
                    onChange={(e) => setLineOpacity(parseFloat(e.target.value))}
                    className="w-full accent-[#61AFEF] h-1 bg-[#1A1A1E] rounded-full appearance-none outline-none" 
                  />
                </div>
                <div className="flex flex-col gap-1 relative">
                  <span className="text-[11px] text-gray-600 uppercase">Background</span>
                  <div 
                    onClick={() => {
                      setIsBgSelectorOpen(!isBgSelectorOpen);
                      setIsPaletteSelectorOpen(false);
                    }}
                    className="bg-[#1A1A1E] border border-[#2A2A2E] px-2 py-1.5 text-[10px] text-white flex items-center justify-between cursor-pointer hover:border-[#61AFEF] transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 border border-gray-600 rounded-sm shadow-inner" style={{ backgroundColor: bgColor }} />
                      <span>{BG_OPTIONS.find(o => o.value === bgColor)?.name || 'Custom'}</span>
                    </div>
                    <svg className={`w-2 h-2 transition-transform ${isBgSelectorOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M19 9l-7 7-7-7"></path></svg>
                  </div>
                  
                  <AnimatePresence>
                    {isBgSelectorOpen && (
                      <motion.div 
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 5, scale: 0.95 }}
                        className="absolute bottom-full left-0 w-full mb-1 bg-[#1A1A1E] border border-[#2A2A2E] shadow-2xl z-[60] max-h-48 overflow-y-auto custom-scrollbar"
                      >
                        {BG_OPTIONS.map((opt) => (
                          <div
                            key={opt.value}
                            onClick={() => {
                              setBgColor(opt.value);
                              setIsBgSelectorOpen(false);
                            }}
                            className="flex items-center gap-2 px-2 py-1.5 hover:bg-[#2A2A2E] cursor-pointer text-[10px] text-gray-300 hover:text-white transition-all"
                          >
                            <div className="w-3 h-3 border border-gray-600 rounded-sm shadow-inner shrink-0" style={{ backgroundColor: opt.value }} />
                            <span>{opt.name}</span>
                            {bgColor === opt.value && <div className="ml-auto w-1 h-1 rounded-full bg-[#61AFEF]" />}
                          </div>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {(isBgSelectorOpen || isPaletteSelectorOpen || isExportMenuOpen || isPresetsMenuOpen) && <div className="fixed inset-0 z-[45] cursor-default" onClick={() => { setIsBgSelectorOpen(false); setIsPaletteSelectorOpen(false); setIsExportMenuOpen(false); setIsPresetsMenuOpen(false); }} />}
                </div>
              </div>
            </section>

            <section>
              <label className="text-[10px] text-gray-500 uppercase mb-2 block tracking-widest">Engine Stats</label>
              <div className="bg-[#050505] p-3 border border-[#2A2A2E] rounded flex flex-col gap-2">
                <div className="flex justify-between text-[10px]">
                  <span className="text-gray-500">Compute Time</span>
                  <span className="text-[#D19A66]">{stats.computeTime}</span>
                </div>
                <div className="flex justify-between text-[10px]">
                  <span className="text-gray-500">Total Nodes</span>
                  <span className="text-[#D19A66]">{stats.nodes.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-[10px]">
                  <span className="text-gray-500">Total Edges</span>
                  <span className="text-[#D19A66]">{stats.edges.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-[10px]">
                  <span className="text-gray-500">Memory Usage</span>
                  <span className="text-[#D19A66]">{stats.memory}</span>
                </div>
                <div className="flex justify-between text-[10px]">
                  <span className="text-gray-500">Compute Core</span>
                  <span className="text-[#D19A66] tracking-tighter">WebWorker SIMD</span>
                </div>
              </div>
            </section>

            <section>
              <label className="text-[10px] text-gray-500 uppercase mb-2 block tracking-widest">Sequence Cache</label>
              <div className="bg-[#050505] p-3 border border-[#2A2A2E] rounded flex flex-col gap-2">
                <div className="flex justify-between text-[10px]">
                  <span className="text-gray-500">Cached Views</span>
                  <span className="text-[#61AFEF] font-mono">{cacheStats.count} / 15</span>
                </div>
                <div className="flex justify-between text-[10px]">
                  <span className="text-gray-500">Cache Size</span>
                  <span className="text-[#61AFEF] font-mono">{cacheStats.sizeMB.toFixed(3)} MB</span>
                </div>
                {cacheStats.count > 0 ? (
                  <button
                    onClick={() => collatzCache.clear()}
                    className="mt-1 bg-[#1A1A1E] hover:bg-[#E06C75]/20 hover:text-[#E06C75] border border-[#2A2A2E] hover:border-[#E06C75]/30 text-gray-400 font-bold py-1.5 px-2 text-[10px] tracking-wider uppercase transition-all rounded-sm flex items-center justify-center gap-1.5 active:scale-[0.98] cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" /> Clear Cache
                  </button>
                ) : (
                  <div className="text-[10px] text-gray-600 text-center uppercase tracking-widest py-1 font-bold select-none italic">
                    Cache is Empty
                  </div>
                )}
              </div>
            </section>
          </div>

          <div className="mt-auto p-4 border-t border-[#2A2A2E] bg-[#050505]">
            <button 
              onClick={handleRefresh}
              className="w-full bg-[#98C379] hover:bg-[#A9D18E] text-black font-bold py-3 text-xs tracking-widest flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
            >
              <Zap className="w-4 h-4 fill-black" />
              GENERATE GRAPH
            </button>
          </div>
        </aside>

        {/* Sidebar resize handle */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize control panel"
          onPointerDown={startSidebarResize}
          onDoubleClick={resetSidebarWidth}
          title="Drag to resize · double-click to reset"
          className={`relative w-1 shrink-0 cursor-col-resize group ${isResizingSidebar ? 'bg-[#61AFEF]' : 'bg-[#2A2A2E] hover:bg-[#61AFEF]'} transition-colors`}
        >
          <div className="absolute inset-y-0 -left-1 -right-1" />
        </div>

        {/* Main Viewport */}
        <div className="flex-1 relative bg-[#050505] overflow-hidden">
          <CollatzGraph 
            key={key}
            pointsCount={debouncedPointsCount}
            maxStartValue={debouncedMaxStartValue}
            evenAngle={debouncedEvenAngle}
            oddAngle={debouncedOddAngle}
            colorMethod={colorMethod}
            colorSchema={colorSchema}
            seedMethod={seedMethod}
            manualSeeds={manualSeeds}
            oeisKey={oeisKey}
            lineWidthMethod={lineWidthMethod}
            lineWidthScale={lineWidthScale}
            lineWidthExponent={debouncedLineWidthExponent}
            lineOpacity={lineOpacity}
            stretchColors={stretchColors}
            stretchWidth={stretchWidth}
            whiteBalancing={whiteBalancing}
            bgColor={bgColor}
            onStatsUpdate={setStats}
          />
        </div>


      </main>
    </div>
  );
}

