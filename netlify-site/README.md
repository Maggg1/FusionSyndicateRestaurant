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
| `src/store.mjs` | Accounts, menu, orders and feedback, kept in Netlify Blobs |
| `src/menu-seed.mjs` | The starting menu |
| `public/` | Styles, pictures and the browser script |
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

## Differences from the PHP version

- **Admin:** an email containing ".admin" no longer makes someone an admin.
- **Password reset:** needs the recovery code shown once at sign-up. An email alone
  is not enough. Resetting signs out every device and gives a new code.
- **Passwords:** at least 8 characters.
- **Sample card:** the pay page shows zeros in place of the made-up card number.
- **Currency:** the payment page says RM, where the original said $.
- **Feedback:** guests are asked to log in. The original showed a PHP warning.
- **Old files left out:** `checkout.php` and `order.php`, which nothing linked to.
- **Demo note:** a line at the top of every page says that this is a demo.
- **Phones:** pages now fit small screens.

## Pictures

The original `img` folder and style sheets were not in the repository. The logo,
backgrounds and nine food photos were recovered from the project's screenshots.
Five are drawn stand-ins: `me1.jpg` (hummus), `me2.jpg` (shawarma), `orange.jpg`,
`watermelon.jpg` and `matcha.jpg`. To use the real photos, replace the files in
`public/img/menu` under the same names. The category name "Drinks" is a guess.

## Test it

```
npm install
npx netlify dev
SITE_URL=http://localhost:8888 npm test
```

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` for both commands to test the admin pages.
