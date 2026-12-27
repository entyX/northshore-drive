/** What every place to eat serves. The places are real; the dishes are plain ones made up for the game. `fill` is out of 100, `cost` is in dollars, `wake` is energy. Runs in Node. */
const D = (name, fill, cost, wake = 0) => ({ name, fill, cost, wake }), SODA = D('Soda', 5, 2.5, 2), WATER = D('Water', 2, 1.5), TEA = D('Hot tea', 3, 3, 4), COFFEE = D('Coffee', 3, 3.25, 12);
const MENUS = {
  vend: ['Snacks', [D('Chips', 10, 2), D('Trail mix', 16, 2.75), D('Chocolate bar', 10, 2, 2), D('Peanut butter crackers', 14, 2.25), SODA, WATER]],
  home: ['Your own kitchen', [D('Scrambled eggs on toast', 40, 2.5), D('Spaghetti with tomato sauce', 55, 3.5), D('Rice and vegetables', 50, 3), D('Grilled cheese sandwich', 35, 2), D('Coffee', 3, 0.5, 12), D('Glass of water', 2, 0)]],
  burger: ['Burgers', [D('Cheeseburger', 40, 6.5), D('Double burger', 55, 9), D('Chicken sandwich', 45, 7.5), D('Fries', 20, 3.5), D('Milkshake', 20, 5.5, 3), SODA]],
  chicken: ['Chicken', [D('Chicken sandwich', 45, 7.5), D('Fried chicken, two pieces', 50, 8.5), D('Chicken strips', 38, 7), D('Biscuit', 15, 2), D('Coleslaw', 10, 2.5), SODA]],
  taco: ['Tacos and burritos', [D('Two tacos', 35, 6), D('Burrito', 55, 10.5), D('Quesadilla', 40, 8), D('Chips and salsa', 18, 4), SODA]],
  pizza: ['Pizza', [D('Two slices, cheese', 40, 7), D('Two slices, pepperoni', 45, 8), D('Whole small pizza', 75, 15), D('Garlic bread', 18, 5), D('Salad', 15, 6), SODA]],
  sub: ['Sandwiches', [D('Turkey sub', 45, 9.5), D('Italian sub', 50, 10.5), D('Veggie sub', 38, 8.5), D('Soup', 25, 5.5), D('Chips', 10, 2), SODA]],
  teriyaki: ['Teriyaki', [D('Chicken teriyaki', 60, 13.5), D('Beef teriyaki', 60, 14.5), D('Tofu teriyaki', 50, 12.5), D('Gyoza', 20, 6), D('Miso soup', 10, 3), SODA]],
  sushi: ['Japanese', [D('Salmon roll', 32, 11), D('Sushi plate', 50, 19), D('Ramen', 55, 15.5), D('Edamame', 12, 5), D('Miso soup', 10, 3), TEA]],
  pho: ['Vietnamese', [D('Beef pho', 55, 15), D('Chicken pho', 52, 14.5), D('Banh mi', 42, 8.5), D('Spring rolls', 18, 6.5), D('Iced coffee', 5, 5.5, 12)]],
  thai: ['Thai', [D('Pad thai', 55, 15.5), D('Green curry with rice', 58, 16), D('Fried rice', 50, 14.5), D('Spring rolls', 18, 6.5), D('Thai iced tea', 8, 5, 6)]],
  chinese: ['Chinese', [D('Orange chicken with rice', 58, 14.5), D('Beef noodles', 55, 15), D('Dumplings', 35, 10), D('Hot and sour soup', 18, 6), TEA]],
  korean: ['Korean', [D('Bibimbap', 58, 16.5), D('Bulgogi with rice', 60, 19), D('Kimchi stew', 50, 15.5), D('Seafood pancake', 30, 14), TEA]],
  indian: ['Indian', [D('Butter chicken with rice', 62, 17.5), D('Biryani', 60, 16.5), D('Chana masala', 50, 14.5), D('Naan', 18, 3.5), D('Samosas', 20, 6.5), D('Mango lassi', 12, 5)]],
  greek: ['Mediterranean', [D('Gyro', 48, 12), D('Falafel plate', 50, 13.5), D('Chicken shawarma', 55, 14.5), D('Hummus and pita', 22, 7.5), WATER]],
  coffee: ['Coffee', [COFFEE, D('Latte', 8, 5.25, 12), D('Hot chocolate', 12, 4.5, 3), D('Breakfast sandwich', 32, 6.5), D('Muffin', 18, 3.75), D('Croissant', 16, 3.95)]],
  tea: ['Bubble tea', [D('Milk tea with pearls', 15, 6.25, 6), D('Fruit tea', 8, 5.75, 4), D('Matcha latte', 10, 6.25, 8), D('Egg waffle', 20, 7)]],
  sweet: ['Something sweet', [D('Two scoops of ice cream', 20, 6.5, 2), D('Donut', 15, 2.5, 2), D('Sundae', 25, 7.5, 3), D('Smoothie', 18, 7, 4), WATER]],
  italian: ['Italian', [D('Spaghetti and meatballs', 60, 18.5), D('Lasagna', 62, 19), D('Fettuccine alfredo', 60, 18), D('Minestrone', 25, 7), D('Garlic bread', 18, 5), WATER]],
  seafood: ['Seafood', [D('Fish and chips', 58, 17.5), D('Clam chowder', 35, 8.5), D('Grilled salmon', 55, 24), D('Fries', 20, 3.5), SODA]],
  grill: ['Grill', [D('Steak and potatoes', 70, 31), D('Burger and fries', 60, 17), D('Roast chicken', 60, 22), D('Mac and cheese', 50, 15), D('Salad', 15, 6), SODA]],
  store: ['Deli and hot food', [D('Hot deli sandwich', 42, 7.5), D('Rotisserie chicken', 60, 9), D('Instant noodles', 30, 1.75), D('Banana', 10, 0.5), D('Bag of chips', 12, 2.5), COFFEE, WATER]],
  pantry: ['Free for students', [D('Soup of the day', 28, 0), D('Peanut butter sandwich', 24, 0), D('Apple', 8, 0), D('Tap water', 2, 0)]],
  breakfast: ['Breakfast all day', [D('Pancakes', 50, 12), D('Eggs and bacon', 48, 13.5), D('Omelette', 45, 14.5), D('Hash browns', 18, 4.5), COFFEE, D('Orange juice', 6, 4, 3)]],
};
/** First match wins, so the plain words come after the names that would confuse them. */
const RULES = [
  ['vend', /^vending machine$/i], ['home', /^your kitchen$/i],
  ['pantry', /student pantry/i], ['coffee', /starbucks/i], ['store', /market|grocery|safeway|qfc|fred meyer|h mart|costco|trader joe|7-eleven|food mart|extramile|speedy|walmart|target/i],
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

/** What a list of dishes comes to, with sales tax, in whole cents. */
export const bill = (items) => Math.round(items.reduce((n, i) => n + i.cost, 0) * 110) / 100;
/** Something free after a shift in a kitchen. */
export const STAFF_MEAL = { name: 'Staff meal', fill: 35, cost: 0, wake: 0 };
