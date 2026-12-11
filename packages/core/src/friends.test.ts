import { describe, expect, it } from "vitest";
import { buildFriends, friendTotals } from "./friends";
import { makeTxn, manualTxn } from "./ledger";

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
