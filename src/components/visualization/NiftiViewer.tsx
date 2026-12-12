import { Loader, Overlay, Skeleton, Text } from "@mantine/core";
import { MULTIPLANAR_TYPE, Niivue, NVImage, SHOW_RENDER } from "@niivue/niivue";
import { useEffect, useRef, useState } from "react";

import {
  useVisualizationStore,
  visualizationSettings,
  type ScanIdentity,
} from "../../stores/visualizationStore";
import { useProcessingStore } from "../../stores/processingStore";
import { useProjectStore } from "../../stores/projectStore";
import { captureProjectLease, isCurrentProjectLease } from "../../lib/projectLifecycle";
import { deltaCbfScale, millimeterImage } from "../../lib/visitPairDelta";

const getBackColor = (color: string): [number, number, number, number] => {
  if (color === "white") return [1, 1, 1, 1];
  if (color === "gray") return [0.15, 0.15, 0.15, 1];
  return [0, 0, 0, 1];
};

function configureViewerLayout(nv: Niivue, sliceType: string) {
  if (sliceType === "multiplanar") {
    nv.setSliceType(nv.sliceTypeMultiplanar);
    nv.setMultiplanarLayout(MULTIPLANAR_TYPE.GRID);
    nv.opts.multiplanarShowRender = SHOW_RENDER.ALWAYS;
  } else if (sliceType === "axial") nv.setSliceType(nv.sliceTypeAxial);
  else if (sliceType === "coronal") nv.setSliceType(nv.sliceTypeCoronal);
  else if (sliceType === "sagittal") nv.setSliceType(nv.sliceTypeSagittal);
  else if (sliceType === "render") nv.setSliceType(nv.sliceTypeRender);
}

function nearestVoxel(image: NVImage, world: number[]) {
  const { dimsRAS } = image;
  if (!dimsRAS || !world.every(Number.isFinite)) return null;
  const fractional = Array.from(image.mm2vox(world, true));
  if (fractional.some((v, i) => !Number.isFinite(v) || v < 0 || v >= dimsRAS[i + 1])) return null;
  const voxel = fractional.map(Math.round);
  return voxel.some((v, i) => v >= dimsRAS[i + 1]) ? null : voxel;
}

function formatCbf(value: number, world: ArrayLike<number>) {
  if (!Number.isFinite(value)) return "—";
  const coords = Array.from(world, (v) => v.toFixed(1)).join(", ");
  return `CBF ${Number(value.toFixed(2))} mL/100g/min | ${coords} mm`;
}

function prepareScalarDisplay(nv: Niivue, image: NVImage) {
  const raw = image.img;
  if (!(raw instanceof Float32Array || raw instanceof Float64Array) || raw.every(Number.isFinite))
    return;

  // NiiVue's histogram skips NaN but not infinities. Recalibrate only a broken window.
  const ensureWindow = () => {
    if (Number.isFinite(image.cal_min) && Number.isFinite(image.cal_max)) return;
    const stats: NVImage = Object.create(image);
    stats.img = raw.map((v) => (Number.isFinite(v) ? v : NaN));
    const [lo, hi, min, max] = stats.calMinMax();
    image.cal_min = image.robust_min = Number.isFinite(lo) ? lo : 0;
    image.cal_max = image.robust_max = Number.isFinite(hi) ? hi : 1;
    image.global_min = Number.isFinite(min) ? min : image.cal_min;
    image.global_max = Number.isFinite(max) ? max : image.cal_max;
  };
  ensureWindow();

  // NiiVue 0.69 samples the colormap at NaN. Supply RGBA only at texture upload;
  // the viewer, cache, readouts and paired subtraction all retain the scalar image.
  const texture: NVImage = Object.create(image);
  texture.hdr = Object.assign({}, image.hdr, { datatypeCode: 2304, numBitsPerVoxel: 32 });
  const pixels = new Uint32Array(raw.length);
  texture.img = new Uint8Array(pixels.buffer);
  const refresh = nv.refreshLayers.bind(nv);
  nv.refreshLayers = (volume, layer) => {
    if (volume !== image) return refresh(volume, layer);
    ensureWindow();
    const lut = new Uint32Array(nv.colormap(image.colormap, image.colormapInvert).buffer);
    const low = Math.min(image.cal_min!, image.cal_max!);
    const scale = 256 / Math.max(0.00001, Math.abs(image.cal_max! - image.cal_min!));
    // Slices use RGB even at zero alpha; the 3D renderer uses alpha for opacity.
    const background = new Uint8ClampedArray(nv.opts.backColor.map((c) => c * 255));
    background[3] = 0;
    const empty = new Uint32Array(background.buffer)[0];
    for (let i = 0; i < raw.length; i++) {
      const value = image.intensityRaw2Scaled(raw[i]);
      // NiiVue's scalar shader starts above-threshold samples at 2/256.
      const index = value > low ? Math.min(255, Math.max(2, Math.floor((value - low) * scale))) : 0;
      pixels[i] = Number.isFinite(value) ? lut[index] : empty;
    }
    refresh(texture, layer);
  };
}

