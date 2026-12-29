import { hardwareUnits, type InvoiceItem } from "../types";
import { formatMoney, type calculateInvoiceTotals, type InvoiceCurrency } from "../utils/invoicePricing";

interface Props {
  item: InvoiceItem;
  currency: InvoiceCurrency;
  onChange: (field: keyof InvoiceItem, value: number | string | undefined) => void;
}

const input = "mt-1 block w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-normal text-slate-800 focus:border-teal-500";

export function HardwareFields({ item, currency, onChange }: Props) {
  return (
    <div className="grid grid-cols-2 gap-2 text-[11px] font-medium text-slate-600">
      <label>
        Quantity
        <input type="number" min="1" step="1" required className={input}
          value={item.quantity ?? ""}
          onChange={e => onChange("quantity", e.target.value ? e.target.valueAsNumber : undefined)} />
      </label>
      <label>
        Unit type
        <select className={input} value={item.unitType} onChange={e => onChange("unitType", e.target.value)}>
          {hardwareUnits.map(unit => <option key={unit}>{unit}</option>)}
        </select>
      </label>
      <label className="col-span-2">
        Unit price ({currency})
        <input type="number" min="0" step={currency === "USD" ? "0.01" : "1"} required
          placeholder="0" className={input} value={item.unitPrice ?? ""}
          onChange={e => onChange("unitPrice", e.target.value ? e.target.valueAsNumber : undefined)} />
      </label>
      <label className="col-span-2">
        Warranty period (optional)
        <input className={input} placeholder="e.g. 12 months" value={item.warranty ?? ""}
          onChange={e => onChange("warranty", e.target.value)} />
      </label>
      <label className="col-span-2">
        Serial numbers (optional)
        <input className={input} placeholder="Separate multiple numbers with commas" value={item.serialNumber ?? ""}
          onChange={e => onChange("serialNumber", e.target.value)} />
      </label>
    </div>
  );
}

export function HardwareNotes({ item }: { item: InvoiceItem }) {
  return (
    <div style={{ fontSize: "11px", color: "#475569", overflowWrap: "anywhere" }}>
      {item.warranty?.trim() && <div>Warranty: {item.warranty}</div>}
      {item.serialNumber?.trim() && <div>Serial: {item.serialNumber}</div>}
    </div>
  );
}

interface HardwareTotalsProps {
  currency: InvoiceCurrency;
  exchangeRate: number;
  charges?: { name: string; amount: number }[];
  totals: ReturnType<typeof calculateInvoiceTotals>;
  discountLabel: string;
}

export function HardwareTotals({ currency, exchangeRate, charges, totals, discountLabel }: HardwareTotalsProps) {
  const row = { display: "flex", justifyContent: "space-between", gap: 12, padding: "6px 0" };
  return (
    <div data-pdf-block style={{ marginTop: 20, fontSize: 12, overflowWrap: "anywhere" }}>
      <div style={row}><span>Subtotal</span><span>{formatMoney(totals.subtotal, currency)}</span></div>
      {totals.discountAmount > 0 && (
        <div style={row}>
          <span>Discount {discountLabel}</span>
          <span>−{formatMoney(totals.discountAmount, currency)}</span>
        </div>
      )}
      {totals.platformFee > 0 && (
        <div style={row}><span>Platform fee</span><span>{formatMoney(totals.platformFee, currency)}</span></div>
      )}
      {charges?.map((charge, i) => (
        <div key={i} style={row}>
          <span>{charge.name || "Additional charge"}</span>
          <span>{formatMoney(charge.amount, currency)}</span>
        </div>
      ))}
      <div style={{ ...row, fontSize: 14, fontWeight: 800, borderBlock: "2px solid #1e293b" }}>
        <span>GRAND TOTAL</span><span>{formatMoney(totals.grandTotal, currency)}</span>
      </div>
      {currency === "USD" && exchangeRate > 0 && (
        <div style={row}>
          <span>1 USD = {exchangeRate.toLocaleString()} MMK</span>
          <strong>{formatMoney(totals.grandTotal * exchangeRate, "MMK")}</strong>
        </div>
      )}
    </div>
  );
}
