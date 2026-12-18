import { describe, expect, it } from "vite-plus/test";

import {
  checkAcceptInvitation,
  checkChangeRole,
  checkInvite,
  checkRemoveMember,
  invitationExpiresAt,
  INVITATION_VALID_DAYS,
} from "./org-rules.ts";

function message(result: { ok: boolean; message?: string }): string | undefined {
  return result.ok ? undefined : result.message;
}

const now = new Date("2027-03-10T12:00:00Z");

describe("invitationExpiresAt", () => {
  it("is a week after it is sent", () => {
    expect(INVITATION_VALID_DAYS).toBe(7);
    expect(invitationExpiresAt(now).toISOString()).toBe("2027-03-17T12:00:00.000Z");
  });
});

describe("checkInvite", () => {
  it("allows an address that has no account", () => {
    expect(checkInvite({ hasAccount: false })).toEqual({ ok: true });
  });

  it("refuses an address that already has an account: a contact, or an admin of any org", () => {
    // One account is one person in one place: a contact can't also be an admin, and an admin
    // works in one org.
    expect(message(checkInvite({ hasAccount: true }))).toBe(
      "Den här adressen har redan ett konto i Timbank och kan inte bjudas in.",
    );
  });
});

describe("checkAcceptInvitation", () => {
  const pending = { status: "pending", expiresAt: new Date("2027-03-17T12:00:00Z") };

  it("accepts a pending invitation in time, for an address without an account", () => {
    expect(checkAcceptInvitation({ invitation: pending, now, hasAccount: false })).toEqual({
      ok: true,
    });
  });

  it("is still in time up to the last moment, and not a moment after", () => {
    const last = new Date("2027-03-17T11:59:59Z");
    const after = new Date("2027-03-17T12:00:00Z");

    expect(checkAcceptInvitation({ invitation: pending, now: last, hasAccount: false }).ok).toBe(
      true,
    );
    expect(
      message(checkAcceptInvitation({ invitation: pending, now: after, hasAccount: false })),
    ).toBe("Inbjudan har gått ut. Be den som bjöd in dig om en ny.");
  });

  it("refuses an invitation that does not exist", () => {
    expect(message(checkAcceptInvitation({ invitation: null, now, hasAccount: false }))).toBe(
      "Inbjudan finns inte. Kontrollera länken.",
    );
  });

  it("refuses an invitation that has been used: it is used once", () => {
    expect(
      message(
        checkAcceptInvitation({
          invitation: { ...pending, status: "accepted" },
          now,
          hasAccount: false,
        }),
      ),
    ).toBe("Inbjudan har redan använts. Logga in i stället.");
  });

  it.each(["canceled", "rejected"])("refuses an invitation that is %s", (status) => {
    expect(
      message(
        checkAcceptInvitation({ invitation: { ...pending, status }, now, hasAccount: false }),
      ),
    ).toBe("Inbjudan har dragits tillbaka.");
  });

  it("refuses when the address got an account after the invitation was sent", () => {
    expect(message(checkAcceptInvitation({ invitation: pending, now, hasAccount: true }))).toBe(
      "Det finns redan ett konto för den här adressen. Logga in i stället.",
    );
  });

  it("names the used invitation before the account, since that account is probably theirs", () => {
    expect(
      message(
        checkAcceptInvitation({
          invitation: { ...pending, status: "accepted" },
          now,
          hasAccount: true,
        }),
      ),
    ).toBe("Inbjudan har redan använts. Logga in i stället.");
  });
});

const members = [
  { id: "m-anna", userId: "anna", role: "owner" },
  { id: "m-bo", userId: "bo", role: "admin" },
  { id: "m-cecilia", userId: "cecilia", role: "admin" },
] as const;

describe("checkRemoveMember", () => {
  it("lets the owner remove an admin", () => {
    expect(checkRemoveMember({ members, memberId: "m-bo", actorUserId: "anna" })).toEqual({
      ok: true,
    });
  });

  it("refuses to remove yourself", () => {
    expect(message(checkRemoveMember({ members, memberId: "m-anna", actorUserId: "anna" }))).toBe(
      "Du kan inte ta bort dig själv.",
    );
  });

  it("refuses to remove the last owner, even when someone else asks", () => {
    expect(message(checkRemoveMember({ members, memberId: "m-anna", actorUserId: "bo" }))).toBe(
      "Organisationen måste ha minst en ägare.",
    );
  });

  it("allows removing an owner when another owner stays", () => {
    const twoOwners = [...members, { id: "m-dan", userId: "dan", role: "owner" }] as const;

    expect(
      checkRemoveMember({ members: twoOwners, memberId: "m-dan", actorUserId: "anna" }),
    ).toEqual({ ok: true });
  });

  it("refuses someone who is not in the org", () => {
    expect(
      message(checkRemoveMember({ members, memberId: "m-other-org", actorUserId: "anna" })),
    ).toBe("Administratören finns inte.");
  });
});

describe("checkChangeRole", () => {
  it("lets the owner make an admin an owner, and back", () => {
    const twoOwners = [...members, { id: "m-dan", userId: "dan", role: "owner" }] as const;

    expect(
      checkChangeRole({ members, memberId: "m-bo", role: "owner", actorUserId: "anna" }),
    ).toEqual({ ok: true });
    expect(
      checkChangeRole({
        members: twoOwners,
        memberId: "m-dan",
        role: "admin",
        actorUserId: "anna",
      }),
    ).toEqual({ ok: true });
  });

  it("refuses to change your own role", () => {
    expect(
      message(checkChangeRole({ members, memberId: "m-anna", role: "admin", actorUserId: "anna" })),
    ).toBe("Du kan inte ändra din egen roll.");
  });

  it("refuses to make the last owner an admin", () => {
    expect(
      message(checkChangeRole({ members, memberId: "m-anna", role: "admin", actorUserId: "bo" })),
    ).toBe("Organisationen måste ha minst en ägare.");
  });

  it("refuses someone who is not in the org", () => {
    expect(
      message(
        checkChangeRole({ members, memberId: "m-nobody", role: "owner", actorUserId: "anna" }),
      ),
    ).toBe("Administratören finns inte.");
  });
});
