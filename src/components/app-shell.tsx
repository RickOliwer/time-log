import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { SignOutButton } from "#/components/sign-out-button.tsx";
import type { Role } from "#/lib/roles.ts";

/** The frame around the signed-in pages: the app name, who is signed in, and a way to sign out. */
export function AppShell({
  area,
  name,
  role,
  nav = [],
  children,
}: {
  /** "Admin" or the customer's own area. */
  area: string;
  /** The area's pages, shown in the header. */
  nav?: readonly { readonly to: string; readonly label: string }[];
  name: string;
  role: Role;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-3">
          <div className="flex items-center gap-6">
            <span className="font-semibold">
              Timbank <span className="text-muted-foreground font-normal">· {area}</span>
            </span>
            {nav.length > 0 && (
              <nav aria-label="Huvudmeny" className="flex items-center gap-4 text-sm">
                {nav.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    activeOptions={{ exact: item.to === "/admin" }}
                    className="text-muted-foreground hover:text-foreground data-[status=active]:text-foreground data-[status=active]:font-medium"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-muted-foreground text-sm">{name}</span>
            <SignOutButton role={role} />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">{children}</main>
    </div>
  );
}
