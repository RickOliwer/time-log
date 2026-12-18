import { z } from "zod";

import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "#/lib/auth-policy.ts";

/** An admin's role in their org. The same list as `ORG_ROLES` in `src/server/access.ts`. */
const role = z.enum(["owner", "admin"], "Välj ägare eller administratör");

/** The owner invites someone to the org by email. */
export const inviteAdminSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Ange en giltig e-postadress").max(254, "Adressen är för lång")),
  role,
});

/** The invited person chooses their name and password. Their address is the invitation's. */
export const acceptInvitationFormSchema = z
  .object({
    name: z.string().trim().min(1, "Ange ditt namn").max(120, "Namnet får vara högst 120 tecken"),
    password: z
      .string()
      .min(PASSWORD_MIN_LENGTH, `Lösenordet måste vara minst ${PASSWORD_MIN_LENGTH} tecken`)
      .max(PASSWORD_MAX_LENGTH, `Lösenordet får vara högst ${PASSWORD_MAX_LENGTH} tecken`),
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Lösenorden matchar inte",
    path: ["confirmPassword"],
  });

const id = z.string().trim().min(1);

export const invitationIdSchema = z.object({ invitationId: id });
export const acceptInvitationSchema = acceptInvitationFormSchema.and(invitationIdSchema);
export const memberIdSchema = z.object({ memberId: id });
export const changeMemberRoleSchema = memberIdSchema.extend({ role });

export type InviteAdminFormValues = z.input<typeof inviteAdminSchema>;
export type AcceptInvitationFormValues = z.input<typeof acceptInvitationFormSchema>;
