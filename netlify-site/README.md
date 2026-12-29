# Fusion Syndicate on Netlify

This folder is the online version of the Fusion Syndicate Online Ordering System.
Netlify cannot run PHP or MySQL, so the pages in `../Code` and `../Database` were
rewritten in JavaScript here. The original files are unchanged.

Developed by: Amirul, Magdalene, Adden

It is a student demo. It takes no money and asks for no card or bank details.

## What is where

| Folder | What it holds |
| --- | --- |
| `netlify/functions/site.mjs` | The one function that answers every page |
| `src/app.mjs` | What each page and form does (one block per original PHP file) |
| `src/views.mjs` | The HTML of each page |
| `src/store.mjs` | Accounts, menu, orders, photos and feedback, kept in Netlify Blobs |
| `src/menu-seed.mjs` | The starting menu |
| `public/` | Styles, fonts, pictures and the browser script |
| `tests/site.test.mjs` | Walks through the whole site over HTTP |

## Put it online

- **From GitHub:** in Netlify, import this repository, choose the branch, and set
  **Base directory** to `netlify-site`. `netlify.toml` holds every other setting.
- **From a computer:** `npm install`, then `npx netlify deploy --prod` in this folder.

Storage needs no setup. It is created the first time the site is used.

## Turn on the admin

There is no admin until the site owner sets one. In the Netlify project, open
**Environment variables** and add:

- `ADMIN_EMAIL`: the email the admin logs in with
- `ADMIN_PASSWORD`: at least 12 characters, marked as secret

Deploy again so the site picks them up, then log in on the normal Log In page.
Never put the password in this repository.

## How ordering works

- **Guests** can fill an order. They log in or sign up only to send it, and the order comes along.
- **My order** holds the dishes, the address, a note for the rider and the payment on one page.
- **Tracking** has four steps: received, cooking, on the way, delivered. The admin
  moves each order along on the Orders page, and the customer's page follows by itself.
- **Order again** puts an earlier order back in the cart, at today's prices.
- **Edit menu** lets the admin add a photo from a phone or computer, and mark a dish sold out.

## Differences from the PHP version

- **Look:** the December 2026 "kopitiam" design. All styles are in `public/css/site.css`.
- **Movement:** short, and switched off when the visitor's device asks for reduced motion.
  Page changes are in the last part of `site.css`, the rest is in `public/js/site.js`.
- **Tabs and links:** `site.js` swaps the page in place and fetches likely pages a little
  ahead, in memory only. Pages without a session (About, log in, sign up, empty order) are
  also kept by Netlify until the next deploy. Nothing made for a visitor is kept there.
- **After changing `site.css` or `site.js`:** update `VERSION` in `src/views.mjs`, because
  browsers keep both files. `npm test` prints the right value.
- **Admin:** an email containing ".admin" no longer makes someone an admin.
- **Password reset:** needs the recovery code shown once at sign-up. An email alone
  is not enough. Resetting signs out every device and gives a new code.
- **Passwords:** at least 8 characters.
- **Payment pages:** they ask for nothing and take nothing.
- **Old files left out:** `checkout.php` and `order.php`, which nothing linked to.
- **Demo note:** a line at the top of every page says that this is a demo.

## Pictures

The original `img` folder and style sheets were not in the repository. The logo and
nine food photos were recovered from the project's screenshots. Five dishes have no
photo yet: hummus, shawarma and the three drinks. Add one on the Edit menu page.

The lettering is Sansita and Atkinson Hyperlegible, both under the SIL Open Font
License, served from `public/fonts`.

## Test it

```
npm install
npx netlify dev
SITE_URL=http://localhost:8888 npm test
```

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` for both commands to test the admin pages.
