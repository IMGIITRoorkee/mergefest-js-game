// What screen readers hear on reaching the mess or the canteen: a list of
// messages for t(). Practice mode says it too, so this file imports nothing
// and can go in both bundles.
export function arrival(meal) {
  const reached = { id: `say.${meal.place}`, menu: meal.menu, dish: meal.morning ? 'Breakfast' : 'Dinner', bill: -meal.bonus };
  return meal.noId ? [{ id: 'noId' }, reached] : [reached];
}
