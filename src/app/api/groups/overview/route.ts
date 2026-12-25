import { auth } from "@/lib/auth";
import { apiSuccess, ApiError, withErrorHandling } from "@/lib/api-response";
import { computeGroupBalances } from "@/lib/data/groups";
import { buildGroupsOverview } from "@/lib/group-overview";
import { prisma } from "@/lib/prisma";

/** Your final position across every group you're in: the total you'll get
 * back, the total you need to pay, and who each of those amounts is with. */
export const GET = withErrorHandling(async () => {
  const session = await auth();
  if (!session?.user) throw new ApiError(401, "You must be logged in.");

  const memberships = await prisma.groupMember.findMany({
    where: { userId: session.user.id, isActive: true },
    select: {
      id: true,
      group: {
        select: {
          id: true,
          name: true,
          icon: true,
          members: { select: { id: true, name: true, userId: true, email: true } },
        },
      },
    },
  });

  const groups = await Promise.all(
    memberships.map(async (m) => ({
      id: m.group.id,
      name: m.group.name,
      icon: m.group.icon,
      myMemberId: m.id,
      members: m.group.members,
      balances: (await computeGroupBalances(m.group.id)).map((b) => ({
        memberId: b.memberId,
        netBalance: b.netBalance,
      })),
    }))
  );

  return apiSuccess(buildGroupsOverview(groups));
});
