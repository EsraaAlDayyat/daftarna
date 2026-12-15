// The name of an order or an outing, editable by anyone in it. It starts as the day and date
// ("طلب الثلاثاء 15/12"), so two orders on one day can be told apart; a restaurant's name is optional.
import { useState } from "react";

import { Field } from "./ui";
import { useApp } from "@/session/AppData";

/** Saves when the field loses focus. Emptying it keeps the old name. */
export function OrderName({ orderId, value, label, hint, placeholder }: { orderId: string; value: string; label: string; hint?: string; placeholder: string }) {
  const { t, backend, toast } = useApp();
  const [draft, setDraft] = useState<string | null>(null);
  async function save() {
    if (draft === null) return;
    const v = draft.trim().slice(0, 60);
    setDraft(null);
    if (!v || v === value) return;
    try { await backend.renameOrder(orderId, v); } catch { toast(t.tryAgain); }
  }
  return (
    <Field label={label} hint={hint} value={draft ?? value} onChangeText={setDraft} onBlur={() => void save()}
      onSubmitEditing={() => void save()} placeholder={placeholder} maxLength={60} />
  );
}
