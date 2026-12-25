import { describe, expect, it } from "vitest";
import { buildGroupsOverview, type OverviewGroupInput } from "@/lib/group-overview";

const me = { userId: "u-me", email: "me@example.com" };

function group(
  id: string,
  members: { id: string; name: string; userId?: string | null; email?: string | null; balance: string }[],
  myMemberId: string
): OverviewGroupInput {
  return {
    id,
    name: `Group ${id}`,
    icon: "🏠",
    myMemberId,
    members: members.map((m) => ({ id: m.id, name: m.name, userId: m.userId ?? null, email: m.email ?? null })),
    balances: members.map((m) => ({ memberId: m.id, netBalance: m.balance })),
  };
}

describe("buildGroupsOverview", () => {
  it("reports nothing to settle when every group is even", () => {
    const result = buildGroupsOverview([
      group("a", [
        { id: "a-me", name: "Me", ...me, balance: "0" },
        { id: "a-k", name: "Kunal", userId: "u-k", balance: "0" },
      ], "a-me"),
    ]);
    expect(result).toMatchObject({ toReceive: "0.00", toPay: "0.00", net: "0.00", groupCount: 1, people: [] });
  });

  it("nets the same person across groups", () => {
    const result = buildGroupsOverview([
      group("a", [
        { id: "a-me", name: "Me", ...me, balance: "500" },
        { id: "a-k", name: "Kunal", userId: "u-k", balance: "-500" },
      ], "a-me"),
      group("b", [
        { id: "b-me", name: "Me", ...me, balance: "-300" },
        { id: "b-k", name: "Kunal D", userId: "u-k", balance: "300" },
      ], "b-me"),
    ]);

    expect(result.people).toHaveLength(1);
    expect(result.people[0]).toMatchObject({ key: "user:u-k", name: "Kunal", net: "200.00" });
    expect(result.people[0].groups.map((g) => g.amount)).toEqual(["500.00", "-300.00"]);
    expect(result).toMatchObject({ toReceive: "200.00", toPay: "0.00", net: "200.00" });
  });

  it("keeps different people apart and sums what you owe and are owed", () => {
    const result = buildGroupsOverview([
      group("a", [
        { id: "a-me", name: "Me", ...me, balance: "-120.50" },
        { id: "a-r", name: "Riya", email: "Riya@Example.com", balance: "120.50" },
      ], "a-me"),
      group("b", [
        { id: "b-me", name: "Me", ...me, balance: "90" },
        { id: "b-r", name: "Riya", email: "riya@example.com", balance: "-40" },
        { id: "b-x", name: "Sam", balance: "-50" },
      ], "b-me"),
    ]);

    const byName = Object.fromEntries(result.people.map((p) => [p.name, p.net]));
    // Riya matches across groups by email (case-insensitive); Sam has no
    // account or email, so is never merged with anyone.
    expect(byName).toEqual({ Riya: "-80.50", Sam: "50.00" });
    expect(result).toMatchObject({ toReceive: "50.00", toPay: "80.50", net: "-30.50" });
  });

  it("ignores payments between other members", () => {
    const result = buildGroupsOverview([
      group("a", [
        { id: "a-me", name: "Me", ...me, balance: "0" },
        { id: "a-k", name: "Kunal", userId: "u-k", balance: "100" },
        { id: "a-r", name: "Riya", userId: "u-r", balance: "-100" },
      ], "a-me"),
    ]);
    expect(result.people).toEqual([]);
    expect(result.net).toBe("0.00");
  });

  it("orders people by the size of the amount", () => {
    const result = buildGroupsOverview([
      group("a", [
        { id: "a-me", name: "Me", ...me, balance: "-10" },
        { id: "a-k", name: "Kunal", userId: "u-k", balance: "-90" },
        { id: "a-r", name: "Riya", userId: "u-r", balance: "100" },
      ], "a-me"),
    ]);
    // Simplified: Kunal pays Riya 90, I pay Riya 10. Only my leg counts.
    expect(result.people.map((p) => [p.name, p.net])).toEqual([["Riya", "-10.00"]]);
  });
});
