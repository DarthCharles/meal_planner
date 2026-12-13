export const ticketProducts = [
  "tomatoes",
  "tortillas",
  "cilantro",
  "onions",
  "avocados",
  "limes",
  "beans",
  "rice",
  "cheese",
] as const;

export function pickTicketProducts(random = Math.random) {
  const remaining = [...ticketProducts];

  return Array.from({ length: 3 }, () => {
    const index = Math.floor(random() * remaining.length);
    return remaining.splice(index, 1)[0];
  });
}
