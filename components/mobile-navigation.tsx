"use client";

import { House, Menu, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useCart } from "@/hooks/use-cart";

function WhatsAppIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 text-emerald-700" fill="currentColor">
      <path
        fillRule="evenodd"
        d="M12 1a11 11 0 1 1-5.4 20.58L1 23l1.5-5.52A11 11 0 0 1 12 1Zm0 2a9 9 0 0 0-7.57 13.87l.23.36-.83 3.01 3.07-.8.35.21A9 9 0 1 0 12 3Z"
      />
      <path d="M8.2 6.8c-.5 0-1.7 1.2-1.7 2.7 0 2.8 4.3 7.8 8 7.8 1.5 0 2.9-.9 3-2.3.03-.3 0-.5-.3-.65l-2.5-1.2c-.32-.15-.51-.1-.7.15l-1 1.2c-.14.18-.3.21-.57.09a9 9 0 0 1-3.1-2.8c-.16-.25-.13-.4.04-.58l.81-1c.14-.21.2-.39.09-.65L9.15 7.1c-.16-.36-.45-.3-.95-.3Z" />
    </svg>
  );
}

const links = [
  { label: "Home", href: "/", icon: House },
  { label: "Categories", href: "/products#product-categories-heading", icon: Menu },
  { label: "WhatsApp", href: "https://wa.me/201550034955", icon: WhatsAppIcon },
  { label: "Cart", href: "/cart", icon: ShoppingCart },
];

export function MobileNavigation() {
  const pathname = usePathname();
  const { totalItems } = useCart();

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 grid h-[var(--mobile-nav-height)] grid-cols-4 gap-1 rounded-t-3xl border-t border-[var(--color-line)] bg-[#fffaf2]/95 px-2 pt-1.5 pb-[calc(env(safe-area-inset-bottom)+0.375rem)] text-[var(--color-muted)] shadow-[0_-6px_24px_rgba(79,52,18,0.10)] backdrop-blur-xl md:hidden"
    >
      {links.map(({ label, href, icon: Icon }) => {
        const active = pathname === href.split("#")[0];
        const content = (
          <span
            className={`flex h-full flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-semibold transition-colors min-[360px]:text-xs ${
              active
                ? "bg-[linear-gradient(135deg,#b98a46_0%,#91652d_48%,#6a4a20_100%)] text-white shadow-[0_4px_10px_rgba(106,74,32,0.2)]"
                : "hover:bg-[var(--color-brand-soft)] active:bg-[var(--color-brand-soft)]"
            }`}
          >
            <span className="relative">
              <Icon aria-hidden="true" />
              {href === "/cart" && totalItems > 0 && (
                <span className="absolute -right-3 -top-1 min-w-4 rounded-full bg-[var(--color-strong)] px-1 text-center text-[10px] leading-4 font-bold text-white ring-1 ring-[#fffaf2]">
                  {totalItems}
                </span>
              )}
            </span>
            {label}
          </span>
        );

        return href.startsWith("https:") ? (
          <a key={href} href={href} target="_blank" rel="noopener noreferrer">{content}</a>
        ) : (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}>{content}</Link>
        );
      })}
    </nav>
  );
}
