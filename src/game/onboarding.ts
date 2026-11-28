// ═══════════════════════════════════════════════════════════
// LE FUNAMBULE - Onboarding & Tutorial System
// ═══════════════════════════════════════════════════════════

export type OnboardingStep =
  | "welcome"
  | "controls"
  | "wind"
  | "objects"
  | "tilt"
  | "ready";

export interface OnboardingState {
  active: boolean;
  currentStep: OnboardingStep;
  stepTimer: number;        // ms since step started
  completed: boolean;
  showHint: boolean;
  hintTimer: number;        // ms
}

export function createOnboardingState(): OnboardingState {
  return {
    active: true,
    currentStep: "welcome",
    stepTimer: 0,
    completed: false,
    showHint: true,
    hintTimer: 0,
  };
}

export function updateOnboarding(
  onboard: OnboardingState,
  dt: number
): OnboardingState {
  if (onboard.completed) return onboard;

  const next = { ...onboard };
  next.stepTimer += dt;
  next.hintTimer += dt;

  // Auto-advance steps based on time
  const stepDuration = 4500; // ms per step

  switch (next.currentStep) {
    case "welcome":
      if (next.stepTimer > stepDuration) {
        next.currentStep = "controls";
        next.stepTimer = 0;
      }
      break;

    case "controls":
      // Show for 6 seconds to let player try
      if (next.stepTimer > 6000) {
        next.currentStep = "wind";
        next.stepTimer = 0;
      }
      break;

    case "wind":
      if (next.stepTimer > stepDuration) {
        next.currentStep = "objects";
        next.stepTimer = 0;
      }
      break;

    case "objects":
      if (next.stepTimer > stepDuration) {
        next.currentStep = "tilt";
        next.stepTimer = 0;
      }
      break;

    case "tilt":
      if (next.stepTimer > stepDuration) {
        next.currentStep = "ready";
        next.stepTimer = 0;
      }
      break;

    case "ready":
      if (next.stepTimer > 3000) {
        next.completed = true;
        next.active = false;
      }
      break;
  }

  // Pulse hint visibility
  next.showHint = Math.sin(next.hintTimer * 0.003) > 0;

  return next;
}

export function getStepMessage(step: OnboardingStep): {
  title: string;
  text: string;
  icon: string;
} {
  switch (step) {
    case "welcome":
      return {
        title: "Bienvenue !",
        text: "Vous êtes un funambule. Gardez l'équilibre sur le fil !",
        icon: "🎪",
      };

    case "controls":
      return {
        title: "Contrôles",
        text: "Flèches ⬅ ➡ ou touchez l'écran à gauche/droite pour contrebalancer",
        icon: "⌨️",
      };

    case "wind":
      return {
        title: "Le vent",
        text: "💨 Le vent dévie les objets - regardez l'indicateur en haut",
        icon: "💨",
      };

    case "objects":
      return {
        title: "Objets qui tombent",
        text: "⚫ Cercles/carrés = légers • 🏋️ Poids = lourds • ☠️ Bombes = explosifs !",
        icon: "🎯",
      };

    case "tilt":
      return {
        title: "Équilibre",
        text: "📊 Barre de tilt en haut : restez dans le vert, évitez le rouge !",
        icon: "⚖️",
      };

    case "ready":
      return {
        title: "C'est parti !",
        text: "Bonne chance, funambule !",
        icon: "🌟",
      };
  }
}
