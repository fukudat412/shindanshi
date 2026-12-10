"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function NavLink({ href, label }: { href: string; label: string }) {
  const pathname = usePathname();
  const isActive = pathname === href || pathname.startsWith(href + "/");

  return (
    <Link
      href={href}
      className={cn(
        "relative whitespace-nowrap px-2.5 py-2 text-sm font-medium transition-colors rounded-md",
        isActive
          ? "text-primary"
          : "text-muted-foreground hover:text-foreground hover:bg-muted"
      )}
    >
      {label}
      {isActive && (
        <span className="absolute bottom-0 left-2.5 right-2.5 h-0.5 bg-primary rounded-full" />
      )}
    </Link>
  );
}
