export const HOUSE_SUPPLY = 32;
export const HOTEL_SUPPLY = 12;
export const JAIL_FINE = 50;
export const UNMORTGAGE_INTEREST = 0.1;

export function mortgageValue(price: number): number {
  return Math.floor(price / 2);
}

export function unmortgageCost(price: number): number {
  return Math.ceil(mortgageValue(price) * (1 + UNMORTGAGE_INTEREST));
}

export function mortgageAssumeInterest(price: number): number {
  return Math.ceil(mortgageValue(price) * UNMORTGAGE_INTEREST);
}

export function railroadRent(ownedCount: number): number {
  return ownedCount < 1 ? 0 : 25 * 2 ** (ownedCount - 1);
}
