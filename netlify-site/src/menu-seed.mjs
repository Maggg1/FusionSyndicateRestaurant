// Starting menu. Names, prices and categories come from menu_cart.php and from
// the project's own screenshots; the admin page changes the live copy.
const item = (id, name, price, category, image) => ({ id, name, price, category, image });

export const MENU_SEED = {
  next_id: 15,
  items: [
    item(1, 'Roasted Chicken', 10.99, 'Western Cuisine', 'western2.jpg'),
    item(2, 'Spaghetti Bolognese', 21.99, 'Western Cuisine', 'western1.jpg'),
    item(3, 'Bakso Special', 15.0, 'Asian Cuisine', 'asian2.jpg'),
    item(4, 'Nasi Lemak', 15.9, 'Asian Cuisine', 'asian1.jpg'),
    item(5, 'Hummus Special', 12.99, 'Middle Eastern Cuisine', 'me1.jpg'),
    item(6, 'Shawarma', 15.99, 'Middle Eastern Cuisine', 'me2.jpg'),
    item(7, 'Cajun Shrimp Po Boy', 20.99, 'Limited Order', 'special1.jpg'),
    item(8, 'Delicious Sushi', 10.6, 'Asian Cuisine', 'sushi.jpg'),
    item(9, 'Soft Caramal Pudding', 15.0, 'Dessert', 'pudding.jpg'),
    item(10, 'Orange Juice', 5.9, 'Drinks', 'orange.jpg'),
    item(11, 'Dripping Water Melon', 5.9, 'Drinks', 'watermelon.jpg'),
    item(12, 'Refresh Macha Milk Tea', 11.9, 'Drinks', 'matcha.jpg'),
    item(13, 'Seri Muka Indah', 3.0, 'Dessert', 'serimuka.jpg'),
    item(14, 'Buger Ayam Sidap', 18.0, 'Limited Order', 'burger.jpg'),
  ],
};
