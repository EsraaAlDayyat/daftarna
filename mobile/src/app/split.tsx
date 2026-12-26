// Split a bill: items and prices, who was there, who had what, then each person's share.
// The items come from a photo of the bill (camera, or a saved picture such as a screenshot) or are
// typed. When typed for an order, each person's line starts as their item.
import { balanceAfter } from "@daftarna/core/friends";
import type { NewTxn, Txn } from "@daftarna/core/ledger";
import { eatersFromReceipt, readerIds } from "@daftarna/core/match";
import { num } from "@daftarna/core/locale";
import { waTxnMessage } from "@daftarna/core/messages";
import { filsToInput, jod, parseJod, type Fils } from "@daftarna/core/money";
import { isLocalId, normalizePhone, type Phone } from "@daftarna/core/phone";
import { normalizeReceipt } from "@daftarna/core/receipt";
import { billTotal, extraKindOf, splitBill, validateSplit, type BillExtras, type BillItem } from "@daftarna/core/split";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { getBillPhoto, type PhotoSource } from "@/screens/billPhoto";
import { SendRow } from "@/screens/SendRow";
import { Avatar, Button, Chip, ErrorText, Field, Icon, more, Row, Screen, styles as ui } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors, startAlign } from "@/theme";

type Step = "source" | "reading" | "items" | "people" | "assign" | "summary" | "done";
interface EditItem { id: string; name: string; qty: number; price: string }
type ExtrasStr = Record<keyof BillExtras, string>;
const STEPS: Step[] = ["items", "people", "assign", "summary"];

let seq = 0;
const newId = () => `i${Date.now().toString(36)}${(seq++).toString(36)}`;

