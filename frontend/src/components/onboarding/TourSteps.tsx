import type { TourStep } from "./OnboardingTour";

export const dashboardTourSteps: TourStep[] = [
  {
    target: '[data-tour="env-switcher"]',
    title: "Sandbox vs Live",
    description:
      "You're in Sandbox by default — test payments safely with no real money. Live mode unlocks once your business is verified.",
  },
  {
    target: '[data-tour="nav-dashboard"]',
    title: "Your dashboard",
    description:
      "A real-time snapshot of your transactions, revenue, and account activity.",
  },
  {
    target: '[data-tour="nav-payment-link"]',
    title: "Create payment links",
    description:
      "Generate a shareable one-time payment link and recurring payments in seconds, no code required.",
  },
  {
    target: '[data-tour="nav-subscriptions"]',
    title: "Manage Subscriptions",
    description: "Manage your subscription plans.",
  },
  {
    target: '[data-tour="nav-transactions"]',
    title: "Track every transaction",
    description:
      "See the full history and status of every payment your business receives.",
  },
];
