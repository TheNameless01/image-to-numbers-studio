<div align="center">

# Numerical Art Studio

**Interactive 3D numerical image reconstruction and fluid generative sculpture studio.**

Transform any photograph into a recognizable, manipulable 3D artwork composed entirely of readable digits (`0–9`) rendered in a single GPU-instanced WebGL draw call with custom GLSL shaders and real-time fluid wakes.

![React](https://img.shields.io/badge/React-19-111113?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7-111113?style=flat-square&logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.188-111113?style=flat-square&logo=threedotjs&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-111113?style=flat-square&logo=vite&logoColor=white)
![WebGL](https://img.shields.io/badge/WebGL-Custom_GLSL-111113?style=flat-square)
![Local Only](https://img.shields.io/badge/Processing-100%25_Local-111113?style=flat-square)

<br />

<img src="./docs/screenshots/hero-relief.png" alt="Numerical Art Studio — Classical Bust rendered in Numerical Relief mode" width="100%" />

</div>

---

## Overview

**Numerical Art Studio** is a client-side creative-coding and graphics application built with **React**, **Three.js**, **WebGL**, and custom **GLSL shaders**. Rather than producing a uniform ASCII grid or calling an external image API, it runs a local multi-stage image analysis pipeline inside a Web Worker, measures the real pixel ink weight of each numeral (`0–9`), and reconstructs the subject as an interactive 3D relief or multi-layer volumetric sculpture.

All image analysis, geometry reconstruction, fluid physics, project storage, and high-resolution export happen **100% locally in the browser**.

---

## Gallery

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/sculpture-3d.png" alt="Volumetric Numerical Sculpture mode in 3/4 view" />
      <br />
      <sub><strong>Numerical Sculpture (3/4 View)</strong> — Multi-layer depth strata with procedural rear shell completion and 3-point lighting controls.</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/gallery-light.png" alt="White / Black gallery light monochrome theme" />
      <br />
      <sub><strong>Gallery Light Theme</strong> — Inverted White / Black ink mapping tuned for archival monochrome print contrast.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/profile-relief.png" alt="Profile Study in Numerical Relief with Fluid Field panel" />
      <br />
      <sub><strong>Profile Study + Fluid Field</strong> — Adaptive density and edge-biased contours paired with velocity-coupled fluid wake controls.</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/spiral-atrium.png" alt="Spiral Atrium square study with Edge analysis preview" />
      <br />
      <sub><strong>Spiral Atrium + Edge Map</strong> — Square architectural study with live Sobel edge preview and aspect-preserving camera fit.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/fullscreen-sculpture.png" alt="Fullscreen viewport inspecting Profile Study sculpture" />
      <br />
      <sub><strong>Fullscreen Inspection Mode</strong> — Distraction-free WebGL viewport with floating sculpt/camera controls.</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/diagnostics-mode.png" alt="Built-in Diagnostics mode with Box3 outline and source comparison" />
      <br />
      <sub><strong>Built-in Diagnostics Mode</strong> — Live GPU draw telemetry, <code>Box3</code> boundary outline, Y-distribution bins, and side-by-side source reference.</sub>
    </td>
  </tr>
</table>

---

## Key Features

### Image Analysis Pipeline (Web Worker)
- Accepts **PNG, JPG, JPEG, and WEBP** uploads via drag-and-drop or file picker, plus three bundled sample studies (*Classical Bust*, *Profile Study*, *Spiral Atrium*).
- Built-in **Crop & Rotate** image preparation dialog with flip controls and reset.
- Offloads computation to `src/workers/ImageProcessingWorker.ts` (with automatic main-thread fallback) to generate **Rec.709 luminance**, **local contrast**, **Sobel edge magnitude & tangent angle**, **5×5 standard-deviation texture**, and **multi-cue artistic depth** maps.
- Preview any analysis map directly in the left panel (`Orig`, `Gray`, `Luma`, `Edge`, `Tex`, `Depth`).

### Adaptive Numerical Reconstruction
- Empirically measures the alpha ink coverage of digits `0–9` from a high-resolution `1280×128` monospaced **Glyph Atlas** (`src/engine/GlyphAtlas.ts`).
- Seven arrangement strategies:
  - **Adaptive (Importance)** — merges calm `2×2` regions into larger readable numerals while subdividing high-edge features into fine micro-digits.
  - **Regular Grid**
  - **Edge-Following Contours** (tangential alignment along Sobel angles)
  - **Texture-Sensitive**
  - **Variable Size**
  - **Variable Rotation Flow**
  - **Custom Digit Sequence** (e.g., `0123456789`, `314159`)
- Uniform budget distribution across the full image height ensures bright or dense photos never drop bottom rows.

### Dual 3D Reconstruction Modes
- **Numerical Relief** — Raises characters in Z along estimated depth, luminance, and edges with optional parabolic surface curvature.
- **Numerical Sculpture** — Emits the complete Layer 0 front contour shell first, then distributes internal volumetric strata and an optional procedural back shell evenly within the remaining quality budget (`eco`: 8.5k, `balanced`: 18.5k, `high`: 32k digits).

### Custom GLSL Shaders & Single-Draw-Call GPU Instancing
- Renders tens of thousands of razor-sharp numerals in a single `InstancedBufferGeometry` draw call (`src/engine/CharacterRenderer.ts`).
- Alpha-threshold sharpened fragment shader with 3-point monochrome lighting, rim highlight, depth attenuation, and selection bounding cues.
- Pre-allocated `36,000`-instance buffer capacity with dynamic `updateRange` uploads and safe `_maxInstanceCount` invalidation for Three.js `0.188+`.

### Real-Time Fluid Field Interaction
- Pointer wakes inject velocity-coupled impulses directly into the vertex shader (`MAX_IMPULSES = 20`) with smooth exponential falloff, curl/swirl turbulence, Z-ripples, and clamped maximum displacement to keep the original subject recognizable.
- Continuous coherent idle breathing wave plus controls for strength, radius, viscosity, turbulence, wave intensity, recovery speed, and playback speed.
- Fluid interaction stays active while orbiting the camera.

### Spatial Brush & Selection Tools
- Interactive viewport tools: **Orbit & Fluid**, **Select Digit**, **Region Select**, **Add Digits**, **Erase Digits**, **Density +/−**, **Raise/Lower Depth**, and **Scale +/−**.
- Full **Undo / Redo** history stack (`UndoManager`) and per-selection glyph patching/restoration.

### Camera, Viewport & Diagnostics
- Dual **Perspective / Orthographic** camera controller with exact 8-corner `Box3` frustum fitting and toolbar safe-margin compensation.
- Presets for **Front**, **3/4**, **Side**, **Top**, and **Rear**, plus **Fit Artwork**, **Reset Camera**, **Zoom In/Out**, **Fullscreen Viewport**, and **Diag** mode.
- Automatic camera framing on image load, mode switch, and viewport resize.
- Monochrome theme presets: **Black / White**, **White / Black**, and **Gray / Silver**, plus custom min/max digit tone sliders and brightness inversion.

### Local Persistence & Export
- Saves, duplicates, deletes, and reopens full studio projects locally via **IndexedDB** (`NumericalProject` schema).
- Exports:
  - **High-resolution PNG** rendered directly from WebGL (optional transparent background)
  - **Vector SVG** with transformed `<text>` glyphs
  - **Portable JSON project file** for backup or sharing

---

## Reconstruction Pipeline

```text
Source Photograph (PNG / JPG / WEBP)
        │
        ▼
ImageLoader & Crop/Rotate Transform
        │
        ▼
Web Worker Analysis
├── BrightnessAnalyzer   (Rec.709 luminance + 3×3 local contrast)
├── EdgeDetector         (Sobel magnitude + contour tangent angle)
├── TextureAnalyzer      (5×5 local standard deviation)
└── DepthEstimator       (Separable multi-scale blur + center dome bias)
        │
        ▼
ReconstructionEngine + Empirical GlyphAtlas Weights (0–9)
├── Arrangement Strategy (Adaptive / Edge / Texture / Flow / Custom)
├── Full-Height Uniform Budget Distribution
└── Mode Geometry
    ├── ReliefRenderer      (Z elevation + surface curvature)
    └── SculptureRenderer   (Complete front shell + internal/rear strata)
        │
        ▼
CharacterRenderer (Single InstancedBufferGeometry Draw Call)
├── character.vert.ts    (Fluid wakes, idle waves, 3-point lighting, depth fade)
└── character.frag.ts    (Crisp atlas alpha sharpening, monochrome grading)
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Space` | Play / Pause fluid animation |
| `F` | Fit complete artwork to viewport |
| `Shift + F` | Toggle fullscreen viewport |
| `R` | Reset camera to front view |
| `P` | Toggle Perspective / Orthographic camera |
| `+` / `-` | Zoom in / Zoom out |
| `H` | Toggle side panels |
| `Ctrl/Cmd + S` | Save project locally (IndexedDB) |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` | Redo |
| `Esc` | Close dialog, exit fullscreen, or return to Orbit tool |

---

## Project Structure

```text
├── docs/screenshots/              # Captured README screenshots
├── index.html
├── metadata.json
├── package.json
├── vite.config.ts
└── src/
    ├── App.tsx                    # Workspace shell, state & diagnostic overlay
    ├── main.tsx
    ├── index.css
    ├── assets/images/             # Bundled monochrome sample studies
    ├── components/
    │   ├── controls/StudioSlider.tsx
    │   ├── dialogs/StudioDialogs.tsx
    │   ├── layout/TopBar.tsx
    │   ├── layout/BottomBar.tsx
    │   ├── panels/LeftPanel.tsx
    │   ├── panels/RightPanel.tsx
    │   └── toolbar/ViewportToolbar.tsx
    ├── editor/
    │   ├── BrushEngine.ts         # Spatial brush tools (add/erase/density/depth/scale)
    │   ├── SelectionEngine.ts     # Single & region digit selection + patching
    │   └── UndoManager.ts         # Snapshot undo/redo stack
    ├── engine/
    │   ├── CameraController.ts    # Perspective/Ortho + exact Box3 frustum fitting
    │   ├── CharacterRenderer.ts   # GPU instancing & buffer management
    │   ├── GlyphAtlas.ts          # 0–9 atlas generator & ink-density measurement
    │   ├── LightingController.ts  # 3-point monochrome lighting uniforms
    │   ├── NumericalArtEngine.ts  # Three.js orchestrator, raycasting & diagnostics
    │   ├── ReconstructionEngine.ts# Adaptive placement & uniform budget sampling
    │   ├── ReliefRenderer.ts      # Relief heightfield + curvature mapping
    │   └── SculptureRenderer.ts   # Multi-layer volumetric sculpture builder
    ├── export/
    │   ├── PNGExporter.ts
    │   ├── SVGExporter.ts
    │   └── ProjectExporter.ts
    ├── image/
    │   ├── BrightnessAnalyzer.ts
    │   ├── DepthEstimator.ts
    │   ├── EdgeDetector.ts
    │   ├── ImageAnalyzer.ts
    │   ├── ImageLoader.ts
    │   └── TextureAnalyzer.ts
    ├── shaders/
    │   ├── character.vert.ts      # Custom GLSL fluid + lighting vertex shader
    │   └── character.frag.ts      # Custom GLSL crisp glyph fragment shader
    ├── simulation/
    │   └── FluidSimulation.ts     # Pointer wake impulse ring buffer & decay
    ├── storage/
    │   ├── IndexedDBStorage.ts
    │   ├── ProjectManager.ts
    │   └── ProjectSerializer.ts
    ├── types/
    │   ├── character.ts
    │   ├── image.ts
    │   ├── project.ts
    │   └── simulation.ts
    └── workers/
        └── ImageProcessingWorker.ts
```

---

## Getting Started

### Prerequisites
- **Node.js** 18+ (or Bun)
- A WebGL2-capable browser

### Local Development

```bash
# Install dependencies
npm install

# Start the development server (http://localhost:3000)
npm run dev
```

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts Vite dev server on port `3000` (`--host=0.0.0.0`) |
| `npm run build` | Builds the production bundle into `dist/` |
| `npm run preview` | Previews the production build locally |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Removes `dist/` and `server.js` |

---

## Privacy & Architecture Note

Numerical Art Studio performs **all image processing, reconstruction, rendering, storage, and export entirely on the client**. Uploaded photographs are never sent to external servers or paid AI APIs.

---

## Tech Stack

- **UI:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Graphics:** Three.js `0.188`, WebGL2, custom GLSL vertex/fragment shaders
- **Processing:** HTML5 Canvas 2D API, Web Workers, TypedArrays (`Float32Array`)
- **Persistence:** IndexedDB & `localStorage` preferences
- **Build Tooling:** Vite 8
