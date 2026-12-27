import { describe, expect, it } from "vitest";

import type { HouseholdMember, Me, MembershipRole } from "@api/types";

import { leaveConsequence, ownMemberId } from "./household";

const me = (role: MembershipRole, email: string | null): Me => ({
  user: { id: "user-id", email, name: null, email_verified: true },
  household: { id: "household-id", name: "Home", role },
});
const owner: HouseholdMember = {
  id: "owner-membership",
  name: null,
  email: null,
  role: "owner",
  status: "active",
  joined_at: "2026-12-01T12:00:00.000Z",
};
const first: HouseholdMember = {
  ...owner,
  id: "first-membership",
  name: "Zoe",
  email: "  ZOE@example.test ",
  role: "member",
  joined_at: "2026-12-04T12:00:00.000Z",
};
const second: HouseholdMember = {
  ...first,
  id: "second-membership",
  name: "Ana",
  email: null,
  joined_at: "2026-12-05T12:00:00.000Z",
};
const invited: HouseholdMember = {
  ...second,
  id: "invited-membership",
  email: "guest@example.test",
  status: "invited",
  joined_at: null,
};
const members = [owner, first, second, invited];

describe("ownMemberId", () => {
  it("identifies the owner by role even without profile information", () => {
    expect(ownMemberId(me("owner", null), members)).toBe(owner.id);
  });

  it("identifies a member by email regardless of case and surrounding whitespace", () => {
    expect(ownMemberId(me("member", " zoe@EXAMPLE.test\t"), members)).toBe(first.id);
  });

  it("identifies a promoted owner while the account still says member", () => {
    const promoted = { ...first, role: "owner" } as const;
    expect(ownMemberId(me("member", "zoe@example.test"), [promoted, second])).toBe(promoted.id);
  });

  it("prefers the caller’s matching row when the account has a stale owner role", () => {
    expect(ownMemberId(me("owner", "zoe@example.test"), members)).toBe(first.id);
  });

  it("never matches null emails", () => {
    expect(ownMemberId(me("member", null), members)).toBeUndefined();
  });

  it("returns no row when the member's email does not match", () => {
    expect(ownMemberId(me("member", "other@example.test"), members)).toBeUndefined();
  });
});

describe("leaveConsequence", () => {
  it("passes ownership to the first active non-owner in server order", () => {
    expect(leaveConsequence("owner", members)).toEqual({ kind: "handoff", successor: first });
  });

  it("treats an owner with only invited members as the only active member", () => {
    expect(leaveConsequence("owner", [owner, invited])).toEqual({ kind: "only_member" });
  });

  it("uses the member flow for a non-owner", () => {
    expect(leaveConsequence("member", members)).toEqual({ kind: "member" });
  });
});
