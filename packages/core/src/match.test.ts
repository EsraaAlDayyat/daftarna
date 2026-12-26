import { describe, expect, it } from "vitest";
import { eatersFromReceipt, findMemberByName, matchOrders, normalizeWord } from "./match";
import { validateOperation, type OperationInput } from "./operation";

const items = [
  { id: "1", name: "شاورما عربي دبل" },
  { id: "2", name: "Fattoush سلطة فتوش" },
  { id: "3", name: "حمص بيروتي" },
  { id: "4", name: "Mixed Grill مشاوي مشكلة" },
  { id: "5", name: "ليمون ونعنع" },
  { id: "6", name: "Pepsi" },
];

describe("matching orders to receipt lines", () => {
  it("normalizes Arabic spelling", () => {
    expect(normalizeWord("الشاورمة")).toBe("شاورمه");
    expect(normalizeWord("وإسراء")).toBe("اسراء");
  });

  it("finds who ordered each item, including shared ones", () => {
    const m = matchOrders(items, {
      sara: "شاورما",
      ahmad: "شاورمة وليمون",
      lina: "فتوش، حمص",
      omar: "مشاوي",
    });
    expect(m["1"].sort()).toEqual(["ahmad", "sara"]);
    expect(m["2"]).toEqual(["lina"]);
    expect(m["3"]).toEqual(["lina"]);
    expect(m["4"]).toEqual(["omar"]);
    expect(m["5"]).toEqual(["ahmad"]);
    expect(m["6"]).toEqual([]);
  });

  it("matches English item names too, and ignores empty orders", () => {
    const m = matchOrders(items, { a: "pepsi", b: "" });
    expect(m["6"]).toEqual(["a"]);
    expect(m["1"]).toEqual([]);
  });
});

describe("a name typed by hand that belongs to a group member", () => {
  const members = [
    { id: "amal", name: "أمل" },
    { id: "sara", name: "سارة أحمد" },
    { id: "lina1", name: "لينا" },
    { id: "lina2", name: "لينا خالد" },
  ];

  it("finds the member despite hamza, taa marbuta and spaces", () => {
    expect(findMemberByName("امل", members)).toBe("amal");
    expect(findMemberByName("  أمل ", members)).toBe("amal");
    expect(findMemberByName("ساره", members)).toBe("sara");
    expect(findMemberByName("سارة احمد", members)).toBe("sara");
  });

  it("prefers the exact full name, and never guesses between two people", () => {
    expect(findMemberByName("لينا", members)).toBe("lina1");
    expect(findMemberByName("لينا خالد", members)).toBe("lina2");
    expect(findMemberByName("خالد", members)).toBeUndefined();
    expect(findMemberByName("أمل محمد", members)).toBeUndefined();
    expect(findMemberByName("", members)).toBeUndefined();
  });

  it("a gift for \"امل\" can't be charged to أمل herself", () => {
    // "هدية إلى امل" used to be saved as a name only, so أمل was still asked to pay
    const id = findMemberByName("امل", members);
    expect(id).toBe("amal");
    const gift: OperationInput = {
      kind: "gift", title: "هدية", total: 30000, payer: "sara",
      participants: ["sara", "amal", "lina1"], split: { method: "equal" },
      recipient: { phone: id, name: "امل" },
    };
    expect(validateOperation(gift)).toEqual({ kind: "recipientContributes" });
    expect(validateOperation({ ...gift, participants: ["sara", "lina1"] })).toBeNull();
  });
});

describe("who had each item, after reading a bill for an order", () => {
  const people = ["+962790000001", "+962790000002"];
  const lines = { [people[0]]: "شاورما", [people[1]]: "حمص" };

  it("prefers the reader's answer and falls back to matching words", () => {
    const got = eatersFromReceipt({ items, who: { "1": ["p1", "p2"] } }, people, lines);
    expect(got["1"]).toEqual(people); // the reader said both
    expect(got["3"]).toEqual([people[1]]); // matched by the word حمص
    expect(got["6"]).toEqual([]); // nobody ordered it
  });

  it("ignores ids that were never sent", () => {
    expect(eatersFromReceipt({ items, who: { "6": ["p9"] } }, people, lines)["6"]).toEqual([]);
  });
});
