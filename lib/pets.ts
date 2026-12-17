export const animals: Record<string, string> = {
  Dog: "🐶", Cat: "🐱", Rabbit: "🐰", Bird: "🐦", Fish: "🐠", Hamster: "🐹",
  "Guinea pig": "🐹", Turtle: "🐢", Reptile: "🦎", Other: "🐾",
};

export function petIcon(species: string) {
  return animals[species] ?? "🐾";
}
