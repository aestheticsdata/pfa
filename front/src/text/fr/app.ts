const app = {
  about: {
    title: "À propos",
    subtitle: "Personal Finance Assistant",
    legal: {
      host: "Site hébergé chez OVH SAS",
      address: "Siège social : 2 rue Kellermann — 59100 Roubaix — France",
      ape: "Code APE 2620Z",
      vat: "N° TVA : FR 22 424 761 419",
    },
    accessibilityLink: "Déclaration d’accessibilité",
  },
  accessibility: {
    title: "Accessibilité",
    sections: {
      target: {
        heading: "Objectif",
        body: "Rendre l’application utilisable au lecteur d’écran et au clavier seul, au niveau AA des WCAG 2.2.",
      },
      exception: {
        heading: "Exception connue",
        body: "Le contraste des couleurs n’est pas couvert : le thème sombre de l’application reste inchangé.",
      },
      testing: {
        heading: "Méthode de test",
        body: "Contrôles automatiques axe dans les tests unitaires, puis parcours manuels au clavier et avec VoiceOver.",
      },
      contact: {
        heading: "Contact",
        body: "Pour signaler un obstacle d’accessibilité, passer par le site 1991computer.com.",
      },
    },
    backToAbout: "Retour à la page À propos",
  },
};

export default app;
