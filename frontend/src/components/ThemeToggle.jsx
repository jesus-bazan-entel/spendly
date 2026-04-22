import { useEffect, useState } from "react";
import { Button } from "./ui/button";
import { Moon, Sun } from "lucide-react";

const KEY = "spendly-theme";

export default function ThemeToggle() {
  const [theme, setTheme] = useState(
    () => (typeof window !== "undefined" && localStorage.getItem(KEY)) || "light"
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
    localStorage.setItem(KEY, theme);
  }, [theme]);

  const toggle = () => setTheme((t) => (t === "dark" ? "light" : "dark"));

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={toggle}
      data-testid="theme-toggle"
      aria-label="Alternar tema"
    >
      {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </Button>
  );
}
