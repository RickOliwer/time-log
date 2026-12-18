import { Link, useHydrated, useParams } from "@tanstack/react-router";
import {
  BookOpen,
  Clock3,
  Contact,
  FileText,
  Hourglass,
  LayoutDashboard,
  Menu,
  Settings2,
  UserPlus,
  UserRoundCog,
  Users,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { SignOutButton } from "#/components/sign-out-button.tsx";
import { Button } from "#/components/ui/button.tsx";
import type { Role } from "#/lib/roles.ts";
import { cn } from "#/lib/utils.ts";

const sections = [
  ["", "Översikt", LayoutDashboard],
  ["timbanker", "Timbanker", Hourglass],
  ["tid", "Arbetad tid", Clock3],
  ["fakturor", "Fakturerad övertid", FileText],
  ["kontakter", "Kontaktpersoner", Contact],
  ["uppgifter", "Kunduppgifter", Settings2],
] as const;

const portalSections = [
  ["", "Saldo", LayoutDashboard],
  ["arbete", "Utfört arbete", Clock3],
  ["timbanker", "Era timbanker", Hourglass],
] as const;

export function AppShell({
  area,
  name,
  role,
  children,
}: {
  area: string;
  name: string;
  role: Role;
  children: ReactNode;
}) {
  const { customerId } = useParams({ strict: false });
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const navigation = {
    className:
      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground data-[status=active]:bg-primary data-[status=active]:text-primary-foreground [&_svg]:size-4",
    activeOptions: { exact: true, includeHash: true },
    onClick: () => setOpen(false),
  };

  return (
    <div
      className="min-h-dvh bg-muted/30 md:grid md:grid-cols-[14rem_minmax(0,1fr)] md:grid-rows-[4rem_1fr]"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          document.getElementById("menu-button")?.focus();
        }
      }}
    >
      <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b bg-background px-4 md:col-span-2 md:gap-0 md:px-0">
        <Button
          id="menu-button"
          disabled={!hydrated}
          className="md:hidden"
          variant="outline"
          size="icon"
          aria-label="Meny"
          aria-expanded={open}
          aria-controls="navigation"
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </Button>
        <div className="flex items-center gap-2 text-lg font-semibold tracking-tight md:h-full md:w-56 md:border-r md:px-6">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <BookOpen className="size-5" />
          </span>
          Timbank
        </div>
        <span className="hidden px-8 text-sm font-medium md:block">{area}</span>
        <div className="ml-auto flex min-w-0 items-center gap-3 md:pr-8">
          <span className="truncate text-sm text-muted-foreground">{name}</span>
          <SignOutButton role={role} />
        </div>
      </header>
      <nav
        id="navigation"
        aria-label="Huvudmeny"
        className={cn(
          "fixed inset-x-0 top-16 z-10 max-h-[calc(100dvh-4rem)] flex-col gap-1 overflow-y-auto border-b bg-background p-4 md:sticky md:flex md:h-[calc(100dvh-4rem)] md:border-r md:border-b-0",
          open ? "flex" : "hidden",
        )}
      >
        <p className="px-3 py-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          {role === "admin" ? "Administration" : area}
        </p>
        {role === "admin" ? (
          <>
            <Link {...navigation} to="/admin">
              <Users />
              Kunder
            </Link>
            <Link {...navigation} to="/admin/kunder/ny">
              <UserPlus />
              Skapa kund
            </Link>
            <Link {...navigation} to="/admin/administratorer">
              <UserRoundCog />
              Administratörer
            </Link>
            {customerId && (
              <>
                <p className="mt-4 border-t px-3 pt-5 pb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Vald kund
                </p>
                {sections.map(([hash, label, Icon]) => (
                  <Link
                    key={hash}
                    {...navigation}
                    to="/admin/kunder/$customerId"
                    params={{ customerId }}
                    hash={hash}
                  >
                    <Icon />
                    {label}
                  </Link>
                ))}
              </>
            )}
          </>
        ) : (
          portalSections.map(([hash, label, Icon]) => (
            <Link key={hash} {...navigation} to="/portal" hash={hash}>
              <Icon />
              {label}
            </Link>
          ))
        )}
      </nav>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 md:p-8">{children}</main>
    </div>
  );
}
