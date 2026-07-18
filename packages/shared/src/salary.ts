import { GO_SALARY } from "./constants";

/** Max total raise as percent of base PAYDAY salary (50% → $300). */
export const MAX_SALARY_RAISE_PERCENT = 50;

export interface SalaryOffer {
  /** Displayed success chance (rounded). */
  chanceLabel: string;
  /** Raise added to salaryRaisePercent on success (percent of base). Unique key. */
  raisePercent: number;
  /** Succeed when 2d6 total >= this (higher = harder). */
  minDiceTotal: number;
}

/**
 * Higher roll = harder negotiation.
 * 2d6 thresholds approximate the displayed chances:
 * ≥7 ~58%→60%, ≥8 ~42%→40%, ≥9 ~28%→30%, ≥10 ~17%→15%, ≥11 ~8%→10%.
 */
export const SALARY_OFFERS: readonly SalaryOffer[] = [
  { chanceLabel: "60%", raisePercent: 5, minDiceTotal: 7 },
  { chanceLabel: "40%", raisePercent: 10, minDiceTotal: 8 },
  { chanceLabel: "30%", raisePercent: 15, minDiceTotal: 9 },
  { chanceLabel: "15%", raisePercent: 20, minDiceTotal: 10 },
  { chanceLabel: "10%", raisePercent: 25, minDiceTotal: 11 },
] as const;

export function getSalaryOffer(
  raisePercent: number,
): SalaryOffer | undefined {
  return SALARY_OFFERS.find((offer) => offer.raisePercent === raisePercent);
}

/** Additive on base: 200 × (1 + sumRaises/100). */
export function paydaySalary(salaryRaisePercent: number): number {
  const clamped = Math.max(
    0,
    Math.min(MAX_SALARY_RAISE_PERCENT, salaryRaisePercent),
  );
  return Math.round((GO_SALARY * (100 + clamped)) / 100);
}

export function remainingSalaryRaiseRoom(salaryRaisePercent: number): number {
  return Math.max(0, MAX_SALARY_RAISE_PERCENT - salaryRaisePercent);
}

/** Offers that still fit under the 50% cap. */
export function availableSalaryOffers(
  salaryRaisePercent: number,
): SalaryOffer[] {
  const room = remainingSalaryRaiseRoom(salaryRaisePercent);
  return SALARY_OFFERS.filter((offer) => offer.raisePercent <= room);
}

export function negotiationSucceeded(
  dice: [number, number],
  minDiceTotal: number,
): boolean {
  return dice[0] + dice[1] >= minDiceTotal;
}
