'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { PublicUser } from '../../lib/db/types';

const NAV = [
  { href: '/products', label: 'Catalogue' },
  { href: '/products/race-numbers', label: 'Race numbers' },
  { href: '/products/laser-cut', label: 'Laser' },
  { href: '/how-it-works', label: 'How it works' },
];

/**
 * Client shell for the header: mobile drawer, active-route highlighting and
 * the sign-out action. Session state itself is resolved on the server.
 */
export function UserMenu({ user }: { user: PublicUser | null }) {
  const [open, setOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const adminRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (adminRef.current && !adminRef.current.contains(e.target as Node)) {
        setAdminOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  }

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="flex items-center gap-1">
      <nav className="hidden items-center gap-1 lg:flex">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`mono-label px-3 py-2 transition-colors ${
              isActive(item.href) ? 'text-signal' : 'text-paper/60 hover:text-paper'
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="hidden items-center gap-2 border-l border-line pl-3 lg:flex">
        {user ? (
          <>
            <Link
              href="/account"
              className={`mono-label px-3 py-2 ${isActive('/account') ? 'text-signal' : 'text-paper/70 hover:text-paper'}`}
            >
              {user.full_name.split(' ')[0]}
            </Link>
            {user.role === 'admin' && (
              <div ref={adminRef} className="relative">
                <button
                  type="button"
                  onClick={() => setAdminOpen((v) => !v)}
                  aria-expanded={adminOpen}
                  aria-haspopup="menu"
                  className={`mono-label flex items-center gap-1.5 border border-line px-3 py-2 ${
                    isActive('/admin') ? 'border-signal text-signal' : 'text-paper/70 hover:border-paper/40'
                  }`}
                >
                  <span>Admin</span>
                  <span className="text-[10px] leading-none">{adminOpen ? '▴' : '▾'}</span>
                </button>
                {adminOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-50 mt-1 w-44 border border-line bg-ink-2 py-1 shadow-lg"
                  >
                    <Link
                      href="/admin"
                      role="menuitem"
                      onClick={() => setAdminOpen(false)}
                      className={`mono-label block px-3 py-2 text-xs ${
                        pathname === '/admin' ? 'text-signal' : 'text-paper/75 hover:bg-ink-3 hover:text-paper'
                      }`}
                    >
                      Dashboard
                    </Link>
                    <Link
                      href="/admin/products"
                      role="menuitem"
                      onClick={() => setAdminOpen(false)}
                      className={`mono-label block px-3 py-2 text-xs ${
                        isActive('/admin/products') ? 'text-signal' : 'text-paper/75 hover:bg-ink-3 hover:text-paper'
                      }`}
                    >
                      Products
                    </Link>
                    <Link
                      href="/admin/divisions"
                      role="menuitem"
                      onClick={() => setAdminOpen(false)}
                      className={`mono-label block px-3 py-2 text-xs ${
                        isActive('/admin/divisions') ? 'text-signal' : 'text-paper/75 hover:bg-ink-3 hover:text-paper'
                      }`}
                    >
                      Divisions
                    </Link>
                    <Link
                      href="/admin/users"
                      role="menuitem"
                      onClick={() => setAdminOpen(false)}
                      className={`mono-label block px-3 py-2 text-xs ${
                        isActive('/admin/users') ? 'text-signal' : 'text-paper/75 hover:bg-ink-3 hover:text-paper'
                      }`}
                    >
                      Users
                    </Link>
                  </div>
                )}
              </div>
            )}
            <button
              onClick={signOut}
              className="mono-label px-3 py-2 text-paper/50 transition-colors hover:text-danger cursor-pointer"
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <Link href="/login" className="mono-label px-3 py-2 text-paper/70 hover:text-paper">
              Sign in
            </Link>
            <Link
              href="/signup"
              className="mono-label bg-signal px-4 py-2 text-ink transition-colors hover:bg-signal-2"
            >
              Start a job
            </Link>
          </>
        )}
      </div>

      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Toggle menu"
        aria-expanded={open}
        className="flex h-10 w-10 items-center justify-center border border-line text-paper lg:hidden"
      >
        <span className="text-lg leading-none">{open ? '×' : '≡'}</span>
      </button>

      {open && (
        <div className="absolute inset-x-0 top-full z-50 border-b border-line bg-ink-2 p-4 lg:hidden">
          <div className="flex flex-col gap-1">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="mono-label border border-transparent px-3 py-3 text-paper/70 hover:border-line hover:text-paper"
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-3 border-t border-line pt-3">
              {user ? (
                <>
                  <Link href="/account" onClick={() => setOpen(false)} className="mono-label block px-3 py-3 text-paper/70">
                    Account · {user.full_name}
                  </Link>
                  {user.role === 'admin' && (
                    <>
                      <Link href="/admin" onClick={() => setOpen(false)} className="mono-label block px-3 py-3 text-signal">
                        Admin console
                      </Link>
                      <Link href="/admin/products" onClick={() => setOpen(false)} className="mono-label block px-3 py-2 pl-6 text-paper/70 hover:text-paper">
                        Products
                      </Link>
                      <Link href="/admin/divisions" onClick={() => setOpen(false)} className="mono-label block px-3 py-2 pl-6 text-paper/70 hover:text-paper">
                        Divisions
                      </Link>
                      <Link href="/admin/users" onClick={() => setOpen(false)} className="mono-label block px-3 py-2 pl-6 text-paper/70 hover:text-paper">
                        Users
                      </Link>
                    </>
                  )}
                  <button
                    onClick={() => {
                      setOpen(false);
                      void signOut();
                    }}
                    className="mono-label block w-full px-3 py-3 text-left text-paper/50 cursor-pointer"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link href="/login" onClick={() => setOpen(false)} className="mono-label block px-3 py-3 text-paper/70">
                    Sign in
                  </Link>
                  <Link
                    href="/signup"
                    onClick={() => setOpen(false)}
                    className="mono-label mt-1 block bg-signal px-3 py-3 text-center text-ink"
                  >
                    Start a job
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
