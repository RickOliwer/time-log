import { describe, expect, it } from "vite-plus/test";

import {
  acceptInvitationFormSchema,
  acceptInvitationSchema,
  changeMemberRoleSchema,
  invitationIdSchema,
  inviteAdminSchema,
  memberIdSchema,
} from "./org.ts";

function messages(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

describe("inviteAdminSchema", () => {
  it("trims and lowercases the address, and keeps the role", () => {
    expect(inviteAdminSchema.parse({ email: "  Bo@Firma.SE ", role: "admin" })).toEqual({
      email: "bo@firma.se",
      role: "admin",
    });
    expect(inviteAdminSchema.parse({ email: "bo@firma.se", role: "owner" }).role).toBe("owner");
  });

  it.each([
    [{ email: "", role: "admin" }, "Ange en giltig e-postadress"],
    [{ email: "bo@", role: "admin" }, "Ange en giltig e-postadress"],
    [{ email: "bo@firma.se", role: "member" }, "Välj ägare eller administratör"],
    [{ email: "bo@firma.se", role: "" }, "Välj ägare eller administratör"],
  ])("refuses %j: %s", (input, message) => {
    expect(messages(inviteAdminSchema.safeParse(input))).toContain(message);
  });
});

describe("acceptInvitationFormSchema", () => {
  const valid = {
    name: "  Bo Berg ",
    password: "ett-langt-losenord",
    confirmPassword: "ett-langt-losenord",
  };

  it("trims the name", () => {
    expect(acceptInvitationFormSchema.parse(valid).name).toBe("Bo Berg");
  });

  it.each([
    [{ name: "" }, "Ange ditt namn"],
    [{ name: "x".repeat(121) }, "Namnet får vara högst 120 tecken"],
    [{ password: "kort", confirmPassword: "kort" }, "Lösenordet måste vara minst 12 tecken"],
    [
      { password: "x".repeat(129), confirmPassword: "x".repeat(129) },
      "Lösenordet får vara högst 128 tecken",
    ],
    [{ confirmPassword: "ett-annat-losenord" }, "Lösenorden matchar inte"],
  ])("refuses %j: %s", (change, message) => {
    expect(messages(acceptInvitationFormSchema.safeParse({ ...valid, ...change }))).toContain(
      message,
    );
  });

  it("needs the invitation on the server", () => {
    expect(acceptInvitationSchema.safeParse({ ...valid, invitationId: "" }).success).toBe(false);
    expect(acceptInvitationSchema.safeParse({ ...valid, invitationId: "inv-1" }).success).toBe(
      true,
    );
  });
});

describe("the other server inputs", () => {
  it("need their ids, and a role of ours", () => {
    expect(invitationIdSchema.safeParse({ invitationId: "" }).success).toBe(false);
    expect(memberIdSchema.safeParse({ memberId: "m1" }).success).toBe(true);
    expect(changeMemberRoleSchema.safeParse({ memberId: "m1", role: "owner" }).success).toBe(true);
    expect(changeMemberRoleSchema.safeParse({ memberId: "m1", role: "member" }).success).toBe(
      false,
    );
  });
});
