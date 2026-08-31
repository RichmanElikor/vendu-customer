export type Category = {
  id: string;
  name: string;
  emoji: string; // placeholder until we have real category images
};

export const PLACEHOLDER_CATEGORIES: Category[] = [
  { id: "protein", name: "Protein", emoji: "🥩" },
  { id: "chicken", name: "Chicken", emoji: "🍗" },
  { id: "vegetables", name: "Vegetables", emoji: "🥬" },
  { id: "fruits", name: "Fruits", emoji: "🍌" },
  { id: "eggs", name: "Eggs", emoji: "🥚" },
  { id: "rice", name: "Rice", emoji: "🍚" },
  { id: "beans", name: "Beans", emoji: "🫘" },
  { id: "garri", name: "Garri", emoji: "🥣" },
  { id: "yam", name: "Yam", emoji: "🍠" },
];