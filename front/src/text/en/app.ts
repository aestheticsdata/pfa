import type frApp from "@text/fr/app";

const app: typeof frApp = {
  about: {
    title: "About",
    subtitle: "Personal Finance Assistant",
    legal: {
      host: "Website hosted by OVH SAS",
      address: "Registered office: 2 rue Kellermann — 59100 Roubaix — France",
      ape: "APE code 2620Z",
      vat: "VAT no.: FR 22 424 761 419",
    },
    accessibilityLink: "Accessibility statement",
  },
  accessibility: {
    title: "Accessibility",
    sections: {
      target: {
        heading: "Target",
        body: "Make the application usable with a screen reader and with the keyboard alone, to WCAG 2.2 level AA.",
      },
      exception: {
        heading: "Known exception",
        body: "Colour contrast is not covered: the application’s dark theme stays unchanged.",
      },
      testing: {
        heading: "How it is tested",
        body: "Automated axe checks in the unit tests, then manual walkthroughs with the keyboard and with VoiceOver.",
      },
      contact: {
        heading: "Contact",
        body: "To report an accessibility barrier, get in touch through the 1991computer.com website.",
      },
    },
    backToAbout: "Back to the About page",
  },
};

export default app;
