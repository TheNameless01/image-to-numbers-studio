import { analyzeBrightness } from './BrightnessAnalyzer';
import { detectEdges } from './EdgeDetector';
import { analyzeTexture } from './TextureAnalyzer';
import { estimateDepth } from './DepthEstimator';
import { renderTransformedCanvas } from './ImageLoader';
import type {
  AnalysisPreviews,
  ImageAnalysisData,
  ImageTransform,
} from '../types/image';
import type { WorkerAnalyzeResponse } from '../workers/ImageProcessingWorker';

export class ImageAnalyzer {
  private worker: Worker | null = null;
  private reqId = 0;

  private ensureWorker(): Worker | null {
    if (typeof Worker === 'undefined') return null;
    if (!this.worker) {
      try {
        this.worker = new Worker(
          new URL('../workers/ImageProcessingWorker.ts', import.meta.url),
          { type: 'module' }
        );
      } catch {
        this.worker = null;
      }
    }
    return this.worker;
  }

  public async analyze(
    dataUrl: string,
    transform: ImageTransform
  ): Promise<{ analysis: ImageAnalysisData; previews: AnalysisPreviews }> {
    const canvas = await renderTransformedCanvas(dataUrl, transform);
    const width = canvas.width;
    const height = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('2D context unavailable');

    const imgData = ctx.getImageData(0, 0, width, height);
    const originalPreview = canvas.toDataURL('image/jpeg', 0.88);

    const analysis = await this.computeMaps(imgData.data, width, height);
    const previews = this.buildPreviews(originalPreview, analysis);

    return { analysis, previews };
  }

  private async computeMaps(
    rgba: Uint8ClampedArray,
    width: number,
    height: number
  ): Promise<ImageAnalysisData> {
    const worker = this.ensureWorker();
    if (worker) {
      try {
        const result = await new Promise<WorkerAnalyzeResponse>((resolve, reject) => {
          const id = ++this.reqId;
          const copy = rgba.slice().buffer;
          const timer = window.setTimeout(() => {
            cleanup();
            reject(new Error('Worker timeout'));
          }, 5000);

          const onMessage = (e: MessageEvent<WorkerAnalyzeResponse>) => {
            if (e.data && e.data.id === id) {
              cleanup();
              resolve(e.data);
            }
          };
          const onError = () => {
            cleanup();
            reject(new Error('Worker error'));
          };
          const cleanup = () => {
            window.clearTimeout(timer);
            worker.removeEventListener('message', onMessage);
            worker.removeEventListener('error', onError);
          };

          worker.addEventListener('message', onMessage);
          worker.addEventListener('error', onError);
          worker.postMessage({ id, width, height, buffer: copy }, [copy]);
        });

        return {
          width,
          height,
          aspectRatio: width / Math.max(1, height),
          luminance: new Float32Array(result.luminance),
          contrast: new Float32Array(result.contrast),
          edges: new Float32Array(result.edges),
          edgeAngle: new Float32Array(result.edgeAngle),
          texture: new Float32Array(result.texture),
          depth: new Float32Array(result.depth),
          meanLuminance: result.meanLuminance,
          edgeDensity: result.edgeDensity,
          detailScore: result.detailScore,
        };
      } catch {
        // Graceful fallback to synchronous analysis if worker fails
      }
    }

    const bright = analyzeBrightness(rgba, width, height);
    const edge = detectEdges(bright.luminance, width, height);
    const tex = analyzeTexture(bright.luminance, width, height);
    const depth = estimateDepth(bright.luminance, edge.edges, width, height);

    return {
      width,
      height,
      aspectRatio: width / Math.max(1, height),
      luminance: bright.luminance,
      contrast: bright.contrast,
      edges: edge.edges,
      edgeAngle: edge.edgeAngle,
      texture: tex.texture,
      depth,
      meanLuminance: bright.meanLuminance,
      edgeDensity: edge.edgeDensity,
      detailScore: tex.detailScore,
    };
  }

  private renderGrayMap(
    data: Float32Array,
    width: number,
    height: number,
    gamma = 1,
    quantizeSteps = 0
  ): string {
    const scale = Math.min(1, 280 / Math.max(width, height));
    const pw = Math.max(32, Math.round(width * scale));
    const ph = Math.max(32, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = pw;
    canvas.height = ph;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const out = ctx.createImageData(pw, ph);
    const pixels = out.data;

    for (let y = 0; y < ph; y++) {
      const sy = Math.min(height - 1, Math.floor((y / ph) * height));
      for (let x = 0; x < pw; x++) {
        const sx = Math.min(width - 1, Math.floor((x / pw) * width));
        let v = Math.max(0, Math.min(1, data[sy * width + sx]));
        if (gamma !== 1) v = Math.pow(v, gamma);
        if (quantizeSteps > 1) {
          v = Math.round(v * (quantizeSteps - 1)) / (quantizeSteps - 1);
        }
        const byte = Math.round(v * 255);
        const p = (y * pw + x) * 4;
        pixels[p] = byte;
        pixels[p + 1] = byte;
        pixels[p + 2] = byte;
        pixels[p + 3] = 255;
      }
    }

    ctx.putImageData(out, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.84);
  }

  private buildPreviews(original: string, analysis: ImageAnalysisData): AnalysisPreviews {
    return {
      original,
      grayscale: this.renderGrayMap(analysis.luminance, analysis.width, analysis.height),
      brightness: this.renderGrayMap(analysis.luminance, analysis.width, analysis.height, 0.9, 6),
      edges: this.renderGrayMap(analysis.edges, analysis.width, analysis.height, 0.72),
      texture: this.renderGrayMap(analysis.texture, analysis.width, analysis.height, 0.85),
      depth: this.renderGrayMap(analysis.depth, analysis.width, analysis.height, 0.95),
    };
  }

  public dispose(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}
