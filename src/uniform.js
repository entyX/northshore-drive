// What a Bothell officer wears, in the form walkers.js draws people: dark navy, black boots and belt, a cap.
const pack = (c) => parseInt(c.slice(1), 16), SKINS = ['#f1c9a5', '#d9a47a', '#b57b50', '#8a5a3a', '#5f3d29'], HAIRS = ['#17130f', '#2a1d15', '#4a3322'];
/** id: any number that stays the same for one officer. */
export const uniform = (id) => ({ c: [pack('#1b2740'), pack('#161d2c'), pack('#111315'), pack(SKINS[(id * 7) % 5])], d: [pack('#0f1218'), pack(HAIRS[id % 3]), 1 + 8 + 64, 0.5], tall: 0.98 + (id % 4) * 0.02, wide: 1.06, gesture: 0, paint: '#23272b' });
