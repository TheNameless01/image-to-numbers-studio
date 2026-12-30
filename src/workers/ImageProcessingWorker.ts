import { analyzeBrightness } from '../image/BrightnessAnalyzer';
import { detectEdges } from '../image/EdgeDetector';
import { analyzeTexture } from '../image/TextureAnalyzer';
import { estimateDepth } from '../image/DepthEstimator';

export interface WorkerAnalyzeRequest {
  id: number;
  width: number;
  height: number;
  buffer: ArrayBuffer;
}

export interface WorkerAnalyzeResponse {
  id: number;
  width: number;
  height: number;
  luminance: ArrayBuffer;
  contrast: ArrayBuffer;
  edges: ArrayBuffer;
  edgeAngle: ArrayBuffer;
  texture: ArrayBuffer;
  depth: ArrayBuffer;
  meanLuminance: number;
  edgeDensity: number;
  detailScore: number;
}

self.onmessage = (event: MessageEvent<WorkerAnalyzeRequest>) => {
  const { id, width, height, buffer } = event.data;
  const rgba = new Uint8ClampedArray(buffer);

  const bright = analyzeBrightness(rgba, width, height);
  const edge = detectEdges(bright.luminance, width, height);
  const tex = analyzeTexture(bright.luminance, width, height);
  const depth = estimateDepth(bright.luminance, edge.edges, width, height);

  const response: WorkerAnalyzeResponse = {
    id,
    width,
    height,
    luminance: bright.luminance.buffer as ArrayBuffer,
    contrast: bright.contrast.buffer as ArrayBuffer,
    edges: edge.edges.buffer as ArrayBuffer,
    edgeAngle: edge.edgeAngle.buffer as ArrayBuffer,
    texture: tex.texture.buffer as ArrayBuffer,
    depth: depth.buffer as ArrayBuffer,
    meanLuminance: bright.meanLuminance,
    edgeDensity: edge.edgeDensity,
    detailScore: tex.detailScore,
  };

  (self as unknown as Worker).postMessage(response, [
    response.luminance,
    response.contrast,
    response.edges,
    response.edgeAngle,
    response.texture,
    response.depth,
  ]);
};
