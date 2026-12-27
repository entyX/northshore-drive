/** What a person can look like and wear: the choices, ready outfits, and reading looks from saves and friends. No drawing here. */
export const SKINS = ['#f6d9c4', '#f0cdb0', '#dfae88', '#c98f66', '#a8704a', '#8a5636', '#6a412a', '#47291b'];
const HAIR_COLOURS = ['#15110f', '#33211a', '#5a3a24', '#7d3f22', '#a87a45', '#d8b878', '#8f8d8a', '#e4e2dd', '#2f6f9a', '#b2476b'];
const CLOTH = ['#23272b', '#5d666b', '#c9ccca', '#f0eee7', '#27405e', '#2f6d9a', '#3f6b5a', '#6d7f3f', '#8a3230', '#d08a1e', '#6b4a86', '#cf8f9b'];
const LEGWEAR = ['#2f3f57', '#5b7596', '#1f2428', '#3b3f42', '#6b5a41', '#a8926d', '#45503a', '#8d8f8c'], LEATHER = ['#e8e6df', '#23211f', '#4a3a2c', '#8a5c36', '#8c8f90', '#b3452c', '#2f6d9a', '#5b7f5b'];
/** Every part of a look. `colours` are shown as dots, `of` as words. `tab` groups them on the page. */
export const PARTS = {
  skin: { tab: 'body', name: 'Skin', colours: SKINS }, build: { tab: 'body', name: 'Build', of: ['Slim', 'Average', 'Athletic', 'Curvy', 'Heavy'] }, height: { tab: 'body', name: 'Height', of: ['Short', 'Average', 'Tall'] },
  hair: { tab: 'hair', name: 'Hair', of: ['Shaved', 'Cropped', 'Swept', 'Curly', 'Afro', 'Bob', 'Long', 'Ponytail', 'Bun'] }, hairColour: { tab: 'hair', name: 'Hair colour', colours: HAIR_COLOURS }, beard: { tab: 'hair', name: 'Beard', of: ['None', 'Stubble', 'Moustache', 'Full'] },
  top: { tab: 'clothes', name: 'Top', of: ['T-shirt', 'Hoodie', 'Flannel', 'Sweater', 'Rain shell', 'Puffer', 'Shirt', 'Blazer', 'Running top'] }, topColour: { tab: 'clothes', name: 'Top colour', colours: CLOTH },
  legs: { tab: 'clothes', name: 'Bottoms', of: ['Jeans', 'Work trousers', 'Joggers', 'Dress trousers', 'Shorts', 'Leggings', 'Skirt'] }, legsColour: { tab: 'clothes', name: 'Bottoms colour', colours: LEGWEAR },
  shoes: { tab: 'clothes', name: 'Shoes', of: ['Trainers', 'High-tops', 'Boots', 'Dress shoes'] }, shoesColour: { tab: 'clothes', name: 'Shoe colour', colours: LEATHER },
  hat: { tab: 'extras', name: 'Hat', of: ['None', 'Cap', 'Beanie', 'Bucket hat'] }, glasses: { tab: 'extras', name: 'Glasses', of: ['None', 'Round', 'Square', 'Sunglasses'] }, bag: { tab: 'extras', name: 'Bag', of: ['None', 'Backpack', 'Sling bag'] }, extraColour: { tab: 'extras', name: 'Hat and bag colour', colours: CLOTH },
};
export const KEYS = Object.keys(PARTS), count = (k) => (PARTS[k].of || PARTS[k].colours).length;
const at = (k, name) => PARTS[k].of.indexOf(name), set = (name, top, topColour, legs, legsColour, shoes, shoesColour, more = {}) => ({ name, wear: { top: at('top', top), topColour, legs: at('legs', legs), legsColour, shoes: at('shoes', shoes), shoesColour, hat: 0, bag: 0, extraColour: 4, ...more } });
/** Ready outfits: they change the clothes and leave the person alone. */
export const OUTFITS = [
  set('Campus day', 'Hoodie', 6, 'Jeans', 0, 'Trainers', 0), set('Rainy day', 'Rain shell', 9, 'Work trousers', 3, 'Boots', 2, { bag: 1 }), set('On the job', 'Flannel', 8, 'Work trousers', 4, 'Boots', 3), set('Running kit', 'Running top', 5, 'Shorts', 2, 'Trainers', 5),
  set('Interview', 'Blazer', 4, 'Dress trousers', 2, 'Dress shoes', 1), set('Cold morning', 'Puffer', 7, 'Jeans', 2, 'High-tops', 1, { hat: 2, extraColour: 9 }), set('Weekend', 'T-shirt', 3, 'Shorts', 5, 'High-tops', 6, { hat: 1 }), set('Night out', 'Shirt', 0, 'Jeans', 2, 'Dress shoes', 3),
];
export const newLook = () => ({ skin: 2, build: 1, height: 1, hair: 2, hairColour: 1, beard: 0, glasses: 0, ...OUTFITS[0].wear });
/** A look from a save, a file or a friend. Looks from before "New You" (version 2.7) had an outfit number, five skins and three hair styles. */
export function cleanLook(l) {
  const o = newLook(); if (!l || typeof l !== 'object') return o; if (Number.isInteger(l.outfit) && l.top === undefined) { Object.assign(o, OUTFITS[l.outfit]?.wear); o.skin = [1, 2, 4, 5, 6][l.skin] ?? o.skin; o.hair = [1, 7, 1][l.hair] ?? o.hair; if (l.hair === 2) o.hat = 1; return o; }
  for (const k of KEYS) if (Number.isInteger(l[k]) && l[k] >= 0 && l[k] < count(k)) o[k] = l[k]; return o;
}
/** Short text for sending to friends, and back. */
export const packLook = (l) => KEYS.map((k) => (l[k] ?? 0).toString(36)).join(''), readLook = (s) => cleanLook(typeof s === 'string' && s.length === KEYS.length ? Object.fromEntries(KEYS.map((k, i) => [k, parseInt(s[i], 36)])) : null);
/** Somebody made up from a number, always the same person for the same number. */
export function anyLook(n) { let a = (Math.imul(n + 1, 0x9e3779b1) ^ 0x5bd1e995) >>> 0; const r = (m) => { a = (Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + 0x3c6ef372) >>> 0; return Math.floor(((a ^ (a >>> 13)) >>> 0) / 4294967296 * m); }, o = Object.fromEntries(KEYS.map((k) => [k, r(count(k))])); if (r(3)) o.beard = 0; if (r(3)) o.hat = 0; if (r(3)) o.glasses = 0; if (o.hairColour > 7 && r(3)) o.hairColour = r(5); return o; }
/** How the clothes come across at an interview. */
export const sporty = (l) => PARTS.top.of[l.top] === 'Running top' || ['Shorts', 'Joggers', 'Leggings'].includes(PARTS.legs.of[l.legs]);
export const wears = (l, o) => Object.keys(o.wear).every((k) => k === 'extraColour' || l[k] === o.wear[k]);
