export const fuelReserveLimit = 60;
export function transferFuel(
  capacity: number,
  tankPercent: number,
  reserve: number,
  canisters: number,
) {
  const full = Math.min(100, Math.max(0, tankPercent)),
    stock = Math.min(fuelReserveLimit, Math.max(0, reserve));
  const missing = ((100 - full) * capacity) / 100;
  const fromStock = Math.min(missing, stock);
  let available = stock - fromStock;
  let amount = fromStock,
    open = 0;
  if (missing - fromStock >= 0.05 && canisters > 0) {
    // Preserve the reserve source's established half-tank equivalence,
    // but keep any unused part of the opened container in measured liters.
    const sealed = capacity * 0.5;
    const used = Math.min(missing - fromStock, sealed);
    amount += used;
    available += sealed - used;
    open = 1;
  }
  if (amount < 0.05)
    return { amount: 0, tankPercent: full, reserve: stock, canisters };
  return {
    amount,
    tankPercent: Math.min(100, full + (amount / capacity) * 100),
    reserve: available,
    canisters: canisters - open,
  };
}