export type CbfWindow = [number, number];
type Pane = "primary" | "companion" | "delta";
interface Props<P extends Pane> {
  scan: ScanIdentity | null;
  modality: "qCBF" | "rT1" | "delta";
  pane: P;
  onReady?: (pane: P, viewer: Niivue | null) => void;
  onDisconnect?: (pane: P) => void;
  onNavigation?: (viewer: Niivue) => void;
  worldMillimeters?: boolean;
  delta?: { images: NVImage[]; readout: (world: number[]) => string };
  onWindowChange?: (limits: CbfWindow) => void;
  windowLimits?: CbfWindow | null;
  showCrosshairReadout?: boolean;
  cacheSelectedVolume?: boolean;
  label?: string;
}

export default function NiftiViewer<P extends Pane>({
  scan,
  modality,
  pane,
  onReady,
  onDisconnect,
  onWindowChange,
  windowLimits,
  showCrosshairReadout = false,
  cacheSelectedVolume = true,
  label,
  delta,
  worldMillimeters = false,
  onNavigation,
}: Props<P>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nvRef = useRef<Niivue | null>(null);
  const generation = useRef(0);
  const lastWorld = useRef<ReturnType<Niivue["frac2mm"]> | null>(null);
  const project = useProjectStore((s) => s.project);
  const {
    nvRadiological,
    nvColorbar,
    nvCrosshair,
    nvCornerOrientation,
    nvColormap,
    nvSliceType,
    nvBackColor,
  } = visualizationSettings(project);
  const volumeLabel =
    label ??
    (modality === "rT1" ? "Structural" : pane === "primary" ? "Selected" : "Pinned reference");
  const viewerId = pane === "primary" ? "nifti-viewer" : `${pane}-viewer`;
  const scanId = scan?.id;
  const participantId = scan?.participantId;
  const run = modality === "qCBF" ? scan?.run : undefined;
  const requestKey = JSON.stringify([modality, participantId, run]);
  const [renderedRequest, setRenderedRequest] = useState(requestKey);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<{
    status: "idle" | "loading" | "loaded" | "error";
    message?: string;
  }>({ status: participantId ? "loading" : "idle" });
  const [hover, setHover] = useState("—");
  const [crosshair, setCrosshair] = useState("—");
  const [webglError, setWebglError] = useState<string | null>(null);
  if (renderedRequest !== requestKey) {
    setRenderedRequest(requestKey);
    setState({ status: participantId ? "loading" : "idle" });
    setHover("—");
    setCrosshair("—");
  }
  const params = useRef({
    onReady,
    onDisconnect,
    onWindowChange,
    windowLimits,
    nvColormap,
    nvSliceType,
    delta,
    onNavigation,
  });
  useEffect(() => {
    params.current = {
      onReady,
      onDisconnect,
      onWindowChange,
      windowLimits,
      nvColormap,
      nvSliceType,
      delta,
      onNavigation,
    };
  }, [
    onReady,
    onDisconnect,
    onWindowChange,
    windowLimits,
    nvColormap,
    nvSliceType,
    delta,
    onNavigation,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let mounted = true;
    if (!document.createElement("canvas").getContext("webgl2")) {
      void Promise.resolve().then(() => {
        if (mounted) {
          setWebglError("WebGL2 not available. Cannot render NIfTI images.");
          params.current.onReady?.(pane, null);
        }
      });
      return () => {
        mounted = false;
      };
    }
    const nv = new Niivue({ dragAndDropEnabled: false, trustCalMinMax: false, loadingText: "" });
    if (pane === "delta") nv.addColormap(deltaCbfScale.name, deltaCbfScale.colormap);
    // NiiVue's default 2D sync uses display-space millimeters, which can differ on oblique grids.
    nv.doSync2d = (other) => {
      other.scene.crosshairPos = other.mm2frac(nv.frac2mm(nv.scene.crosshairPos, 0, true), 0, true);
      nv.doSyncZoomPan(other);
    };
    nvRef.current = nv;
    let disposed = false;
    const release = () => {
      if (!disposed) {
        disposed = true;
        nv.broadcastTo([]);
        nv.onIntensityChange = () => {};
        nv.onLocationChange = () => {};
        nv.volumes = [];
        nv.cleanup();
        if (nvRef.current === nv) nvRef.current = null;
      }
      // Effect replay shares a connected canvas with its replacement viewer.
      // Only final detachment permits releasing that canvas's WebGL allocations.
      if (!canvas.isConnected)
        canvas.getContext("webgl2")?.getExtension?.("WEBGL_lose_context")?.loseContext();
    };
    void Promise.resolve(nv.attachToCanvas(canvas)).then(() => {
      if (mounted && !disposed) setReady(true);
      else {
        nv.cleanup();
        if (!canvas.isConnected)
          canvas.getContext("webgl2")?.getExtension?.("WEBGL_lose_context")?.loseContext();
      }
    });
    function contextLost(event: Event) {
      event.preventDefault();
      canvas?.removeEventListener("webglcontextlost", contextLost);
      generation.current++;
      params.current.onReady?.(pane, null);
      setHover("—");
      setCrosshair("—");
      setWebglError("WebGL context lost. Restart the application to restore the viewer.");
      release();
    }
    canvas.addEventListener("webglcontextlost", contextLost);
    return () => {
      mounted = false;
      canvas.removeEventListener("webglcontextlost", contextLost);
      params.current.onDisconnect?.(pane);
      release();
    };
  }, [pane]);

  useEffect(() => {
    const nv = nvRef.current;
    if (!nv || !ready || webglError) return;
    // Pan/zoom must use world-space slices too, not only world-space crosshair broadcasts.
    nv.opts.isSliceMM = worldMillimeters || modality === "delta";
    nv.opts.isColorbar = nvColorbar;
    nv.opts.show3Dcrosshair = nvCrosshair;
    nv.opts.isCornerOrientationText = nvCornerOrientation;
    nv.opts.crosshairWidth = nvCrosshair ? 1 : 0;
    nv.setRadiologicalConvention(nvRadiological);
    nv.opts.backColor = getBackColor(nvBackColor);
    nv.opts.fontColor = nvBackColor === "white" ? [0, 0, 0, 1] : [1, 1, 1, 1];
    configureViewerLayout(nv, nvSliceType);
    const image = nv.volumes[0];
    if (image) {
      const colormap = modality === "qCBF" ? nvColormap : "gray";
      if (image.colormap !== colormap) nv.setColormap(image.id, colormap);
      if (modality === "qCBF" && params.current.windowLimits)
        [image.cal_min, image.cal_max] = params.current.windowLimits;
      nv.updateGLVolume();
    }
    nv.drawScene();
  }, [
    ready,
    webglError,
    modality,
    nvColorbar,
    nvCrosshair,
    nvCornerOrientation,
    nvRadiological,
    nvBackColor,
    nvSliceType,
    nvColormap,
    worldMillimeters,
  ]);

  useEffect(() => {
    const nv = nvRef.current;
    if (!ready || !nv || webglError) return;
    const request = ++generation.current;
    const lease = captureProjectLease();
    let active = true;
    const current = () =>
      active &&
      request === generation.current &&
      nvRef.current === nv &&
      (!lease || isCurrentProjectLease(lease));
    if (nv.volumes[0]) lastWorld.current = nv.frac2mm(nv.scene.crosshairPos, 0, true);
    const world = lastWorld.current;
    nv.broadcastTo([]);
    params.current.onDisconnect?.(pane);
    nv.onIntensityChange = () => {};
    while (nv.volumes.length) nv.removeVolumeByIndex(0);
    const refreshLayers = nv.refreshLayers;
    const load = async () => {
      if (!participantId) return;
      const suffix = modality === "qCBF" ? `/${run}.nii.gz` : "";
      const name =
        modality === "qCBF" ? `qCBF_${participantId}_${run}.nii.gz` : `rT1_${participantId}.nii.gz`;
      const project = useProjectStore.getState().project;
      const cacheKey =
        cacheSelectedVolume && project && pane === "primary" && modality === "qCBF"
          ? JSON.stringify([
              project.projectMeta.rootPath,
              project.activationGeneration,
              useProcessingStore.getState().snapshot?.runId,
              participantId,
              run,
            ])
          : null;
      const selectedVolume = useVisualizationStore.getState().selectedVolume;
      const cached = selectedVolume?.key === cacheKey ? selectedVolume : null;
      try {
        const loadedImage =
          delta?.images[0] ??
          cached?.image ??
          (await NVImage.loadFromUrl({
            url: `niivue://localhost/${modality}/${participantId}${suffix}`,
            name,
            trustCalMinMax: false,
            // NiiVue still accepts in-range header limits; clear display calibration in memory only.
            cal_min: 0,
            cal_max: 0,
            colormap: modality === "rT1" ? "gray" : params.current.nvColormap,
          }));
        if (!current()) return;
        const image = worldMillimeters ? millimeterImage(loadedImage) : loadedImage;
        // Window adjustments (including a shared window) belong to the old viewer.
        if (cached) [image.cal_min, image.cal_max] = cached.calibration;
        prepareScalarDisplay(nv, image);
        const { cal_min, cal_max } = image;
        const colormap = modality === "rT1" ? "gray" : params.current.nvColormap;
        if (modality !== "delta" && image.colormap !== colormap) image.colormap = colormap;
        if (modality === "qCBF" && params.current.windowLimits)
          [image.cal_min, image.cal_max] = params.current.windowLimits;
        if (delta) image.colorbarVisible = false;
        nv.addVolume(image);
        if (delta) {
          const overlay = delta.images[1];
          // RGBA voxels keep their own colors and alpha; this colormap is only for the colorbar.
          overlay.colormap = deltaCbfScale.name;
          overlay.cal_min = -deltaCbfScale.limit;
          overlay.cal_max = deltaCbfScale.limit;
          nv.addVolume(overlay);
        }
        configureViewerLayout(nv, params.current.nvSliceType);
        nv.scene.crosshairPos = world ? nv.mm2frac(world, 0, true) : [0.5, 0.5, 0.5];
        nv.onLocationChange = () => {
          if (!current() || !image.matRAS) return;
          params.current.onNavigation?.(nv);
          const coords = Array.from(nv.frac2mm(nv.scene.crosshairPos, 0, true)).slice(0, 3);
          if (modality === "delta") {
            setCrosshair(params.current.delta?.readout(coords) ?? "—");
            return;
          }
          if (modality !== "qCBF") return;
          const voxel = nearestVoxel(image, coords);
          setCrosshair(
            voxel ? formatCbf(image.getValue(voxel[0], voxel[1], voxel[2]), coords) : "—",
          );
        };
        nv.onIntensityChange = (volume) => {
          if (
            current() &&
            modality === "qCBF" &&
            Number.isFinite(volume.cal_min) &&
            Number.isFinite(volume.cal_max)
          )
            params.current.onWindowChange?.([volume.cal_min!, volume.cal_max!]);
        };
        nv.updateGLVolume();
        nv.onLocationChange(undefined);
        if (cacheKey && !cached && useVisualizationStore.getState().selectedPointId === scanId)
          useVisualizationStore.setState({
            selectedVolume: { key: cacheKey, image, calibration: [cal_min, cal_max] },
          });
        setState({ status: "loaded" });
        params.current.onReady?.(pane, nv);
      } catch {
        if (current())
          setState({
            status: "error",
            message:
              modality === "qCBF"
                ? `Failed to load image for ${participantId}_${run}.`
                : `Failed to load structural image for ${participantId}.`,
          });
      }
    };
    void load();
    return () => {
      active = false;
      nv.refreshLayers = refreshLayers;
      nv.broadcastTo([]);
      params.current.onDisconnect?.(pane);
      nv.onIntensityChange = () => {};
      nv.onLocationChange = () => {};
    };
  }, [
    scanId,
    participantId,
    run,
    modality,
    ready,
    pane,
    webglError,
    cacheSelectedVolume,
    delta,
    worldMillimeters,
  ]);

  useEffect(() => {
    const nv = nvRef.current;
    if (!nv || modality !== "qCBF" || !windowLimits || !nv.volumes[0] || webglError) return;
    [nv.volumes[0].cal_min, nv.volumes[0].cal_max] = windowLimits;
    nv.updateGLVolume();
  }, [windowLimits, modality, webglError]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const nv = nvRef.current;
    if (!canvas || !nv || state.status !== "loaded" || modality !== "qCBF" || webglError) return;
    let frame = 0;
    let position: [number, number] | null = null;
    let lastVoxel = "";
    const clear = () => {
      lastVoxel = "";
      setHover("—");
    };
    const sample = () => {
      frame = 0;
      const image = nv.volumes[0];
      if (!position || !image?.matRAS) {
        clear();
        return;
      }
      const [x, y] = position;
      if (
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        x < 0 ||
        y < 0 ||
        x >= canvas.width ||
        y >= canvas.height
      ) {
        clear();
        return;
      }
      const slice = nv.screenSlices.find(
        ({ leftTopWidthHeight: [left, top, width, height] }) =>
          x >= Math.min(left, left + width) &&
          x < Math.max(left, left + width) &&
          y >= top &&
          y < top + height,
      );
      if (!slice || slice.axCorSag < 0 || slice.axCorSag > 2) {
        clear();
        return;
      }
      const frac = nv.canvasPos2frac(position);
      if (Array.from(frac).some((v) => !Number.isFinite(v) || v < 0 || v > 1)) {
        clear();
        return;
      }
      const world = Array.from(nv.frac2mm(frac, 0, true)).slice(0, 3);
      const nearest = nearestVoxel(image, world);
      if (!nearest) {
        clear();
        return;
      }
      const key = nearest.join(",");
      if (key === lastVoxel) return;
      lastVoxel = key;
      const value = image.getValue(nearest[0], nearest[1], nearest[2]);
      setHover(formatCbf(value, image.vox2mm(nearest, image.matRAS)));
    };
    const move = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      position = [
        ((event.clientX - rect.left) * canvas.width) / rect.width,
        ((event.clientY - rect.top) * canvas.height) / rect.height,
      ];
      if (!frame) frame = requestAnimationFrame(sample);
    };
    const leave = () => {
      position = null;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      clear();
    };
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", leave);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
    };
  }, [state.status, participantId, run, modality, webglError]);

  return (
    <div data-testid={viewerId} className="dataviz-viewer">
      <div
        data-testid={scan ? `${viewerId}-header` : `${pane}-header-placeholder`}
        className="dataviz-viewer-header"
      >
        {scan ? (
          <>
            <Text size="sm" fw={600} data-testid={`${pane}-modality`}>
              {volumeLabel} ·{" "}
              {modality === "qCBF" ? "ASL · qCBF" : modality === "delta" ? "ΔCBF" : "rT1"}
            </Text>
            <Text size="xs" data-testid={`${pane}-identity`}>
              Subject: {scan.subject || scan.participantId} | Session: {scan.session || "01"}
              {modality === "qCBF" && ` | Run: ${scan.run || "01"}`}
            </Text>
          </>
        ) : (
          <Skeleton height={22} width="80%" />
        )}
      </div>
      <div data-testid={`${pane}-image`} className="dataviz-image">
        {!scan && !webglError && (
          <>
            <Skeleton
              height="100%"
              width="100%"
              data-testid={`${pane}-image-skeleton`}
              style={{ position: "absolute" }}
            />
            <Text
              data-testid={`${pane}-idle`}
              style={{ position: "absolute", inset: 20 }}
              ta="center"
            >
              Find a scan or click a chart point to load its qCBF image.
            </Text>
          </>
        )}
        {state.status === "loading" && !webglError && (
          <Overlay
            data-testid={`${pane}-loading`}
            role="status"
            aria-label={`Loading ${modality} image`}
            center
          >
            <Loader />
          </Overlay>
        )}
        {(webglError || state.status === "error") && (
          <Overlay data-testid={`${pane}-error`} role="alert" center>
            <Text c="red" data-testid={pane === "primary" ? "viewer-error" : "companion-error"}>
              {webglError || state.message}
            </Text>
          </Overlay>
        )}
        <canvas
          ref={canvasRef}
          data-testid={pane === "primary" ? "niivue-canvas" : `${pane}-canvas`}
          aria-label={`${volumeLabel} ${modality} volume. Click or scroll slices; drag 3D to rotate.${
            modality === "delta" && nvColorbar
              ? ` Compared minus reference in mL/100 g/min: blue −${deltaCbfScale.limit}, neutral 0, red +${deltaCbfScale.limit}.`
              : ""
          }`}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            display: "block",
            visibility: scan && state.status === "loaded" && !webglError ? "visible" : "hidden",
            backgroundColor: "#000",
          }}
        />
      </div>
      <div data-testid={`${pane}-viewer-footer`} className="dataviz-viewer-footer">
        {modality === "delta" ? (
          <Text size="xs" data-testid="delta-sample">
            Crosshair: {crosshair}
          </Text>
        ) : modality === "qCBF" ? (
          <>
            {showCrosshairReadout && (
              <Text size="xs" data-testid={`${pane}-crosshair`}>
                Crosshair: {state.status === "loaded" && !webglError ? crosshair : "—"}
              </Text>
            )}
            <Text size="xs" c="dimmed" data-testid={`${pane}-hover`}>
              Hover: {hover}
            </Text>
          </>
        ) : (
          <Text size="xs" c="dimmed" data-testid={`${pane}-intensity-label`}>
            Structural intensity (a.u.)
          </Text>
        )}
        {modality === "qCBF" && windowLimits && (
          <Text size="xs" data-testid={`${pane}-cbf-window`}>
            CBF window: {windowLimits.map((limit) => Number(limit.toFixed(2))).join("–")}{" "}
            mL/100g/min
          </Text>
        )}
      </div>
    </div>
  );
}
