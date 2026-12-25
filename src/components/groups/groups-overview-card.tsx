"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, ChevronDown, PartyPopper } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { useGroupsOverview, type GroupsOverviewPerson } from "@/hooks/use-groups";

const VISIBLE_PEOPLE = 4;

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return (words[0][0] + (words.length > 1 ? words.at(-1)![0] : words[0][1] ?? "")).toUpperCase();
}

function PersonRow({ person, currency }: { person: GroupsOverviewPerson; currency: string }) {
  const net = Number(person.net);
  const owesYou = net > 0;

  return (
    <li className="flex items-start gap-3 py-3">
      <Avatar className="mt-0.5 size-9">
        <AvatarFallback className="text-xs">{initials(person.name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="truncate text-sm font-medium">{person.name}</p>
          <p className={cn("shrink-0 text-sm font-semibold tabular-nums", owesYou ? "text-positive" : "text-negative")}>
            {formatMoney(Math.abs(net), currency)}
          </p>
        </div>
        <div className="mt-0.5 flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-wrap gap-1.5 pt-1">
            {person.groups.map((g) => {
              const amount = Number(g.amount);
              return (
                <Link
                  key={g.groupId}
                  href={`/groups/${g.groupId}`}
                  className="inline-flex min-h-7 max-w-full items-center gap-1 rounded-full border bg-muted/40 px-2 text-[11px] text-muted-foreground transition-colors hover:border-foreground/20 hover:text-foreground"
                >
                  <span aria-hidden>{g.groupIcon}</span>
                  <span className="truncate">{g.groupName}</span>
                  <span className={cn("tabular-nums", amount > 0 ? "text-positive" : "text-negative")}>
                    {amount > 0 ? "+" : "−"}
                    {formatMoney(Math.abs(amount), currency)}
                  </span>
                </Link>
              );
            })}
          </div>
          <p className="shrink-0 pt-1 text-xs text-muted-foreground">{owesYou ? "owes you" : "you owe"}</p>
        </div>
      </div>
    </li>
  );
}

export function GroupsOverviewCard({ currency }: { currency: string }) {
  const { data, isLoading } = useGroupsOverview();
  const [showAll, setShowAll] = useState(false);

  if (isLoading) return <Skeleton className="h-44 w-full rounded-2xl" />;
  if (!data || data.groupCount === 0) return null;

  const net = Number(data.net);
  const settled = data.people.length === 0;
  const people = showAll ? data.people : data.people.slice(0, VISIBLE_PEOPLE);
  const hidden = data.people.length - VISIBLE_PEOPLE;

  return (
    <Card className="overflow-hidden rounded-2xl">
      <CardContent className="flex flex-col gap-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Overall · across {data.groupCount} group{data.groupCount === 1 ? "" : "s"}
          </p>
          {settled ? (
            <p className="mt-2 flex items-center gap-2 text-xl font-semibold tracking-tight sm:text-2xl">
              <PartyPopper className="size-5 text-positive" aria-hidden />
              You&apos;re all settled up
            </p>
          ) : (
            <>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {net > 0 ? "In the end, you'll get back" : net < 0 ? "In the end, you need to pay" : "It all evens out to"}
              </p>
              <p
                className={cn(
                  "text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl",
                  net > 0 ? "text-positive" : net < 0 ? "text-negative" : undefined
                )}
              >
                {formatMoney(Math.abs(net), currency)}
              </p>
            </>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 rounded-xl border p-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_oklch,var(--status-good)_15%,transparent)]">
              <ArrowDownLeft className="size-4 text-positive" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground sm:text-xs">You&apos;ll receive</p>
              <p className="truncate text-sm font-semibold tabular-nums sm:text-base">
                {formatMoney(data.toReceive, currency)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 rounded-xl border p-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_oklch,var(--status-critical)_15%,transparent)]">
              <ArrowUpRight className="size-4 text-negative" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground sm:text-xs">You need to pay</p>
              <p className="truncate text-sm font-semibold tabular-nums sm:text-base">
                {formatMoney(data.toPay, currency)}
              </p>
            </div>
          </div>
        </div>

        {!settled && (
          <div>
            <p className="text-xs font-medium text-muted-foreground">With each person, all groups combined</p>
            <ul className="divide-y">
              {people.map((person) => (
                <PersonRow key={person.key} person={person} currency={currency} />
              ))}
            </ul>
            {hidden > 0 && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="mt-1 flex min-h-10 w-full items-center justify-center gap-1 rounded-lg text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {showAll ? "Show less" : `Show ${hidden} more`}
                <ChevronDown className={cn("size-4 transition-transform", showAll && "rotate-180")} aria-hidden />
              </button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
