"use client";

import { Icon } from "@/components/ui/icons";

export const THEME_KEY = "edulink.theme";

/** Script exécuté avant le premier rendu : applique le thème choisi sans clignotement. */
export const themeInitScript = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch(e){}`;

export function ThemeToggle() {
  // Aucun état React : les icônes sont pilotées en CSS (.only-light / .only-dark).
  const toggle = () => {
    const root = document.documentElement;
    const current =
      root.dataset.theme ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = current === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // Stockage indisponible : le choix vaut pour la page en cours.
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Basculer entre thème clair et thème sombre"
      className="flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
    >
      <span className="only-light inline-flex">
        <Icon name="moon" size={20} />
      </span>
      <span className="only-dark">
        <Icon name="sun" size={20} />
      </span>
    </button>
  );
}
