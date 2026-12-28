// Prova de rosto vivo: a pessoa vira o rosto para um lado sorteado e volta a olhar de frente.
// Inclinar uma foto plana quase nao muda a posicao do nariz em relacao ao contorno do rosto;
// virar uma cabeca de verdade muda bastante.

export type FacePoint = { x: number; y: number };
export type TurnDirection = "left" | "right";
export type LivenessFailure = "timeout" | "wrong-side" | "different-face" | "face-lost";

export type LivenessState = {
  baselineYaw: number;
  direction: TurnDirection;
  employeeId: string;
  misses: number;
  phase: "turn" | "return";
  startedAt: number;
  turnedFrames: number;
};

export type LivenessResult =
  | { status: "waiting"; state: LivenessState }
  | { status: "passed" }
  | { status: "failed"; reason: LivenessFailure };

// Rosto quase de frente para comecar e para terminar.
export const LIVENESS_MAX_FRONTAL_YAW = 0.35;
// Medido com o modelo real: foto balancada com forca chega a 0,24; cabeca virando passa de 0,40.
export const LIVENESS_MIN_TURN = 0.32;
// Leituras seguidas com o rosto virado, para um erro isolado de leitura nao valer como giro.
export const LIVENESS_MIN_TURNED_FRAMES = 2;
export const LIVENESS_MAX_RETURN_OFFSET = 0.14;
// De lado a comparacao piora; este limite so impede trocar de pessoa no meio do desafio.
export const LIVENESS_MAX_TURN_DISTANCE = 0.65;
export const LIVENESS_TIMEOUT_MS = 10_000;
export const LIVENESS_MAX_MISSES = 3;

const LEFT_JAW = 0;
const RIGHT_JAW = 16;
const NOSE_TIP = 30;

// Desvio do nariz ao longo do eixo do rosto: 0 = de frente, positivo = nariz para a direita da imagem.
export function estimateYaw(landmarks: FacePoint[]): number | null {
  const left = landmarks[LEFT_JAW];
  const right = landmarks[RIGHT_JAW];
  const nose = landmarks[NOSE_TIP];
  if (!left || !right || !nose) return null;
  const axisX = right.x - left.x;
  const axisY = right.y - left.y;
  const squaredWidth = axisX * axisX + axisY * axisY;
  if (!Number.isFinite(squaredWidth) || squaredWidth < 1) return null;
  const offset = (nose.x - (left.x + right.x) / 2) * axisX + (nose.y - (left.y + right.y) / 2) * axisY;
  const yaw = offset / (squaredWidth / 2);
  return Number.isFinite(yaw) ? yaw : null;
}

export function randomDirection(): TurnDirection {
  return crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? "left" : "right";
}

export function startLiveness(input: {
  direction: TurnDirection;
  employeeId: string;
  now: number;
  yaw: number;
}): LivenessState | null {
  if (Math.abs(input.yaw) > LIVENESS_MAX_FRONTAL_YAW) return null;
  return {
    baselineYaw: input.yaw,
    direction: input.direction,
    employeeId: input.employeeId,
    misses: 0,
    phase: "turn",
    startedAt: input.now,
    turnedFrames: 0,
  };
}

// `frame` nulo = nenhum rosto encontrado. `distance` = distancia ate o colaborador do desafio.
// `matchedEmployeeId` = colaborador reconhecido neste quadro, se houver.
export function stepLiveness(
  state: LivenessState,
  frame: { distance: number; matchedEmployeeId: string | null; yaw: number } | null,
  now: number,
): LivenessResult {
  if (now - state.startedAt > LIVENESS_TIMEOUT_MS) return { status: "failed", reason: "timeout" };
  if (!frame) {
    const misses = state.misses + 1;
    return misses > LIVENESS_MAX_MISSES
      ? { status: "failed", reason: "face-lost" }
      : { status: "waiting", state: { ...state, misses, turnedFrames: 0 } };
  }

  const current = { ...state, misses: 0 };
  if (frame.matchedEmployeeId && frame.matchedEmployeeId !== state.employeeId) {
    return { status: "failed", reason: "different-face" };
  }

  // A camera nao e espelhada: a esquerda da pessoa e a direita da imagem.
  const offset = frame.yaw - state.baselineYaw;
  const turned = state.direction === "left" ? offset : -offset;

  if (state.phase === "turn") {
    if (turned <= -LIVENESS_MIN_TURN) return { status: "failed", reason: "wrong-side" };
    if (turned >= LIVENESS_MIN_TURN && frame.distance <= LIVENESS_MAX_TURN_DISTANCE) {
      const turnedFrames = state.turnedFrames + 1;
      const phase = turnedFrames >= LIVENESS_MIN_TURNED_FRAMES ? "return" : "turn";
      return { status: "waiting", state: { ...current, phase, turnedFrames } };
    }
    return { status: "waiting", state: { ...current, turnedFrames: 0 } };
  }

  if (Math.abs(offset) <= LIVENESS_MAX_RETURN_OFFSET && frame.matchedEmployeeId === state.employeeId) {
    return { status: "passed" };
  }
  return { status: "waiting", state: current };
}
