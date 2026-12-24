// What's for dinner, and what's on the plate.
//
// `on` is what it's served on: a steel 'thali' in the mess, a 'plate' or a 'bowl' in the
// canteen. `food` lists the parts, drawn by PARTS in src/sprites/meal.js:
//
//   ['katori', colour, topping, toppingColour]   a small bowl of curry, dal, raita or a sweet.
//                                                Toppings: beans, chana, cubes, balls, eggs,
//                                                pakora, cream, nuts, specks, butter
//   ['biryani', colour?]                         rice with peas and carrot, or poha
//   rice, roti, paratha, bhatura, pav, papad, onion, pickle,
//   bread, omelette, sandwich, ['noodles', 'cheese'?]   things on the plate
//   kulhad, ['glass', colour]                    drinks, served next to it
//
// `hands: true` means it's eaten by hand, so the student doesn't use a spoon.
// A new dish only needs an entry here, as long as its parts exist.

const DAL = ['katori', '#e8b23a'];
const CURD = ['katori', '#f6f4ee'];

export const MENUS = [
  { name: 'rajma chawal', on: 'thali', food: [['katori', '#7a2e1d', 'beans', '#4e160c'], 'rice', 'onion'] },
  { name: 'paneer butter masala', on: 'thali', food: [['katori', '#e0702a', 'cubes', '#fbf3df'], DAL, 'roti', 'rice'] },
  { name: 'aloo paratha', on: 'thali', food: [CURD, 'paratha', 'paratha', 'pickle'], hands: true },
  { name: 'chole bhature', on: 'thali', food: [['katori', '#8a4b1f', 'chana', '#d9a35c'], 'bhatura', 'onion'], hands: true },
  { name: 'kadhi chawal', on: 'thali', food: [['katori', '#f1c232', 'pakora', '#b0702c'], 'rice', 'papad'] },
  { name: 'egg curry', on: 'thali', food: [['katori', '#c4561f', 'eggs'], 'rice', 'roti'] },
  { name: 'dal makhani', on: 'thali', food: [['katori', '#4a2418', 'cream'], 'roti', 'rice', 'onion'] },
  { name: 'veg biryani', on: 'thali', food: [['katori', '#f3f1e6', 'specks', '#5aa64a'], 'biryani'] },
  { name: 'pav bhaji', on: 'thali', food: [['katori', '#c8452a', 'butter', '#ffe58a'], 'pav', 'onion'], hands: true },
  { name: 'malai kofta', on: 'thali', food: [['katori', '#efb36a', 'balls', '#a5642b'], DAL, 'roti', 'rice'] },
  { name: 'gulab jamun', on: 'thali', food: [DAL, ['katori', '#d9a441', 'balls', '#4f1e0c'], 'rice', 'roti'] },
  { name: 'kheer', on: 'thali', food: [DAL, ['katori', '#f4ead2', 'nuts', '#7cb342'], 'rice', 'roti'] },
];

// What the mess has on a breakfast run.
const MILK = ['glass', '#fdfbf4'];
export const BREAKFAST = [
  { name: 'poha jalebi', on: 'thali', food: [['katori', '#e8a23a', 'cream', '#d9560b'], ['biryani', '#f7d64e'], MILK] },
  { name: 'aloo paratha and milk', on: 'thali', food: [CURD, 'paratha', 'pickle', MILK], hands: true },
  { name: 'bread butter', on: 'thali', food: [['katori', '#f6efd8', 'butter', '#ffe58a'], 'bread', MILK], hands: true },
];

// What the canteen has once the mess has shut.
export const CANTEEN = [
  { name: 'Maggi', on: 'bowl', food: ['noodles'] },
  { name: 'bread omelette', on: 'plate', food: ['bread', 'omelette'], hands: true },
  { name: 'cheese Maggi', on: 'bowl', food: [['noodles', 'cheese']] },
  { name: 'aloo paratha and chai', on: 'plate', food: ['paratha', 'pickle', 'kulhad'], hands: true },
  { name: 'cold coffee and a sandwich', on: 'plate', food: ['sandwich', ['glass', '#a87452']], hands: true },
];
