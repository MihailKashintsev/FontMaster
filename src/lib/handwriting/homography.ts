export interface Point {
  x: number;
  y: number;
}

/** Solves an n x n linear system A·x = b via Gaussian elimination with partial pivoting. */
function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    [M[col], M[pivot]] = [M[pivot], M[col]];
    const pv = M[col][col];
    if (Math.abs(pv) < 1e-9) {
      throw new Error("Those corners are degenerate — pick 4 distinct points, not in a line.");
    }
    for (let c = col; c <= n; c++) M[col][c] /= pv;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= n; c++) M[r][c] -= factor * M[col][c];
    }
  }
  return M.map((row) => row[n]);
}

/** Computes the 3x3 projective transform (row-major, 9 values) mapping each src[i] to dst[i]. */
export function computeHomography(src: Point[], dst: Point[]): number[] {
  if (src.length !== 4 || dst.length !== 4) throw new Error("Homography needs exactly 4 point correspondences.");
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const { x: X, y: Y } = dst[i];
    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]);
    b.push(X);
    A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]);
    b.push(Y);
  }
  const h = solveLinearSystem(A, b);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

export function applyHomography(m: number[], x: number, y: number): Point {
  const w = m[6] * x + m[7] * y + m[8];
  return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w };
}

export function invertMatrix3x3(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m;
  const C00 = e * i - f * h;
  const C01 = -(d * i - f * g);
  const C02 = d * h - e * g;
  const C10 = -(b * i - c * h);
  const C11 = a * i - c * g;
  const C12 = -(a * h - b * g);
  const C20 = b * f - c * e;
  const C21 = -(a * f - c * d);
  const C22 = a * e - b * d;
  const det = a * C00 + b * C01 + c * C02;
  if (Math.abs(det) < 1e-9) throw new Error("Those corners are degenerate — pick 4 distinct points, not in a line.");
  const invDet = 1 / det;
  return [
    C00 * invDet,
    C10 * invDet,
    C20 * invDet,
    C01 * invDet,
    C11 * invDet,
    C21 * invDet,
    C02 * invDet,
    C12 * invDet,
    C22 * invDet,
  ];
}
