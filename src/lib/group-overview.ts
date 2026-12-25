import { simplifyDebts } from "@/lib/settlement";
import { addMoney, toMoney, type Decimal, type MoneyInput } from "@/lib/money";

export interface OverviewGroupInput {
  id: string;
  name: string;
  icon: string;
  /** The viewer's member id in this group. */
  myMemberId: string;
  members: { id: string; name: string; userId: string | null; email: string | null }[];
  balances: { memberId: string; netBalance: MoneyInput }[];
}

export interface OverviewPersonGroup {
  groupId: string;
  groupName: string;
  groupIcon: string;
  /** Positive: they owe you in this group. Negative: you owe them. */
  amount: string;
}

export interface OverviewPerson {
  key: string;
  name: string;
  /** Positive: they owe you overall. Negative: you owe them overall. */
  net: string;
  groups: OverviewPersonGroup[];
}

export interface GroupsOverview {
  /** Sum of what people owe you, after netting each person across groups. */
  toReceive: string;
  /** Sum of what you owe people, after netting each person across groups. */
  toPay: string;
  /** toReceive - toPay. Equals the sum of your balance in every group. */
  net: string;
  groupCount: number;
  people: OverviewPerson[];
}

/** The same person can be a member of several groups under different member
 * ids. Accounts and emails identify them reliably; a name alone does not
 * (two different "Rahul"s), so a member with neither stays on their own. */
function personKey(member: OverviewGroupInput["members"][number]): string {
  if (member.userId) return `user:${member.userId}`;
  if (member.email) return `email:${member.email.trim().toLowerCase()}`;
  return `member:${member.id}`;
}

/** Works out, across every group, who you owe and who owes you. Each group's
 * suggested payments are used (the same ones its Balances tab shows), then
 * netted per person: owing Kunal ₹300 in one group and being owed ₹500 by
 * him in another becomes "Kunal owes you ₹200". */
export function buildGroupsOverview(groups: OverviewGroupInput[]): GroupsOverview {
  const people = new Map<string, { name: string; net: Decimal; groups: OverviewPersonGroup[] }>();

  for (const group of groups) {
    const memberById = new Map(group.members.map((m) => [m.id, m]));
    const perCounterpart = new Map<string, Decimal>();

    for (const t of simplifyDebts(group.balances)) {
      if (t.toMemberId === group.myMemberId) {
        perCounterpart.set(t.fromMemberId, addMoney(perCounterpart.get(t.fromMemberId) ?? 0, t.amount));
      } else if (t.fromMemberId === group.myMemberId) {
        perCounterpart.set(t.toMemberId, addMoney(perCounterpart.get(t.toMemberId) ?? 0, toMoney(t.amount).neg()));
      }
    }

    for (const [memberId, amount] of perCounterpart) {
      const member = memberById.get(memberId);
      if (!member || amount.isZero()) continue;
      const key = personKey(member);
      const entry = people.get(key) ?? { name: member.name, net: toMoney(0), groups: [] };
      entry.net = addMoney(entry.net, amount);
      entry.groups.push({
        groupId: group.id,
        groupName: group.name,
        groupIcon: group.icon,
        amount: amount.toFixed(2),
      });
      people.set(key, entry);
    }
  }

  let toReceive = toMoney(0);
  let toPay = toMoney(0);
  const list: OverviewPerson[] = [];

  for (const [key, entry] of people) {
    if (entry.net.greaterThan(0)) toReceive = addMoney(toReceive, entry.net);
    else if (entry.net.lessThan(0)) toPay = addMoney(toPay, entry.net.abs());
    list.push({ key, name: entry.name, net: entry.net.toFixed(2), groups: entry.groups });
  }

  list.sort(
    (a, b) => toMoney(b.net).abs().comparedTo(toMoney(a.net).abs()) || a.name.localeCompare(b.name)
  );

  return {
    toReceive: toReceive.toFixed(2),
    toPay: toPay.toFixed(2),
    net: toReceive.minus(toPay).toFixed(2),
    groupCount: groups.length,
    people: list,
  };
}
