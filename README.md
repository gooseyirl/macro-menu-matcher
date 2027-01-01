# Macro Menu Matcher

A static site (GitHub Pages) for filtering fast food menu items by nutritional macros — calories, protein, carbohydrates, fat, and fibre.

- The first screen lists the restaurants. Pick one to open its whole menu with the filters (`#kfc` style links, so Back works and a restaurant can be linked directly).
- **Add filter**: a macro (kcal, protein, carbs, fat, fibre) with Max or Min and a number, or allergens to avoid. Items the restaurant says "may contain", or where its data doesn't say, are shown under "Check with staff first" (or hidden with the strict box).
- The page remembers the restaurant and filters (localStorage).

---

## Data format

All menu data lives in `data.js` as a single `menuData` array:

```js
const menuData = [
  {
    chain: "Burger King",
    item: "Whopper",
    kcal: 508,
    protein: 27,
    carbs: 45,
    fat: 25,
    fibre: 3,
    allergens: { gluten: 2, crustaceans: 0, eggs: 0, fish: 0, peanuts: 0, soya: 2, milk: 2, nuts: 0, celery: 0, mustard: 2, sesame: 2, sulphites: 2, lupin: 0, molluscs: 0 }
  },
  // ...
];
```

| Field | Type | Unit | Notes |
|---|---|---|---|
| `chain` | string | — | Restaurant name, must be consistent across items |
| `item` | string | — | Menu item name |
| `kcal` | number | kcal | Energy |
| `protein` | number | g | Protein |
| `carbs` | number | g | Total carbohydrates |
| `fat` | number | g | Total fat |
| `fibre` | number | g | Dietary fibre |
| `allergens` | object | — | The 14 declared allergens: `2` contains, `1` may contain, `0` not listed by the chain. A missing key means the chain's data doesn't say (unknown). |

**Note on `allergens`**: `0` only means the chain doesn't list it. Cross-contamination in shared kitchens is always possible, and the page says so.

---

## Refreshing nutritional data

### Automatic (every night)

The **Update menus** workflow (`.github/workflows/update-menus.yml`) runs every
night at 03:17 UTC. It fetches the current menu and nutrition for each chain
below straight from the chain's own website, rewrites that chain's items in
`data.js` and commits to `main` if anything changed (GitHub Pages then
redeploys). Run it by hand from the Actions tab with "Run workflow".

| Restaurant | Source the script reads |
|---|---|
| Burger King | burgerking.ie's public menu CMS (Sanity, `prod_bk_ie`), only items on the live "BK Menu" |
| KFC | the table embedded in https://www.kfc.ie/nutrition-allergens (no fibre published, shown as "–") |
| Leon | leon.co's public menu CMS (Sanity), only items linked from a current menu |
| Nando's | https://www.nandos.ie/food/menu/ page data (drinks left out) |
| Supermac's | the tables on https://supermacs.ie/nutritional-information/ |
| Five Guys | the EU/Ireland nutrition PDF linked from https://www.fiveguys.co.uk/nutritional-allergy-information/; burgers are built from its parts (bun, patties, cheese, bacon), toppings left out |
| Domino's | the two nutrition PDFs on https://corporate.dominos.ie/about-us/our-food/allergens-and-nutrition; pizzas per slice (Medium and Large, classic and thin & crispy, standard mozzarella), gluten-free and Cheeky Little pizzas, sides and desserts |

PDFs are read with `pdftotext -layout` (poppler-utils, installed by the workflow).

Rules (`scripts/menus/update.mjs`):

- If a chain's fetch fails or returns fewer than 5 usable items, its old items are kept and the run summary shows ❌.
- Items under 10 kcal (water, diet drinks) are left out, and so is any item whose protein, carbs and fat don't roughly add up to its calories (bad data on the source).
- `allergens` come from the chain's own data: Burger King, Leon (Sanity CMS), KFC, Nando's (menu data), Domino's and Five Guys (allergen matrix in their PDFs, read by word position in `scripts/menus/matrix.mjs`; Domino's pizzas = toppings + crust; Five Guys burgers = their parts). Supermac's from its allergen guide PDF (linked from its food page), matched to each nutrition item by hand in `ALLERGEN_ROWS`. Items a chain's data doesn't cover stay unknown (`{}`).
- Every run writes a results table to the workflow's summary page.

Test locally with `node scripts/menus/update.mjs --dry-run` (or `--only=KFC`).

### Left out on purpose

The site only lists restaurants whose data the nightly run can read reliably. These were dropped in 1.8.0:

| Restaurant | Why |
|---|---|
| McDonald's | bot protection (Akamai) blocks scripts |
| Pret a Manger | Pret Ireland publishes no macros |
| Shake Shack | refuses GitHub's servers (403) |
| Subway | doesn't answer GitHub's servers |

---

## Adding a new restaurant

1. Check the restaurant's official nutrition page can be read from GitHub Actions every night
2. Add a fetcher in `scripts/menus/sources/` (export `chain`, `source`, `fetchItems()`) and list it in `SOURCES` in `scripts/menus/update.mjs`
3. Add the restaurant to the table above in this README
4. Bump the version in `version.js` (minor bump for new restaurant, patch for data corrections)

---

## Versioning

Version is set in `version.js` and displayed in the footer of both pages.

| Change | Version bump |
|---|---|
| Data correction / bug fix | Patch (`1.x.x → 1.x.(x+1)`) |
| New restaurant / new feature | Minor (`1.x.x → 1.(x+1).0`) |
| Major redesign | Major (`1.x.x → 2.0.0`) |

---

## Project structure

```
macro-menu-matcher/
├── index.html          # The page
├── style.css           # Shared styles
├── data.js             # All menu data
├── filters.js          # Filter rules (no page code, testable in Node)
├── app.js              # Restaurant picker, Add filter, results
├── version.js          # Version string
├── .github/workflows/update-menus.yml  # nightly menu update
└── scripts/
    ├── menus/update.mjs          # nightly updater (fetch, check, rewrite data.js)
    └── menus/sources/*.mjs       # one fetcher per chain
```
