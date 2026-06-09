export interface CacheEntry {
  pathGroups: Record<string, string>;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  maxFrequency: number;
  seedsCount?: number;
  isHighPrecision?: boolean;
  stats: {
    computeTime: string;
    memory: string;
    nodes: number;
    edges: number;
  };
}

export interface ShapeCacheEntry {
  tree: any[];
  children: (number[] | undefined)[];
  childFreq: Float64Array;
  nodeValue: (number | bigint)[];
  maxFreq: number;
  seedsCount: number;
  wasBigIntUsed: boolean;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  maxDepth: number;
  minMag: number;
  maxMag: number;
  minRot: number;
  maxRot: number;
  maxStab: number;
  nodeCount: number;
  edgeCount: number;
}

class CollatzShapeCacheManager {
  private cache = new Map<string, ShapeCacheEntry>();

  public get(key: string): ShapeCacheEntry | undefined {
    return this.cache.get(key);
  }

  public set(key: string, value: ShapeCacheEntry): void {
    if (this.cache.size >= 10) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey !== undefined) this.cache.delete(firstKey);
    }
    this.cache.set(key, value);
  }

  public clear(): void {
    this.cache.clear();
  }
}

export const collatzShapeCache = new CollatzShapeCacheManager();

class CollatzCacheManager {
  private cache = new Map<string, CacheEntry>();
  private listeners = new Set<() => void>();

  public get(key: string): CacheEntry | undefined {
    return this.cache.get(key);
  }

  public set(key: string, value: CacheEntry): void {
    // Limit cache size to 15 entries to prevent excessive memory usage
    if (this.cache.size >= 15) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey !== undefined) this.cache.delete(firstKey);
    }
    this.cache.set(key, value);
    this.notify();
  }

  public clear(): void {
    this.cache.clear();
    this.notify();
  }

  public getStats() {
    const count = this.cache.size;
    let estimatedBytes = 0;
    
    this.cache.forEach((entry, key) => {
      estimatedBytes += key.length * 2;
      Object.entries(entry.pathGroups).forEach(([gKey, pathStr]) => {
        estimatedBytes += (gKey.length + pathStr.length) * 2;
      });
      // Add miscellaneous parameters overhead
      estimatedBytes += 1024;
    });

    const sizeMB = (estimatedBytes / (1024 * 1024)).toFixed(3);
    return {
      count,
      sizeMB: parseFloat(sizeMB)
    };
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach(l => l());
  }
}

export const collatzCache = new CollatzCacheManager();
