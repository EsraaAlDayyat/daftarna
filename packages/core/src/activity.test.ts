import { describe, expect, it } from "vitest";
import { makeTxn, manualTxn, paymentFor, reversalOf, type NewTxn, type Txn } from "./ledger";
import { DAY_MS, findDuplicateDebt, groupActivity, orderStatus } from "./activity";
import { plural, pluralKey } from "./plural";

const ME = "+962791111111", AMAL = "+962782222222", ZAID = "+962773333333";
const T0 = 1_700_000_000_000;
let n = 0;
const at = (t: NewTxn, when = T0 + ++n * 1000, id = `t${++n}`) => makeTxn(t, id, when);

describe("the same debt recorded by both people (48 hours)", () => {
  // I record «أمل عليها 5 تاكسي»; Amal records «عليّ لإسراء 5» from her phone
  const mine = at(manualTxn("iLentHim", ME, AMAL, 5000, "تاكسي", "إسراء"), T0);
  const hers = manualTxn("hePaidMe", AMAL, ME, 5000, "", "أمل");

  it("finds my entry when Amal saves the same amount in the same direction", () => {
    expect(findDuplicateDebt([mine], hers, T0 + 3 * 60 * 60 * 1000)?.id).toBe(mine.id);
  });

  it("finds it when I save the same debt twice", () => {
    expect(findDuplicateDebt([mine], manualTxn("iLentHim", ME, AMAL, 5000, "", "إسراء"), T0 + 1000)?.id).toBe(mine.id);
  });

  it("ignores a different amount", () => {
    expect(findDuplicateDebt([mine], { ...hers, amount: 5500 }, T0 + 1000)).toBeNull();
  });

  it("ignores the opposite direction (that's money going back, not the same debt)", () => {
    expect(findDuplicateDebt([mine], manualTxn("hePaidMe", ME, AMAL, 5000, "", "إسراء"), T0 + 1000)).toBeNull();
  });

  it("ignores entries older than 48 hours", () => {
    expect(findDuplicateDebt([mine], hers, T0 + 2 * DAY_MS)?.id).toBe(mine.id);
    expect(findDuplicateDebt([mine], hers, T0 + 2 * DAY_MS + 1)).toBeNull();
  });

  it("ignores struck debts, payments and other people", () => {
    const strike = at(reversalOf(mine, ME, "إسراء"), T0 + 10);
    expect(findDuplicateDebt([mine, strike], hers, T0 + 1000)).toBeNull();
    const owe = at(manualTxn("hePaidMe", ME, AMAL, 5000, "", "إسراء"), T0);
    const pay = at(paymentFor(owe, 5000, ME, "إسراء"), T0 + 5);
    // `pay` has AMAL as debtor and ME as creditor, like `hers`, but it's a payment
    expect(findDuplicateDebt([owe, pay], hers, T0 + 1000)).toBeNull();
    expect(findDuplicateDebt([mine], { creditor: ME, debtor: ZAID, amount: 5000 }, T0 + 1000)).toBeNull();
  });
});

