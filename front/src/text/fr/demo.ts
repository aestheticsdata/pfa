// The visitor's side of a recruiter demo (PFA-337): the sign-in by link and the banner.
const demo = {
  signingIn: "Connexion au compte de démo…",
  invalidTitle: "Lien de démo invalide",
  invalidBody: "Ce lien n'existe pas ou son compte a été supprimé.",
  tooManyAttempts: "Trop de tentatives. Réessayer dans quelques minutes.",
  genericError: "La connexion a échoué. Réessayer plus tard.",
  toLogin: "Aller à la connexion",
  banner: {
    title: "Compte de démo",
    deletesOn: "— données supprimées le",
    left: (duration: string) => `${duration} restants`,
    pending: "— données d'exemple, supprimées à la fin de la démo",
  },
};

export default demo;
