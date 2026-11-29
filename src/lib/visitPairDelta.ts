import { NVImage } from "@niivue/niivue";

const blue = [0, 128, 255];
const red = [239, 68, 68];
export const deltaCbfScale = {
  name: "easl-delta-cbf",
  limit: 20,
  colormap: {
    R: [blue[0], 136, red[0]],
    G: [blue[1], 136, red[1]],
    B: [blue[2], 136, red[2]],
    A: [255, 255, 255],
    I: [0, 128, 255],
  },
};

function unitScale(image: NVImage): number {
  return (
    ({ 1: 1000, 2: 1, 3: 0.001 } as Record<number, number>)[(image.hdr?.xyzt_units ?? 0) & 7] ?? NaN
  );
}

/** Normalize display geometry, not voxel data or the source image. */
export function millimeterImage(image: NVImage): NVImage {
  const scale = unitScale(image);
  if (!Number.isFinite(scale) || scale === 1) return image;
  const copy = image.clone();
  const h = copy.hdr!;
  h.affine = h.affine.map((row, i) => row.map((v) => (i < 3 ? v * scale : v)));
  h.pixDims = h.pixDims.map((v, i) => (i >= 1 && i <= 3 ? v * scale : v));
  h.xyzt_units = (h.xyzt_units & ~7) | 2;
  copy.calculateRAS();
  return copy;
}

export function samePairGrid(a: NVImage, b: NVImage): boolean {
  const scalar = (image: NVImage) => {
    const h = image.hdr;
    if (!h || !image.img || ![2, 4, 8, 16, 64, 256, 512, 768].includes(h.datatypeCode))
      return false;
    const dims = h.dims.slice(1, 4);
    return (
      Number.isFinite(unitScale(image)) &&
      Number.isInteger(h.dims[0]) &&
      h.dims[0] >= 3 &&
      h.dims[0] <= 7 &&
      h.dims.slice(4, h.dims[0] + 1).every((d) => d === 1) &&
      dims.every((d) => Number.isInteger(d) && d > 0) &&
      image.img.length === dims.reduce((n, d) => n * d, 1) &&
      h.affine.length === 4 &&
      h.affine.every((row) => row.length === 4 && row.every(Number.isFinite))
    );
  };
  if (!scalar(a) || !scalar(b)) return false;
  return (
    a.hdr!.dims.slice(1, 4).every((d, i) => d === b.hdr!.dims[i + 1]) &&
    // Corresponding voxel-to-world entries, in mm; no registration or resampling.
    a.hdr!.affine.every((row, i) =>
      row.every(
        (v, j) =>
          Math.abs(
            v * (i < 3 ? unitScale(a) : 1) - b.hdr!.affine[i][j] * (i < 3 ? unitScale(b) : 1),
          ) <= 1e-5,
      ),
    )
  );
}

export function visitPairDelta(
  reference: NVImage,
  compared: NVImage,
  referenceMask: NVImage,
  comparedMask: NVImage,
) {
  if (![compared, referenceMask, comparedMask].every((v) => samePairGrid(reference, v)))
    throw new Error(
      "ΔCBF unavailable: maps and run masks must share a scalar 3D world grid with known spatial units.",
    );
  const difference = NVImage.zerosLike(millimeterImage(reference), "float32");
  difference.hdr!.scl_slope = 1;
  difference.hdr!.scl_inter = 0;
  difference.name = "Compared − reference";
  const color = difference.clone();
  color.hdr!.datatypeCode = 2304; // NIfTI RGBA32: explicit alpha, not NaN-dependent GPU behavior.
  color.hdr!.numBitsPerVoxel = 32;
  color.img = new Uint8Array(difference.img!.length * 4);
  color.cal_min = 0;
  color.cal_max = 255;
  let covered = 0;
  for (let i = 0; i < difference.img!.length; i++) {
    const a = reference.intensityRaw2Scaled(reference.img![i]);
    const b = compared.intensityRaw2Scaled(compared.img![i]);
    const ma = referenceMask.intensityRaw2Scaled(referenceMask.img![i]);
    const mb = comparedMask.intensityRaw2Scaled(comparedMask.img![i]);
    const d =
      Number.isFinite(a) &&
      Number.isFinite(b) &&
      Number.isFinite(ma) &&
      Number.isFinite(mb) &&
      ma > 0 &&
      mb > 0
        ? b - a
        : NaN;
    difference.img![i] = d;
    if (!Number.isFinite(d) || !Number.isFinite(difference.img![i])) {
      difference.img![i] = NaN;
      continue;
    }
    covered++;
    // Fixed ±20 display only. Zero is neutral/transparent over gray context;
    // invalid coverage also has alpha zero, but remains NaN in the quantitative volume.
    color.img.set(d < 0 ? blue : red, i * 4);
    color.img[i * 4 + 3] = Math.round(Math.min(Math.abs(d) / deltaCbfScale.limit, 1) * 255);
  }
  if (!covered) throw new Error("ΔCBF unavailable: no finite paired voxels in both run masks.");
  return { difference, color };
}
