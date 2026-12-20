/** Routes that get a `<title>` and an `h1` — keys of `layout.titles` in `@text`. */
export const PAGE = {
  dashboard: "dashboard",
  spendings: "spendings",
  exceptionals: "exceptionals",
  categories: "categories",
  statistics: "statistics",
  prices: "prices",
  login: "login",
  signup: "signup",
  forgotPassword: "forgotPassword",
  about: "about",
  accessibility: "accessibility",
} as const;

/** Target of the skip link: the `main` landmark of both layouts. */
export const MAIN_CONTENT_ID = "main-content";
