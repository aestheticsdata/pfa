// Page structure for assistive tech (PFA-323): skip link, landmark labels and
// the per-route titles. `titles` also feeds each route's `<title>` through
// Next metadata — server-side, so always the French values.
const layout = {
  siteName: "PFA",
  skipLink: "Aller au contenu principal",
  mainNav: "Navigation principale",
  authNav: "Navigation du compte",
  titles: {
    dashboard: "Dashboard",
    spendings: "Dépenses",
    exceptionals: "Dépenses exceptionnelles",
    categories: "Catégories",
    statistics: "Statistiques",
    prices: "Prix",
    admin: "Administration",
    adminNotifications: "Notifications",
    adminActivity: "Activité d'un compte de démo",
    login: "Connexion",
    signup: "Création de compte",
    forgotPassword: "Mot de passe oublié",
    about: "À propos",
    accessibility: "Accessibilité",
    demo: "Démo",
  },
};

export default layout;
