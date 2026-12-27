/** The rooms behind the talks with police and in court. S: the scene. K: the kit that makes the shapes (work/shapes.js). */
export const ROOMS = {
  book(S, K) {
    S.add(K.box(9, 0.05, 7, '#6d7274', 0, -0.05, 0), K.box(2.6, 2.7, 0.08, '#e6e4dc', -1.6, 0, -0.42), K.box(9, 3, 0.1, '#5d6b72', 0, 0, -2.4), K.box(9, 0.12, 0.03, '#39444a', 0, 0, -2.33), K.box(1.5, 0.9, 0.04, '#20282c', 1.7, 1.25, -2.34), K.box(1.7, 1.02, 0.02, '#aeb6b8', 1.7, 1.19, -2.345));
    for (let i = 0; i < 9; i++) { S.add(K.box(2.6, i % 2 ? 0.006 : 0.014, 0.01, '#4a5257', -1.6, 1.2 + i * 0.1, -0.375)); if (!(i % 2)) for (const x of [-2.7, -0.5]) { const c = K.card([`${['4 ft', '4 ft 8', '5 ft 3', '5 ft 11', '6 ft 7'][i / 2]}`], 0.24, 0.09, { back: '#e6e4dc', ink: '#2b3235' }); c.position.set(x, 1.27 + i * 0.1, -0.37); S.add(c); } }
    S.add(K.box(1.9, 0.05, 0.9, '#8b8f90', 1.6, 0.71, -0.25), ...[[0.75, -0.6], [2.45, -0.6], [0.75, 0.1], [2.45, 0.1]].map(([x, z]) => K.box(0.06, 0.71, 0.06, '#3a4246', x, 0, z))); const n = K.card(['Bothell Police Department'], 2, 0.22, { back: '#12395c', ink: '#f7f8f4' }); n.position.set(1.7, 2.45, -2.33); S.add(n);
  },
  court(S, K) {
    const wood = '#7d5433', dark = '#573822'; S.add(K.box(12, 0.05, 11, '#8a7a68', 0, -0.05, 0), K.box(12, 4, 0.1, '#d9cfbb', 0, 0, -3.9), K.box(12, 1.3, 0.06, wood, 0, 0, -3.84), K.box(12, 0.05, 0.09, dark, 0, 1.3, -3.84), K.box(0.1, 4, 9, '#cfc4ae', -4.7, 0, 0), K.box(0.1, 4, 9, '#cfc4ae', 5, 0, 0));
    for (let i = -5; i <= 5; i++) S.add(K.box(0.03, 1.2, 0.02, dark, i * 1.05, 0.04, -3.8)); S.add(K.box(3.2, 0.62, 1.3, dark, 0, 0, -3.15), K.box(3.2, 1.5, 0.12, wood, 0, 0, -2.5), K.box(3.4, 0.06, 0.42, dark, 0, 1.5, -2.55), ...[-1, 0, 1].map((x) => K.box(0.8, 0.95, 0.03, dark, x, 0.3, -2.43)));
    S.add(K.box(1.2, 0.2, 1.1, dark, 2.15, 0, -2.2), K.box(1.2, 0.95, 0.07, wood, 2.15, 0, -1.65), K.box(0.07, 0.95, 1.1, wood, 2.75, 0, -2.2)); S.add(K.box(0.6, 0.26, 2.9, dark, -3.55, 0, -1.5), K.box(0.07, 0.85, 3, wood, -2.45, 0, -1.5), K.box(1.7, 0.85, 0.07, wood, -3.3, 0, 0)); // the witness stand and the jury box
    for (const [x, w] of [[1.4, 1.7], [-1.15, 1.3]]) S.add(K.box(w, 0.05, 0.6, wood, x, 0.72, 0.05), K.box(w - 0.1, 0.7, 0.05, dark, x, 0, 0.2)); for (const [x, c] of [[-2.05, '#1d5c46'], [2.05, '#24406b']]) S.add(K.can(0.02, 2.4, K.metal('#c9a24a'), x, 0, -3.55), K.box(0.3, 1.2, 0.1, c, x + 0.1, 1.05, -3.55));
    const n = K.card(['Bothell Municipal Court'], 2.8, 0.3, { back: '#d9cfbb', ink: '#3c2c1c' }); n.position.set(0, 3.05, -3.83); S.add(n);
  },
};