export default function Split() {
  const params = useLocalSearchParams<{ groupId?: string; orderId?: string }>();
  const { t, backend, me, myName, friends, toast, txns, groups, orders, registered } = useApp();
  const order = orders.find((o) => o.id === params.orderId);
  const group = groups.find((g) => g.id === (params.groupId ?? order?.groupId));
  // People who wrote something in the order
  const orderPeople = order ? order.parties.filter((p) => order.lines[p]?.trim()) : [];
  const EXTRA_LABELS: Record<keyof BillExtras, string> = { tax: t.tax, service: t.service, delivery: t.delivery, discount: t.discount };

  // From an order: one item per person's line, already marked as theirs
  const [start] = useState(() => {
    const items: EditItem[] = order ? orderPeople.map((p) => ({ id: newId(), name: order.lines[p].trim().slice(0, 60), qty: 1, price: "" })) : [];
    const eaters: Record<string, Phone[]> = Object.fromEntries(items.map((it, i) => [it.id, [orderPeople[i]]]));
    return { items: items.length ? items : [{ id: newId(), name: "", qty: 1, price: "" }], eaters };
  });
  const [step, setStep] = useState<Step>("source");
  const [restaurant, setRestaurant] = useState("");
  const [items, setItems] = useState<EditItem[]>(start.items);
  const [extras, setExtras] = useState<ExtrasStr>({ tax: "", service: "", delivery: "", discount: "" });
  const [printedTotal, setPrintedTotal] = useState<Fils>(0);
  const [readNote, setReadNote] = useState("");
  const [fromPhoto, setFromPhoto] = useState(false);
  const [present, setPresent] = useState<Phone[]>(() =>
    order ? [me, ...orderPeople.filter((p) => p !== me)]
      : group ? [me, ...group.members.filter((p) => p !== me)] : [me]);
  const [extraPeople, setExtraPeople] = useState<{ phone: Phone; name: string }[]>([]);
  const [eaters, setEaters] = useState<Record<string, Phone[]>>(start.eaters);
  const [payer, setPayer] = useState<Phone>(me);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [made, setMade] = useState<Txn[]>([]);
  const [showMissing, setShowMissing] = useState(false);
  const reads = useRef(0); // which photo reading is the current one
  const [np, setNp] = useState({ name: "", phone: "", open: false, err: "" });

  const nameOf = (p: Phone) => p === me ? t.meNamed(myName)
    : friends.find((f) => f.phone === p)?.name ?? group?.names[p] ?? extraPeople.find((x) => x.phone === p)?.name ?? p;
  const shortName = (p: Phone) => (p === me ? t.me : nameOf(p));

  const billItems: BillItem[] = useMemo(() => items.map((i) => ({ id: i.id, name: i.name.trim() || t.theItem, qty: i.qty, price: parseJod(i.price) ?? -1 })), [items, t]);
  const billExtras: BillExtras = useMemo(() => ({
    tax: parseJod(extras.tax) ?? 0, service: parseJod(extras.service) ?? 0,
    delivery: parseJod(extras.delivery) ?? 0, discount: parseJod(extras.discount) ?? 0,
  }), [extras]);
  const validItems = billItems.filter((i) => i.price > 0);
  const subtotal = validItems.reduce((s, i) => s + i.price, 0);
  const total = billTotal(validItems, billExtras);

  // ---- Items ----
  const updItem = (id: string, patch: Partial<EditItem>) => setItems((it) => it.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const addItem = () => setItems((it) => [...it, { id: newId(), name: "", qty: 1, price: "" }]);
  const pct = (k: "tax" | "service", p: number) => {
    const base = k === "tax" ? subtotal + billExtras.service : subtotal;
    setExtras((e) => ({ ...e, [k]: filsToInput(Math.round((base * p) / 100)) }));
  };
  function itemsNext() {
    // "ضريبة" or "خدمة" typed as an item belongs to everyone, so move it to the extras
    const asExtra = items.filter((i) => extraKindOf(i.name) && (parseJod(i.price) ?? 0) > 0);
    if (asExtra.length && items.length > asExtra.length) {
      const ex = { ...extras };
      for (const i of asExtra) {
        const k = extraKindOf(i.name)!;
        ex[k] = filsToInput((parseJod(ex[k]) ?? 0) + (parseJod(i.price) ?? 0));
      }
      setExtras(ex);
      setItems((it) => it.filter((i) => !asExtra.includes(i)));
      setErr("");
      toast(t.movedToExtras);
      return; // let them see it, then press next again
    }
    const bad = items.filter((i) => (i.name.trim() || i.price.trim()) && !((parseJod(i.price) ?? 0) > 0));
    if (!validItems.length) { setErr(t.needOneItem); return; }
    if (bad.length) { setErr(t.badPrice); return; }
    if (total < 0) { setErr(t.discountTooBig); return; }
    setItems((it) => it.filter((i) => (parseJod(i.price) ?? 0) > 0));
    setErr(""); setStep("people");
  }

  // ---- Bill photo ----
  async function readPhoto(from: PhotoSource) {
    setErr("");
    let run = reads.current;
    let photo;
    // From here "back" moves reads.current on, which drops the photo at any point below
    const onPicked = () => { run = ++reads.current; setErr(""); setStep("reading"); };
    try { photo = await getBillPhoto(from, onPicked); }
    catch {
      if (run === reads.current) { setStep("source"); setErr(t.photoFailed); }
      return;
    }
    if (run !== reads.current) return;
    if (photo === "denied") { setErr(t.cameraDenied); return; }
    if (!photo) return; // closed the camera or the gallery
    try {
      // With an order, tell the reader who wanted what (short ids instead of phone numbers)
      const ids = readerIds(orderPeople);
      const sent = order ? orderPeople.map((p, i) => ({ id: ids[i], text: order.lines[p] })) : [];
      const raw = await backend.readReceipt(photo, sent.length ? sent : undefined);
      if (run !== reads.current) return;
      const r = normalizeReceipt(raw, newId, ids);
      if (!raw.readable || !r.items.length) { readFailed(); return; }
      const who = order ? eatersFromReceipt(r, orderPeople, order.lines) : {};
      const matched = Object.values(who).some((w) => w.length > 0);
      const ex = (f: Fils) => (f ? filsToInput(f) : "");
      setEaters(who);
      setRestaurant(r.restaurant);
      setItems(r.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty, price: filsToInput(i.price) })));
      setExtras({ tax: ex(r.extras.tax), service: ex(r.extras.service), delivery: ex(r.extras.delivery), discount: ex(r.extras.discount) });
      setPrintedTotal(r.printedTotal);
      setFromPhoto(true);
      setReadNote(matched ? t.matchedNote : backend.mode === "demo" ? t.demoReadNote : t.readNote);
      setStep("items");
    } catch {
      if (run === reads.current) readFailed();
    }
  }
  function readFailed() {
    // Don't leave an earlier photo's bill under "couldn't read it"; typed items stay
    if (fromPhoto) {
      setItems(start.items);
      setEaters(start.eaters);
      setRestaurant("");
      setExtras({ tax: "", service: "", delivery: "", discount: "" });
      setPrintedTotal(0);
      setFromPhoto(false);
    }
    startManual(t.readFailed);
  }
  function startManual(note = "") {
    setErr("");
    setReadNote(note);
    setStep("items");
  }

  // ---- Who was there ----
  const togglePresent = (p: Phone) => {
    if (p === me && payer === me && present.length === 1) return;
    setPresent((s) => (s.includes(p) ? s.filter((x) => x !== p) : [...s, p]));
  };
  async function addNewPerson() {
    const p = normalizePhone(np.phone);
    if (!np.name.trim() || !p) { setNp({ ...np, err: t.nameAndPhone }); return; }
    if (p === me) { setNp({ ...np, err: t.thatsYou }); return; }
    try { await backend.saveContact({ phone: p, name: np.name.trim() }); } catch { /* not fatal; continue */ }
    setExtraPeople((x) => [...x, { phone: p, name: np.name.trim() }]);
    setPresent((s) => (s.includes(p) ? s : [...s, p]));
    setNp({ name: "", phone: "", open: false, err: "" });
  }
  function peopleNext() {
    if (present.length < 2) { setErr(t.pickOneMore); return; }
    setErr("");
    setEaters((e) => Object.fromEntries(items.map((i) => [i.id, (e[i.id] ?? []).filter((p) => present.includes(p))])));
    if (!present.includes(payer)) setPayer(me);
    setStep("assign");
  }

  // ---- Who had what ----
  const toggleEater = (itemId: string, p: Phone) => setEaters((e) => {
    const cur = e[itemId] ?? [];
    return { ...e, [itemId]: cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p] };
  });
  const setAll = (itemId: string) => setEaters((e) => ({ ...e, [itemId]: e[itemId]?.length === present.length ? [] : [...present] }));
  const missing = validItems.filter((i) => !eaters[i.id]?.length).map((i) => i.id);
  const preview = missing.length ? null : (() => {
    try { return splitBill({ items: validItems, eaters, extras: billExtras, payer }); } catch { return null; }
  })();

  // ---- Save ----
  async function confirm() {
    const input = { items: validItems, eaters, extras: billExtras, payer };
    if (validateSplit(input)) return;
    const r = splitBill(input);
    const label = t.billLabel(restaurant.trim());
    const news: NewTxn[] = Object.entries(r.shares)
      .filter(([p, v]) => p !== payer && v > 0)
      .map(([p, v]) => ({ creditor: payer, debtor: p, amount: v, kind: "split", note: label, createdBy: me, createdByName: myName, ...(group ? { groupId: group.id } : {}) }));
    setBusy(true);
    try {
      // From an order: the bill takes the order's id, so the group page shows «مقسّمة» next to it
      const out = await backend.addTxns(news, {
        restaurant: restaurant.trim(), payer, items: validItems, eaters, extras: billExtras, shares: r.shares, total: r.total,
      }, order?.id);
      setMade(out);
      if (order) backend.closeOrder(order.id).catch(() => { /* stays open; harmless */ });
      setStep("done");
      toast(t.billSaved);
    } catch { setErr(t.saveFailed); }
    finally { setBusy(false); }
  }

  // After saving, land on the group (the order screen behind this one is closed now)
  const finish = () => (group ? router.dismissTo({ pathname: "/group/[id]", params: { id: group.id } }) : router.back());
  const idx = STEPS.indexOf(step);
  const back = () => {
    if (step === "source") { router.back(); return; }
    reads.current++; // leaving while a photo is being read: ignore its answer
    setErr("");
    setStep(idx > 0 ? STEPS[idx - 1] : "source");
  };
  const titles: Record<Step, string> = {
    source: group ? t.splitIn(group.name) : t.split, reading: t.reading, items: t.items, people: t.whoWasThere, assign: t.whoHadWhat, summary: t.summary, done: t.done,
  };
  const pool = group ? group.members.filter((p) => p !== me) : friends.map((f) => f.phone);
  const candidates: Phone[] = [me, ...pool, ...extraPeople.map((x) => x.phone).filter((p) => !pool.includes(p))];

  const foot =
    step === "source" || step === "reading" ? null
    : step === "items" ? <Button label={t.nextPeople} onPress={itemsNext} />
    : step === "people" ? <Button label={t.nextAssign} onPress={peopleNext} />
    : step === "assign" ? <Button label={missing.length ? t.left(missing.length) : t.nextSummary}
        onPress={() => (missing.length ? setShowMissing(true) : (setErr(""), setStep("summary")))} />
    : step === "summary" ? <Button label={busy ? t.wait : t.confirmSplit} busy={busy} disabled={!preview} onPress={() => void confirm()} />
    : <Button label={t.seeAccounts} onPress={finish} />;

  return (
    <Screen title={titles[step]} close={step === "source" || step === "done"} onBack={step === "done" ? finish : back} foot={foot}>
      {idx >= 0 && (
        <View style={s.steps} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {STEPS.map((x, i) => <View key={x} style={[s.dot, i <= idx && s.dotOn]} />)}
        </View>
      )}

      {step === "source" && (
        <>
          <Button icon="camera" label={t.takePhoto} onPress={() => void readPhoto("camera")} />
          <Button kind="outline" icon="image" label={t.uploadPhoto} onPress={() => void readPhoto("library")} />
          <Button kind="outline" icon="edit-2" label={t.typeIt} onPress={() => startManual()} />
          <Text style={more.note}>{t.sourceNote}</Text>
        </>
      )}

      {step === "reading" && (
        <View style={s.reading} accessibilityLiveRegion="polite">
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={ui.name}>{t.reading}</Text>
          <Text style={ui.muted}>{t.readingHint}</Text>
        </View>
      )}

      {step === "items" && (
        <>
          {readNote ? <Text style={s.banner}>{readNote}</Text> : null}
          <Field label={t.restaurant} value={restaurant} onChangeText={setRestaurant} placeholder={t.restaurantPh} maxLength={60} />
          {items.map((i, n) => (
            <View key={i.id} style={s.item}>
              <TextInput value={i.name} onChangeText={(v) => updItem(i.id, { name: v })} placeholder={t.itemPh(n + 1)}
                placeholderTextColor={colors.textSecondary} accessibilityLabel={t.itemName} style={[ui.input, s.itemName]} />
              <TextInput value={i.price} onChangeText={(v) => updItem(i.id, { price: v })} placeholder="0.000" keyboardType="decimal-pad"
                placeholderTextColor={colors.textSecondary} accessibilityLabel={t.priceOf(i.name || t.theItem)} style={[ui.input, s.price]} />
              <Pressable accessibilityRole="button" accessibilityLabel={t.removeItem(i.name || t.theItem)} hitSlop={6}
                onPress={() => setItems((it) => it.filter((x) => x.id !== i.id))} style={s.del}>
                <Icon name="x" size={18} color={colors.textSecondary} />
              </Pressable>
            </View>
          ))}
          <Button kind="outline" label={t.addItem} onPress={addItem} />
          <View style={more.wrap}>
            {(Object.keys(EXTRA_LABELS) as (keyof BillExtras)[]).map((k) => (
              <View key={k} style={s.extra}>
                <Field label={EXTRA_LABELS[k]} value={extras[k]} onChangeText={(v) => setExtras({ ...extras, [k]: v })}
                  placeholder="0.000" keyboardType="decimal-pad" ltr />
              </View>
            ))}
          </View>
          <View style={more.footRow}>
            <Chip label={t.service10} onPress={() => pct("service", 10)} />
            <Chip label={t.tax16} onPress={() => pct("tax", 16)} />
          </View>
          <View>
            <View style={more.sum}><Text style={ui.muted}>{t.itemsTotal}</Text><Text style={more.amt}>{jod(subtotal)}</Text></View>
            <View style={[more.sum, more.sumTotal]}><Text style={ui.name}>{t.total}</Text><Text style={more.amt}>{jod(total)}</Text></View>
          </View>
          {printedTotal > 0 && Math.abs(printedTotal - total) > 5 && (
            <Text style={more.warn}>{t.totalMismatch(jod(printedTotal), jod(total))}</Text>
          )}
        </>
      )}

      {step === "people" && (
        <>
          <Text style={more.note}>{group ? t.groupPreselected : t.tapWhoWasThere}</Text>
          <View style={more.wrap}>
            {candidates.map((p) => <Chip key={p} label={nameOf(p)} selected={present.includes(p)} onPress={() => togglePresent(p)} />)}
            <Chip label={t.someoneNew} onPress={() => setNp({ ...np, open: true })} />
          </View>
          {np.open && (
            <View style={s.newBox}>
              <Field label={t.name} value={np.name} onChangeText={(v) => setNp({ ...np, name: v })} autoFocus />
              <Field label={t.phone} value={np.phone} onChangeText={(v) => setNp({ ...np, phone: v })} placeholder="079 123 4567" keyboardType="phone-pad" ltr />
              <ErrorText>{np.err}</ErrorText>
              <View style={more.footRow}>
                <View style={more.grow}><Button label={t.addThem} onPress={() => void addNewPerson()} /></View>
                <View style={more.grow}><Button kind="outline" label={t.no} onPress={() => setNp({ name: "", phone: "", open: false, err: "" })} /></View>
              </View>
            </View>
          )}
        </>
      )}

      {step === "assign" && (
        <>
          <Text style={more.note}>{t.tapWhoAte}</Text>
          {validItems.map((i) => {
            const who = eaters[i.id] ?? [];
            return (
              <View key={i.id} style={[s.assign, showMissing && !who.length && s.missing]}>
                <View style={more.between}>
                  <Text style={[ui.name, s.fill]} numberOfLines={2}>{i.name}{i.qty > 1 ? ` ×${num(i.qty)}` : ""}</Text>
                  <Text style={more.amt}>{jod(i.price)}</Text>
                </View>
                <View style={more.wrap}>
                  {present.map((p) => <Chip key={p} label={shortName(p)} selected={who.includes(p)} onPress={() => toggleEater(i.id, p)} />)}
                  <Chip label={who.length === present.length ? t.nobody : t.everyone} onPress={() => setAll(i.id)} />
                </View>
                {who.length > 1 && <Text style={more.note}>{t.perPerson(who.length, jod(Math.round(i.price / who.length)))}</Text>}
              </View>
            );
          })}
          {showMissing && missing.length > 0 && <ErrorText>{missing.length === 1 ? t.oneMissing : t.manyMissing(missing.length)}</ErrorText>}
        </>
      )}

      {step === "summary" && preview && (
        <>
          <Text style={ui.label}>{t.whoPaid}</Text>
          <View style={more.wrap}>{present.map((p) => <Chip key={p} label={shortName(p)} selected={payer === p} onPress={() => setPayer(p)} />)}</View>
          {present.map((p) => (
            <Row key={p}>
              <Avatar name={p === me ? myName : nameOf(p)} id={p} size={40} />
              <View style={more.grow}>
                <Text style={ui.name} numberOfLines={1}>{nameOf(p)}</Text>
                <Text style={ui.muted}>{p === payer ? t.paidTheBill : t.itemsPlusShare(jod(preview.itemsOf[p] ?? 0))}</Text>
              </View>
              <Text style={p === payer ? more.zero : more.amt}>{jod(preview.shares[p] ?? 0)}</Text>
            </Row>
          ))}
          <View>
            <View style={more.sum}><Text style={ui.muted}>{t.itemsTotal}</Text><Text style={more.amt}>{jod(preview.subtotal)}</Text></View>
            {(Object.keys(EXTRA_LABELS) as (keyof BillExtras)[]).filter((k) => billExtras[k]).map((k) => (
              <View key={k} style={more.sum}><Text style={ui.muted}>{EXTRA_LABELS[k]}</Text><Text style={more.amt}>{`${k === "discount" ? "−" : ""}${jod(billExtras[k])}`}</Text></View>
            ))}
            <View style={[more.sum, more.sumTotal]}><Text style={ui.name}>{t.total}</Text><Text style={more.amt}>{jod(preview.total)}</Text></View>
          </View>
          <Text style={more.note}>{t.fairNote}</Text>
        </>
      )}

      {step === "done" && (
        <>
          <View style={more.big}>
            <Text style={more.bigLbl}>{t.paidBy(restaurant || t.theBill, shortName(payer))}</Text>
            <Text style={more.bigAmt}>{jod(total)}</Text>
          </View>
          <Text style={ui.muted}>{t.splitDoneNote}</Text>
          {payer === me && made.filter((tx) => !isLocalId(tx.debtor)).map((tx) => (
            <SendRow key={tx.id} phone={tx.debtor} name={nameOf(tx.debtor)} sub={jod(tx.amount)}
              message={waTxnMessage(tx, me, nameOf(tx.debtor), balanceAfter([...txns.filter((x) => x.parties.includes(tx.debtor) && x.id !== tx.id), tx], me), "jo", registered(tx.debtor) === true ? {} : { fromName: myName })} />
          ))}
        </>
      )}

      <ErrorText>{err}</ErrorText>
    </Screen>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  steps: { flexDirection: "row", gap: 6 },
  dot: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border },
  dotOn: { backgroundColor: colors.primary },
  banner: { fontSize: 14, lineHeight: 21, padding: 12, borderRadius: 12, overflow: "hidden", color: colors.text, backgroundColor: colors.owedToMeBg, textAlign: startAlign },
  reading: { alignItems: "center", gap: 10, paddingVertical: 64 },
  item: { flexDirection: "row", alignItems: "center", gap: 8 },
  itemName: { flex: 1, fontSize: 16, minHeight: 48, textAlign: startAlign },
  price: { width: 104, fontSize: 16, minHeight: 48, writingDirection: "ltr", textAlign: startAlign },
  del: { width: 36, height: 44, alignItems: "center", justifyContent: "center" },
  extra: { width: "47%" },
  newBox: { gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  assign: { gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  missing: { borderColor: colors.iOwe, borderWidth: 2 },
});
