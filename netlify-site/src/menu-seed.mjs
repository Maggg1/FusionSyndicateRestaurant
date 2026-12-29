// Starting menu. Names, prices and categories come from menu_cart.php and from
// the project's own screenshots; the admin page changes the live copy.
const item = (id, name, price, category, image, about) => ({ id, name, price, category, image, about });

export const MENU_SEED = {
  next_id: 15,
  items: [
    item(1, 'Roasted Chicken', 10.99, 'Western Cuisine', 'western2.jpg', 'Roasted with rosemary and orange'),
    item(2, 'Spaghetti Bolognese', 21.99, 'Western Cuisine', 'western1.jpg', 'Meat sauce, parmesan and basil'),
    item(3, 'Bakso Special', 15.0, 'Asian Cuisine', 'asian2.jpg', 'Meatballs and noodles in clear soup, with egg'),
    item(4, 'Nasi Lemak', 15.9, 'Asian Cuisine', 'asian1.jpg', 'Coconut rice, rendang, sambal, egg and cucumber'),
    item(5, 'Hummus Special', 12.99, 'Middle Eastern Cuisine', '', 'Chickpea dip with olive oil and mint'),
    item(6, 'Shawarma', 15.99, 'Middle Eastern Cuisine', '', 'Grilled meat, tomato and garlic sauce in flatbread'),
    item(7, 'Cajun Shrimp Po Boy', 20.99, 'Limited Order', 'special1.jpg', 'Spiced shrimp and avocado in a soft roll'),
    item(8, 'Delicious Sushi', 10.6, 'Asian Cuisine', 'sushi.jpg', 'Salmon rolls and seaweed rolls, with soy sauce'),
    item(9, 'Soft Caramel Pudding', 15.0, 'Dessert', 'pudding.jpg', 'Egg pudding with burnt caramel'),
    item(10, 'Orange Juice', 5.9, 'Drinks', '', ''),
    item(11, 'Dripping Watermelon', 5.9, 'Drinks', '', ''),
    item(12, 'Refresh Matcha Milk Tea', 11.9, 'Drinks', '', ''),
    item(13, 'Seri Muka Indah', 3.0, 'Dessert', 'serimuka.jpg', 'Pandan custard on sticky coconut rice'),
    item(14, 'Burger Ayam Sedap', 18.0, 'Limited Order', 'burger.jpg', 'Melted cheese, lettuce, tomato and a sesame bun'),
  ],
};

// The photos that come with the site. The admin page can add more.
export const PHOTOS = ['asian1.jpg', 'asian2.jpg', 'sushi.jpg', 'western1.jpg', 'western2.jpg', 'special1.jpg', 'burger.jpg', 'pudding.jpg', 'serimuka.jpg'];

// A menu saved before the December 2026 redesign has no descriptions, four
// misspelt names and five drawings where photos should be.
const SPELLING = {
  'Buger Ayam Sidap': 'Burger Ayam Sedap', 'Soft Caramal Pudding': 'Soft Caramel Pudding',
  'Dripping Water Melon': 'Dripping Watermelon', 'Refresh Macha Milk Tea': 'Refresh Matcha Milk Tea',
};
const DRAWINGS = ['me1.jpg', 'me2.jpg', 'orange.jpg', 'watermelon.jpg', 'matcha.jpg'];
export const upgrade = (items) => items.map((i) => {
  const name = SPELLING[i.name] ?? i.name;
  const seed = MENU_SEED.items.find((s) => s.id === i.id && s.name === name);
  return { ...i, name, image: DRAWINGS.includes(i.image) ? '' : i.image, about: i.about ?? seed?.about ?? '' };
});
