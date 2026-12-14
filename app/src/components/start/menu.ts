export interface MenuItem {
  id: string;
  label: string;
  hint?: string;
}

/** Where the cursor goes for a key: up/down wrap, Home/End jump; anything else leaves it. */
export function menuMove(index: number, key: string, count: number): number {
  if (count <= 0) return 0;
  switch (key) {
    case "ArrowDown":
    case "s":
    case "j":
      return (index + 1) % count;
    case "ArrowUp":
    case "w":
    case "k":
      return (index - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return Math.min(Math.max(0, index), count - 1);
  }
}

export const isSelectKey = (key: string) => key === "Enter" || key === " ";
