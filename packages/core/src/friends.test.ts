import { describe, expect, it } from "vitest";
import { buildFriends, friendTotals, oldestOwedToMe, openDebts } from "./friends";
import { makeTxn, manualTxn, paymentFor } from "./ledger";

const ME = "+962791111111", A = "+962782222222", B = "+962773333333", LOCAL = "~abc123";

describe("friendTotals (the home's two totals, shared by web and mobile)", () => {
  it("nets per person, then sums each side", () => {
    const txns = [
      makeTxn(manualTxn("iLentHim", ME, A, 5000, "غدا", "سارة"), "1", 1),
      makeTxn(manualTxn("hePaidMe", ME, A, 1250, "", "سارة"), "2", 2),
      makeTxn(manualTxn("iLentHim", B, ME, 3500, "تكسي", "ليلى"), "3", 3),
    ];
    const friends = buildFriends(ME, [], txns);
    expect(friendTotals(friends)).toEqual({ owedToMe: 3750, iOwe: 3500 });
  });

  it("leaves out a name-only friend who was given a number (shown under the number instead)", () => {
    const txns = [makeTxn(manualTxn("iLentHim", ME, LOCAL, 2000, "", "سارة"), "1", 1)];
    const contacts = [{ phone: LOCAL, name: "أحمد", movedTo: A }];
    expect(friendTotals(buildFriends(ME, contacts, txns))).toEqual({ owedToMe: 0, iOwe: 0 });
  });

  it("is zero with no entries", () => {
    expect(friendTotals([])).toEqual({ owedToMe: 0, iOwe: 0 });
  });
});

describe("open debts (the mobile friend page and home reminder)", () => {
  const lend = (id: string, at: number, to = A, amount = 1000) => makeTxn(manualTxn("iLentHim", ME, to, amount, id, "سارة"), id, at);

  it("lists unpaid debts oldest first, and drops one marked paid", () => {
    const a = lend("a", 1), b = lend("b", 2);
    const paid = makeTxn(paymentFor(a, 1000, ME, "سارة"), "p", 3);
    const [f] = buildFriends(ME, [], [a, b, paid]);
    expect(openDebts(f, ME).map((d) => d.txn.id)).toEqual(["b"]);
    expect(openDebts(f, ME)[0]).toMatchObject({ left: 1000, mine: true });
  });

  it("finds the oldest debt owed to me, skipping people I owe and name-only friends", () => {
    const txns = [
      lend("local", 1, LOCAL),
      makeTxn(manualTxn("iLentHim", B, ME, 900, "x", "ليلى"), "owe", 2),
      lend("old", 3, A),
      lend("new", 4, A),
    ];
    const d = oldestOwedToMe(buildFriends(ME, [], txns), ME);
    expect(d?.txn.id).toBe("old");
    expect(d?.friend.phone).toBe(A);
  });

  it("is null when nobody owes me", () => {
    expect(oldestOwedToMe([], ME)).toBeNull();
  });
});
