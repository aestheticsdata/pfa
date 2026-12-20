// Locale dictionaries (COS-155). The FR tree is the source of truth for the
// shape; every EN module is typed `typeof <fr module>`, so a missing key or a
// diverging interpolation signature is a type error. Consumers never import
// zone modules directly — they go through `useTranslations("<zone>")`.

import enAdmin from "@text/en/admin";
import enAdminActivity from "@text/en/adminActivity";
import enApp from "@text/en/app";
import enCategories from "@text/en/categories";
import enChartSummary from "@text/en/chartSummary";
import enCommon from "@text/en/common";
import enDashboard from "@text/en/dashboard";
import enDemo from "@text/en/demo";
import enExceptionals from "@text/en/exceptionals";
import enLayout from "@text/en/layout";
import enLogin from "@text/en/login";
import enNavBar from "@text/en/navBar";
import enPrices from "@text/en/prices";
import enSpendingSearch from "@text/en/spendingSearch";
import enSpendings from "@text/en/spendings";
import enStatistics from "@text/en/statistics";
import frAdmin from "@text/fr/admin";
import frAdminActivity from "@text/fr/adminActivity";
import frApp from "@text/fr/app";
import frCategories from "@text/fr/categories";
import frChartSummary from "@text/fr/chartSummary";
import frCommon from "@text/fr/common";
import frDashboard from "@text/fr/dashboard";
import frDemo from "@text/fr/demo";
import frExceptionals from "@text/fr/exceptionals";
import frLayout from "@text/fr/layout";
import frLogin from "@text/fr/login";
import frNavBar from "@text/fr/navBar";
import frPrices from "@text/fr/prices";
import frSpendingSearch from "@text/fr/spendingSearch";
import frSpendings from "@text/fr/spendings";
import frStatistics from "@text/fr/statistics";

import type { LangKeys } from "@i18n/interfaces/localesTypes";
import type { Dictionary } from "@text/interfaces/textTypes";

export const fr = {
  admin: frAdmin,
  adminActivity: frAdminActivity,
  app: frApp,
  categories: frCategories,
  chartSummary: frChartSummary,
  common: frCommon,
  dashboard: frDashboard,
  demo: frDemo,
  exceptionals: frExceptionals,
  layout: frLayout,
  login: frLogin,
  navBar: frNavBar,
  prices: frPrices,
  spendingSearch: frSpendingSearch,
  spendings: frSpendings,
  statistics: frStatistics,
};

export const dictionaries: Record<LangKeys, Dictionary> = {
  fr,
  en: {
    admin: enAdmin,
    adminActivity: enAdminActivity,
    app: enApp,
    categories: enCategories,
    chartSummary: enChartSummary,
    common: enCommon,
    dashboard: enDashboard,
    demo: enDemo,
    exceptionals: enExceptionals,
    layout: enLayout,
    login: enLogin,
    navBar: enNavBar,
    prices: enPrices,
    spendingSearch: enSpendingSearch,
    spendings: enSpendings,
    statistics: enStatistics,
  },
};
