// When pedestrians may cross at a traffic light. The displays and the people both ask here, so they always agree. No three.js.
export const STOP = 0, WALK = 1, CLEARING = 2, PACE = 1.07; // m/s that a slow walker manages, as in the US signal rules
/** Whole seconds, at most 60, for which the light keeps holding cars back from now on. */
export function redFor(roads, node, heading, t) { for (let k = 0; k <= 60; k++) if (roads.light(node, heading, t + k) !== 0) return k; return 60; }
/** [state, seconds left to finish crossing]. `length` is the way across in metres. */
export function walkState(roads, node, heading, length, t) { const red = redFor(roads, node, heading, t), need = Math.ceil(length / PACE); if (red > need) return [WALK, 0]; const from = t - (need - red + 1.5); /* half a second into the last of WALK: a red only just long enough never showed one */ return red > 1 && red <= need && redFor(roads, node, heading, from) > need && redFor(roads, node, heading, from + 0.5) > need ? [CLEARING, red - 1] : [STOP, 0]; }
