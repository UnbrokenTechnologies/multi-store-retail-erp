'use client';

import React, { useEffect, useState } from 'react';
import {
  Bell,
  Building2,
  ChevronRight,
  Grid,
  LogOut,
  MapPin,
  Menu,
  Monitor,
  Moon,
  Search,
  Sun,
  User,
} from 'lucide-react';
import { ERP_APPS, getAppUrl } from '@retail-erp/config';
import type { AppCode } from '@retail-erp/types';
import { apiFetch } from '../lib/api-client';
import { useErp } from '../providers/erp-context';
import { cn } from '../lib/cn';
import { Badge, Button, Input, Select } from './primitives';

export interface NavItem {
  key: string;
  label: string;
  icon: React.ReactNode;
}

interface StoreOption {
  id: string;
  code: string;
  location_id: string;
  locations?: { name: string; kind: string } | null;
}

interface RegisterOption {
  id: string;
  code: string;
  location_id: string;
}

export function ErpShell({
  appTitle,
  currentApp,
  navItems,
  activeNav,
  onSelectNav,
  breadcrumbs,
  onGlobalSearch,
  children,
}: {
  appTitle: string;
  currentApp: AppCode;
  navItems: NavItem[];
  activeNav: string;
  onSelectNav: (key: string) => void;
  breadcrumbs?: string[];
  onGlobalSearch?: (query: string) => void;
  children: React.ReactNode;
}) {
  const { user, darkMode, toggleDarkMode, logout, selection, setSelection } = useErp();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [appsOpen, setAppsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [registers, setRegisters] = useState<RegisterOption[]>([]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void Promise.all([
      apiFetch<StoreOption[]>('/stores').catch(() => []),
      apiFetch<RegisterOption[]>('/registers').catch(() => []),
    ]).then(([st, reg]) => {
      if (!active) return;
      setStores(st);
      setRegisters(reg);
      if (!selection.locationId && st.length > 0) {
        setSelection({ locationId: st[0].location_id });
      }
      if (!selection.registerId && reg.length > 0) {
        setSelection({ registerId: reg[0].id });
      }
    });
    return () => {
      active = false;
    };
  }, [user, selection.locationId, selection.registerId, setSelection]);

  const allowedApps = user?.allowedApps ?? [currentApp];
  const filteredRegisters = registers.filter(
    (r) => !selection.locationId || r.location_id === selection.locationId,
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#0B1120] text-[#0F172A] dark:text-slate-100">
      <aside
        className={cn(
          'border-r border-slate-800 bg-[#0F172A] text-slate-100 flex flex-col transition-all duration-200 shrink-0',
          sidebarOpen ? 'w-64' : 'w-16',
        )}
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-slate-800/90">
          {sidebarOpen && (
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="h-7 w-7 rounded-md bg-[#2563EB] flex items-center justify-center font-bold text-white text-xs shrink-0">
                RE
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-sm tracking-tight truncate text-white">
                  {appTitle}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 truncate">
                  Multi-Store Retail ERP
                </div>
              </div>
            </div>
          )}
          <button
            type="button"
            aria-label="Toggle sidebar"
            onClick={() => setSidebarOpen((p) => !p)}
            className="p-1.5 rounded-md hover:bg-slate-800 text-slate-300 cursor-pointer"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 px-2.5 py-3 overflow-y-auto">
          {sidebarOpen && (
            <div className="px-2.5 pb-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
              Operations
            </div>
          )}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const active = item.key === activeNav;
              return (
                <button
                  key={item.key}
                  type="button"
                  title={item.label}
                  onClick={() => onSelectNav(item.key)}
                  className={cn(
                    'w-full flex items-center gap-3 px-3 py-2 rounded-md text-[13px] transition-colors cursor-pointer',
                    active
                      ? 'bg-[#2563EB] text-white font-medium shadow-xs'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white',
                  )}
                >
                  <span className="shrink-0">{item.icon}</span>
                  {sidebarOpen && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        {sidebarOpen && user && (
          <div className="p-3.5 border-t border-slate-800 bg-slate-900/60">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Building2 className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
              <span className="truncate font-medium text-slate-200">{user.companyName}</span>
            </div>
            <div className="mt-1.5 font-medium text-xs text-slate-100 truncate">
              {user.employeeName}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {user.roles.join(', ') || 'Authorized Employee'}
            </div>
          </div>
        )}
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 px-5 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-4 min-w-0">
            <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-600 dark:text-slate-300">{appTitle}</span>
              {(breadcrumbs ?? [activeNav]).map((crumb) => (
                <React.Fragment key={crumb}>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  <span className="font-semibold text-[#0F172A] dark:text-slate-100 capitalize">
                    {crumb.replace('-', ' ')}
                  </span>
                </React.Fragment>
              ))}
            </div>

            <div className="relative w-60 hidden lg:block">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
              <Input
                value={globalQuery}
                onChange={(e) => {
                  setGlobalQuery(e.target.value);
                  onGlobalSearch?.(e.target.value);
                }}
                placeholder="Search SKU, invoice, module..."
                className="h-8 pl-8 text-xs bg-slate-50 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Store Switcher (filtered to authorized stores/locations) */}
            {user && (stores.length > 0 || user.locationIds.length > 0) && (
              <div className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400 hidden sm:block" />
                <Select
                  aria-label="Active store"
                  value={selection.locationId ?? ''}
                  onChange={(e) => {
                    const nextLoc = e.target.value || null;
                    const firstReg = registers.find((r) => r.location_id === nextLoc)?.id ?? null;
                    setSelection({ locationId: nextLoc, registerId: firstReg });
                  }}
                  className="h-8 w-44 text-xs"
                >
                  {stores.length > 0
                    ? stores.map((st) => (
                        <option key={st.id} value={st.location_id}>
                          {st.code} · {st.locations?.name ?? 'Store'}
                        </option>
                      ))
                    : user.locationIds.map((loc) => (
                        <option key={loc} value={loc}>
                          Store: {loc.slice(0, 8)}
                        </option>
                      ))}
                </Select>
              </div>
            )}

            {/* Billing Counter Selector */}
            {user && filteredRegisters.length > 0 && (
              <div className="hidden xl:flex items-center gap-1.5">
                <Monitor className="h-3.5 w-3.5 text-slate-400" />
                <Select
                  aria-label="Active billing counter"
                  value={selection.registerId ?? ''}
                  onChange={(e) => setSelection({ registerId: e.target.value || null })}
                  className="h-8 w-32 text-xs"
                >
                  {filteredRegisters.map((reg) => (
                    <option key={reg.id} value={reg.id}>
                      {reg.code}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {/* Application Switcher */}
            <div className="relative">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setAppsOpen((p) => !p)}
                aria-label="Application switcher"
              >
                <Grid className="h-3.5 w-3.5 text-[#2563EB]" />
                <span className="hidden sm:inline">Switch App</span>
              </Button>
              {appsOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-2 z-50">
                  <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Authorized ERP Applications
                  </div>
                  {ERP_APPS.filter((app) => allowedApps.includes(app.code)).map((app) => (
                    <a
                      key={app.code}
                      href={getAppUrl(app.code)}
                      className={cn(
                        'block rounded-md px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors',
                        app.code === currentApp &&
                          'bg-blue-50/70 dark:bg-blue-950/50 text-[#2563EB]',
                      )}
                    >
                      <div className="font-semibold text-xs flex items-center justify-between">
                        <span>{app.name}</span>
                        <Badge variant={app.code === currentApp ? 'primary' : 'neutral'}>
                          :{app.defaultPort}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{app.description}</div>
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <Button
                size="sm"
                variant="ghost"
                aria-label="Notifications"
                title="Notifications"
                onClick={() => setNotifOpen((p) => !p)}
              >
                <Bell className="h-4 w-4" />
              </Button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-3 z-50 text-xs">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                    System Status
                  </div>
                  <div className="text-slate-500 space-y-1">
                    <div>Company: {user?.companyName ?? 'Single Company'}</div>
                    <div>Authorized Stores: {stores.length || user?.storeIds.length || 0}</div>
                    <div>Active Counter: {filteredRegisters.find((r) => r.id === selection.registerId)?.code ?? 'None'}</div>
                  </div>
                </div>
              )}
            </div>

            <Button
              size="sm"
              variant="ghost"
              onClick={toggleDarkMode}
              aria-label="Toggle theme"
              title="Toggle light/dark mode"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            {user && (
              <div className="flex items-center gap-2 pl-2 border-l border-[#E2E8F0] dark:border-slate-800">
                <div className="hidden sm:flex items-center gap-1.5 text-xs px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">
                  <User className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span className="font-medium">{user.employeeName}</span>
                </div>
                <Button size="sm" variant="outline" onClick={() => void logout()}>
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Sign out</span>
                </Button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
