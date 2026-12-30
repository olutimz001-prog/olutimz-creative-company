import { setCurrency } from "@/lib/actions";
import type { Currency } from "@/lib/currency";

const NAMES = { NGN: "Naira", USD: "Dollars" };

export function CurrencySwitch({ currency }: { currency: Currency }) {
  return (
    <form className="filter currency" role="group" aria-label="Show prices in">
      {(["NGN", "USD"] as const).map((c) => (
        <button key={c} formAction={setCurrency.bind(null, c)} aria-pressed={c === currency}>{NAMES[c]}</button>
      ))}
    </form>
  );
}
