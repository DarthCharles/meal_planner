import type { HouseholdMember, Me, MembershipRole } from "@api/types";

export function ownMemberId(me: Me, members: HouseholdMember[]): string | undefined {
  const email = me.user.email?.trim().toLowerCase();
  const match = email && members.find((member) => member.email?.trim().toLowerCase() === email);
  if (match) return match.id;
  if (me.household.role === "owner") return members.find(({ role }) => role === "owner")?.id;
}

export type LeaveConsequence =
  { kind: "handoff"; successor: HouseholdMember } | { kind: "only_member" } | { kind: "member" };

export function leaveConsequence(
  role: MembershipRole,
  members: HouseholdMember[],
): LeaveConsequence {
  if (role === "member") return { kind: "member" };
  // Active members already arrive in ascending join order.
  const successor = members.find(
    (member) => member.role === "member" && member.status === "active",
  );
  return successor ? { kind: "handoff", successor } : { kind: "only_member" };
}