describe("group activity", () => {
  const G = "g1";
  const bill = (who: string, amt: number, when: number): Txn =>
    makeTxn({ creditor: ME, debtor: who, amount: amt, kind: "split", note: "فاتورة الريم", createdBy: ME, createdByName: "إسراء", billId: "b1", groupId: G }, `b1-${who}`, when);

  it("shows one line per save, newest first, with what it means for me", () => {
    const b = [bill(AMAL, 4000, T0), bill(ZAID, 6000, T0)];
    const gift = makeTxn({ creditor: ZAID, debtor: ME, amount: 3000, kind: "split", note: "هدية إلى ليلى", createdBy: ZAID, createdByName: "زيد", billId: "b2", groupId: G }, "b2-0", T0 + 5000);
    const elsewhere = makeTxn({ ...manualTxn("iLentHim", ME, AMAL, 1000, "قهوة", "إسراء") }, "x", T0 + 9000);
    const list = groupActivity([...b, gift, elsewhere], G, ME);
    expect(list.map((x) => x.note)).toEqual(["هدية إلى ليلى", "فاتورة الريم"]);
    expect(list[0]).toMatchObject({ mine: -3000, byMe: false, byName: "زيد", type: "debt" });
    expect(list[1]).toMatchObject({ mine: 10000, byMe: true, struck: false });
  });

  it("marks a struck entry and keeps the limit", () => {
    const d = makeTxn({ ...manualTxn("iLentHim", ME, AMAL, 2000, "بنزين", "إسراء"), groupId: G }, "d1", T0);
    const r = makeTxn(reversalOf(d, ME, "إسراء"), "r1", T0 + 1);
    expect(groupActivity([d, r], G, ME)).toMatchObject([{ note: "بنزين", struck: true }]);
    const many = Array.from({ length: 8 }, (_, i) => makeTxn({ ...manualTxn("iLentHim", ME, AMAL, 1000, `n${i}`, "إسراء"), groupId: G }, `m${i}`, T0 + i));
    expect(groupActivity(many, G, ME)).toHaveLength(5);
  });
});

describe("order status", () => {
  it("waits for the bill while open, then shows what it came to", () => {
    expect(orderStatus({ id: "o1", status: "open" }, [], ME)).toEqual({ state: "waiting" });
    const s = makeTxn({ creditor: AMAL, debtor: ME, amount: 7250, kind: "split", note: "فاتورة", createdBy: AMAL, createdByName: "أمل", billId: "o1" }, "o1-0", T0);
    expect(orderStatus({ id: "o1", status: "done" }, [s], ME)).toEqual({ state: "split", mine: -7250, at: T0 });
  });

  it("an outing saved from the order counts by its entries' ids", () => {
    const o = makeTxn({ creditor: ME, debtor: ZAID, amount: 3000, kind: "paidFor", note: "طلعة: دبين", createdBy: ME, createdByName: "إسراء" }, "o2-0", T0);
    expect(orderStatus({ id: "o2", status: "done" }, [o], ME)).toMatchObject({ state: "split", mine: 3000 });
  });

  it("a closed order with nothing saved was removed: not shown", () => {
    expect(orderStatus({ id: "o3", status: "done" }, [], ME)).toBeNull();
  });
});

describe("plural (العدد والمعدود)", () => {
  const debts = { one: "دين واحد", two: "دينان", few: "{n} ديون", many: "{n} دينًا" };
  it("follows the Arabic rule", () => {
    expect(plural(1, debts)).toBe("دين واحد");
    expect(plural(2, debts)).toBe("دينان");
    expect(plural(3, debts)).toBe("3 ديون");
    expect(plural(10, debts)).toBe("10 ديون");
    expect(plural(11, debts)).toBe("11 دينًا");
    expect(plural(99, debts)).toBe("99 دينًا");
    expect(plural(103, debts)).toBe("103 ديون");
  });
  it("uses the singular for 100 and 0 when given, else `many`", () => {
    expect(pluralKey(100)).toBe("other");
    expect(plural(100, { ...debts, other: "{n} دين" })).toBe("100 دين");
    expect(plural(100, debts)).toBe("100 دينًا");
    expect(pluralKey(0)).toBe("other");
  });
});

describe("home history", () => {
  it("with no group id, lists operations outside groups too", () => {
    const inGroup = at({ creditor: ME, debtor: AMAL, amount: 3000, kind: "split", note: "عشاء", createdBy: ME, createdByName: "إسراء", groupId: "g1" });
    const personal = at({ creditor: ME, debtor: ZAID, amount: 7000, kind: "split", note: "البحر الميت", createdBy: ME, createdByName: "إسراء" });
    expect(groupActivity([inGroup, personal], "g1", ME).map((a) => a.note)).toEqual(["عشاء"]);
    const all = groupActivity([inGroup, personal], undefined, ME);
    expect(all.map((a) => a.note)).toEqual(["البحر الميت", "عشاء"]);
    expect(all[1].groupId).toBe("g1");
  });
});
