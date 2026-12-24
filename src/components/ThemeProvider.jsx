import React, { createContext, useContext, useEffect, useState } from "react";

const ThemeContext = createContext({
  theme: "light",
  setTheme: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children, defaultTheme = "light", storageKey = "csat-ui-theme" }) {
  const [theme, setThemeState] = useState(() => {
    try {
      // Check localStorage
      const stored = localStorage.getItem(storageKey);
      if (stored) return stored;

      // Check system preference
      if (window.matchMedia("(prefers-color-scheme: dark)").matches) return "dark";

      return defaultTheme;
    } catch (e) {
      console.error('ThemeProvider: Error initializing theme:', e);
      return defaultTheme;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    // Always ensure 'light' class is set first
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    localStorage.setItem(storageKey, theme);
    console.log("Theme set to:", theme);
  }, [theme, storageKey]);

  const setTheme = (t) => setThemeState(t);
  const toggleTheme = () => setThemeState((prev) => (prev === "dark" ? "light" : "dark"));

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return context;
};
