/** What every place to eat serves. The places are real; the dishes are plain ones made up for the game. `fill` is out of 100, `wake` is energy. Runs in Node. */
const D = (name, fill, wake = 0) => ({ name, fill, wake }), SODA = D('Soda', 5, 2), WATER = D('Water', 2), TEA = D('Hot tea', 3, 4), COFFEE = D('Coffee', 3, 12);
const MENUS = {
  burger: ['Burgers', [D('Cheeseburger', 40), D('Double burger', 55), D('Chicken sandwich', 45), D('Fries', 20), D('Milkshake', 20, 3), SODA]],
  chicken: ['Chicken', [D('Chicken sandwich', 45), D('Fried chicken, two pieces', 50), D('Chicken strips', 38), D('Biscuit', 15), D('Coleslaw', 10), SODA]],
  taco: ['Tacos and burritos', [D('Two tacos', 35), D('Burrito', 55), D('Quesadilla', 40), D('Chips and salsa', 18), SODA]],
  pizza: ['Pizza', [D('Two slices, cheese', 40), D('Two slices, pepperoni', 45), D('Whole small pizza', 75), D('Garlic bread', 18), D('Salad', 15), SODA]],
  sub: ['Sandwiches', [D('Turkey sub', 45), D('Italian sub', 50), D('Veggie sub', 38), D('Soup', 25), D('Chips', 10), SODA]],
  teriyaki: ['Teriyaki', [D('Chicken teriyaki', 60), D('Beef teriyaki', 60), D('Tofu teriyaki', 50), D('Gyoza', 20), D('Miso soup', 10), SODA]],
  sushi: ['Japanese', [D('Salmon roll', 32), D('Sushi plate', 50), D('Ramen', 55), D('Edamame', 12), D('Miso soup', 10), TEA]],
  pho: ['Vietnamese', [D('Beef pho', 55), D('Chicken pho', 52), D('Banh mi', 42), D('Spring rolls', 18), D('Iced coffee', 5, 12)]],
  thai: ['Thai', [D('Pad thai', 55), D('Green curry with rice', 58), D('Fried rice', 50), D('Spring rolls', 18), D('Thai iced tea', 8, 6)]],
  chinese: ['Chinese', [D('Orange chicken with rice', 58), D('Beef noodles', 55), D('Dumplings', 35), D('Hot and sour soup', 18), TEA]],
  korean: ['Korean', [D('Bibimbap', 58), D('Bulgogi with rice', 60), D('Kimchi stew', 50), D('Seafood pancake', 30), TEA]],
  indian: ['Indian', [D('Butter chicken with rice', 62), D('Biryani', 60), D('Chana masala', 50), D('Naan', 18), D('Samosas', 20), D('Mango lassi', 12)]],
  greek: ['Mediterranean', [D('Gyro', 48), D('Falafel plate', 50), D('Chicken shawarma', 55), D('Hummus and pita', 22), WATER]],
  coffee: ['Coffee', [COFFEE, D('Latte', 8, 12), D('Hot chocolate', 12, 3), D('Breakfast sandwich', 32), D('Muffin', 18), D('Croissant', 16)]],
  tea: ['Bubble tea', [D('Milk tea with pearls', 15, 6), D('Fruit tea', 8, 4), D('Matcha latte', 10, 8), D('Egg waffle', 20)]],
  sweet: ['Something sweet', [D('Two scoops of ice cream', 20, 2), D('Donut', 15, 2), D('Sundae', 25, 3), D('Smoothie', 18, 4), WATER]],
  italian: ['Italian', [D('Spaghetti and meatballs', 60), D('Lasagna', 62), D('Fettuccine alfredo', 60), D('Minestrone', 25), D('Garlic bread', 18), WATER]],
  seafood: ['Seafood', [D('Fish and chips', 58), D('Clam chowder', 35), D('Grilled salmon', 55), D('Fries', 20), SODA]],
  grill: ['Grill', [D('Steak and potatoes', 70), D('Burger and fries', 60), D('Roast chicken', 60), D('Mac and cheese', 50), D('Salad', 15), SODA]],
  breakfast: ['Breakfast all day', [D('Pancakes', 50), D('Eggs and bacon', 48), D('Omelette', 45), D('Hash browns', 18), COFFEE, D('Orange juice', 6, 3)]],
};
/** First match wins, so the plain words come after the names that would confuse them. */
const RULES = [
  ['grill', /wine|cuban|rainbrew/i],
  ['pizza', /pizz|domino|papa j|papa m|garlic jim|pagliacci|\bMOD\b/i], ['teriyaki', /teri?ya+ki/i], ['pho', /\bpho\b|banh|b[áa]nh/i], ['tea', /boba|sharetea|tealogy|happy lemon/i],
  ['breakfast', /pancake/i], ['sushi', /sushi|ramen|japanese|katsu|nakagawa|menya|bento/i], ['korean', /korea|bbq|modoo/i], ['thai', /thai|bangkok|chantanee|rama house|street food/i], ['chinese', /wok|bamboo|dough|fortune|mongolian|chan's/i],
  ['indian', /indian|biryani|chaat|curry|hydra|kuppanna|namasthe|bay leaf|samburna/i], ['greek', /gyro|greek|\bpita\b/i], ['italian', /pasta|spaghetti|grazie|amaro/i], ['seafood', /ivar|fish|pelican/i],
  ['chicken', /chick-fil|kfc|chicken|peri peri/i], ['taco', /taco|chipotle|qdoba|cocina|mexican|jalisco|tequila|caliente|patrona|plaza santa|julio|cantina bar/i],
  ['burger', /burger|burgue|mcdonald|wendy|jack in|arby|five guys|kidd valley|dq grill|drive-in|dandy dogs|shake n/i], ['sub', /\bsubs?\b|subway|jimmy john|potbelly|deli\b|panera|zoup|cut shop/i],
  ['sweet', /baskin|cold stone|menchie|gelato|scoop|jamba|smoothie|donut|mochinut|berry/i], ['coffee', /coffee|espresso|starbucks|latte|caff?e|café|cafe|ladro|brew$|grind|mug|kickstart|books|dolce/i],
];
export const menuFor = (name) => { const [title, items] = MENUS[RULES.find(([, r]) => r.test(name))?.[0] || 'grill']; return { title, items }; };
/** Places with a window for cars. */
export const driveThru = (name) => /mcdonald|wendy|jack in|arby|kfc|chick-fil|taco bell|taco time|burgermaster|dq grill|starbucks$|gourmet latte|espresso|kickstart|ranch drive|dutch|ezell/i.test(name);
/** 'A cheeseburger, fries and soda' */
export const listed = (items) => { const n = items.map((i, k) => (k ? i.name.toLowerCase() : i.name)); return n.length < 2 ? n[0] || '' : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`; };
