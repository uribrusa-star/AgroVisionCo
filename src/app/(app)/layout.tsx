'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { HardHat, Leaf, LayoutDashboard, Check, Loader2, PackageSearch, Menu, Building, LogOut, LineChart, Map, KeyRound, Package, BookUser, ClipboardCheck, User as UserIcon, Mail, QrCode, ShieldAlert } from 'lucide-react';
import React, { useEffect, useState, useTransition } from 'react';
import Image from 'next/image';
import { useForm } from 'react-hook-form';
import { ForegroundNotificationListener } from '@/components/ForegroundNotificationListener';
import { NotificationBell } from '@/components/notification-bell';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { MobileBottomNav } from '@/components/mobile-bottom-nav';
import { cn, getRoleAvatar } from '@/lib/utils';
import { canUserManageAttendance, isFeatureEnabled, ROUTE_FEATURE_MAP } from '@/lib/types';
import { UserCredentialDialog } from '@/components/user-credential-dialog';


import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarTrigger,
  SidebarFooter,
  SidebarMenuBadge,
  SidebarInset,
  useSidebar,
} from '@/components/ui/sidebar';
import { StrawberryIcon, NotebookPen } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { UploadQueueProvider } from '@/context/upload-queue-context';
import { ConnectivityBanner } from '@/components/connectivity-banner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"


const allNavItems = [
  { href: '/dashboard', label: 'Panel de Control', icon: LayoutDashboard, roles: ['Productor', 'Ingeniero Agronomo', 'Encargado'] },
  { href: '/establishment', label: 'Establecimiento', icon: Building, roles: ['Productor', 'Ingeniero Agronomo', 'Encargado'] },
  { href: '/map', label: 'Mapa', icon: Map, roles: ['Productor', 'Ingeniero Agronomo', 'Encargado'] },
  { href: '/engineer-log', label: 'Bitácora del Agrónomo', icon: Leaf, roles: ['Productor', 'Ingeniero Agronomo', 'Encargado'] },
  { href: '/data-entry', label: 'Entrada de Datos', icon: StrawberryIcon, roles: ['Productor', 'Encargado'] },
  { href: '/traceability', label: 'Trazabilidad', icon: PackageSearch, roles: ['Productor', 'Ingeniero Agronomo', 'Encargado'] },
  { href: '/predictions', label: 'Predicciones', icon: LineChart, roles: ['Productor', 'Ingeniero Agronomo'] },
  { href: '/tasks', label: 'Tareas', icon: ClipboardCheck, roles: ['Productor', 'Ingeniero Agronomo', 'Encargado'] },
  { href: '/producer-log', label: 'Bitácora del Productor', icon: NotebookPen, roles: ['Productor'] },
  { href: '/contact-requests', label: 'Solicitudes', icon: Mail, roles: ['SuperAdmin'] },
  { href: '/collectors', label: 'Recolectores', icon: HardHat, roles: ['Productor', 'Encargado'] },
  { href: '/packers', label: 'Embaladores', icon: Package, roles: ['Productor', 'Encargado'] },
  { href: '/users', label: 'Usuarios', icon: BookUser, roles: ['Productor'] },
  { href: '/attendance', label: 'Control de Asistencia', icon: QrCode, roles: ['Productor'] },
];

function UserMenu() {
  const { currentUser, attendanceLogs } = React.useContext(AppDataContext);
  
  if(!currentUser) return null;

  const isPresent = (attendanceLogs || []).some(l => 
    l.status === 'in_progress' && 
    ((currentUser.id && l.personnelId === currentUser.id) ||
     (currentUser.dni && l.dni === currentUser.dni) ||
     (l.personnelName && currentUser.name && l.personnelName.trim().toLowerCase() === currentUser.name.trim().toLowerCase()))
  );
  
  return (
      <Button variant="ghost" className="flex items-center gap-2 p-1 md:gap-3 md:pl-5 md:pr-2 md:py-2 h-10 md:h-12 rounded-full md:border md:border-primary/40 hover:bg-muted" asChild>
          <Link href="/profile">
            <div className="text-right hidden sm:block">
                <p className="text-xs text-muted-foreground leading-tight mb-0.5">{currentUser?.role || ''}</p>
                <p className="text-sm font-medium text-foreground leading-tight">{currentUser?.name || 'Usuario'}</p>
            </div>
            <div className="relative">
              <Avatar className="h-8 w-8">
                  <AvatarImage src={getRoleAvatar(currentUser?.role)} alt="" />
                  <AvatarFallback>{currentUser?.name?.charAt(0) || 'U'}</AvatarFallback>
              </Avatar>
              <span 
                className={cn(
                  "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-background",
                  isPresent ? "bg-emerald-500 animate-pulse" : "bg-slate-400 dark:bg-slate-500"
                )}
                title={isPresent ? "Presente en finca (activo)" : "Ausente de finca"}
              />
            </div>
          </Link>
      </Button>
  )
}

function AppSidebarNav({ navItems, pathname, pendingTasksCount, handleReset }: { navItems: typeof allNavItems, pathname: string, pendingTasksCount: number, handleReset: () => void }) {
  const { isMobile, setOpenMobile } = useSidebar();

  const handleNavClick = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  return (
    <Sidebar collapsible='icon' className="bg-background border-r !top-16 !h-[calc(100svh-4rem)]">
      <SidebarContent className="pt-4">
        <SidebarMenu>
          {navItems.map((item) => (
            <SidebarMenuItem key={item.href}>
              <SidebarMenuButton
                asChild
                isActive={pathname === item.href}
                tooltip={item.label}
                className="group-data-[collapsible=icon]:mx-auto"
                onClick={handleNavClick}
              >
                <Link href={item.href} className="flex items-center gap-2 w-full font-medium group-data-[collapsible=icon]:!justify-center">
                  <item.icon className="w-5 h-5 shrink-0 text-primary" strokeWidth={2.5} />
                  <span className="group-data-[collapsible=icon]:hidden">{item.label}</span>
                </Link>
              </SidebarMenuButton>
              {item.href === '/tasks' && pendingTasksCount > 0 && (
                <SidebarMenuBadge>{pendingTasksCount}</SidebarMenuBadge>
              )}
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarContent>
      <SidebarFooter className="p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Cerrar Sesión" onClick={handleReset} className="group-data-[collapsible=icon]:mx-auto">
              <button className="w-full text-destructive hover:text-destructive hover:bg-destructive/10 flex items-center gap-2">
                <LogOut className="w-5 h-5 shrink-0" />
                <span className="group-data-[collapsible=icon]:hidden">Cerrar Sesión</span>
              </button>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <div className="mt-4 pt-2 border-t flex flex-col items-center gap-1 text-center text-[10px] text-muted-foreground group-data-[collapsible=icon]:hidden">
          <Link href="/terminos" onClick={handleNavClick} className="hover:underline hover:text-foreground">Términos y Condiciones</Link>
          <Link href="/privacidad" onClick={handleNavClick} className="hover:underline hover:text-foreground">Privacidad (Ley 25.326)</Link>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

function AppLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { currentUser, setCurrentUser, isClient, loading, tasks, establishmentData } = React.useContext(AppDataContext);
  const router = useRouter();

  const [showResetButton, setShowResetButton] = useState(false);
  const [isCredentialDialogOpen, setIsCredentialDialogOpen] = useState(false);

  useEffect(() => {
    if (isClient && !loading) {
      if (!currentUser) {
        router.replace('/');
      } else if (currentUser.role === 'SuperAdmin') {
        router.replace('/admin');
      }
    }
  }, [isClient, loading, currentUser, router]);

  useEffect(() => {
    let timeout: NodeJS.Timeout;
    if (loading) {
      timeout = setTimeout(() => setShowResetButton(true), 8000);
    } else {
      setShowResetButton(false);
    }
    return () => clearTimeout(timeout);
  }, [loading]);

  const handleReset = async () => {
    if (typeof window !== 'undefined') {
      try {
        setCurrentUser(null, false);
        await signOut(auth).catch(() => {});
        await fetch('/api/logout', { method: 'POST' }).catch(() => {});
      } catch (e) {
        console.error("Error signing out:", e);
      } finally {
        sessionStorage.clear();
        localStorage.clear();
        window.location.replace('/login');
      }
    }
  };

  const pendingTasksCount = React.useMemo(() => {
    if (!tasks || !currentUser) return 0;
    return tasks.filter(t => t.status === 'pendiente').length;
  }, [tasks, currentUser]);


  if (!isClient || loading || !currentUser) {
    return (
        <div className="flex flex-col items-center justify-center min-h-screen p-4 bg-background">
          <div className="flex flex-col items-center gap-4 text-center max-w-sm">
            <Loader2 className="w-10 h-10 animate-spin text-primary" />
            <p className="text-sm font-medium text-muted-foreground">Cargando aplicación...</p>
            {showResetButton && (
              <div className="mt-4 p-4 border rounded-lg bg-muted/50 text-xs text-muted-foreground animate-fade-in space-y-3">
                <p>
                  Si esto tarda demasiado, puede haber un problema de conexión o con el almacenamiento del navegador.
                </p>
                <div className="flex flex-col gap-2">
                   <Button variant="outline" onClick={() => window.location.reload()}>
                      Reintentar Conexión
                   </Button>
                   <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={handleReset}>
                      Omitir y Reiniciar Sesión
                   </Button>
                </div>
              </div>
            )}
          </div>
        </div>
    );
  }
  
  const canAccessAttendance = canUserManageAttendance(currentUser, establishmentData) && isFeatureEnabled(establishmentData, 'attendance');

  const navItems = allNavItems.filter(item => {
    if (item.href === '/attendance') {
      return canAccessAttendance;
    }
    const featureKey = ROUTE_FEATURE_MAP[item.href];
    if (featureKey && !isFeatureEnabled(establishmentData, featureKey)) {
      return false;
    }
    return item.roles.includes(currentUser.role);
  });

  const isProductor = currentUser.role === 'Productor';
  const isPaywalled = isProductor && (currentUser.subscriptionStatus === 'past_due' || currentUser.subscriptionStatus === 'canceled');
  const allowedPaywallRoutes = ['/profile', '/establishment'];
  const showPaywallBlocker = isPaywalled && !allowedPaywallRoutes.includes(pathname);

  // Verificación de acceso a módulo SaaS
  const currentRouteFeature = ROUTE_FEATURE_MAP[pathname];
  const isFeatureBlocked = currentUser.role !== 'SuperAdmin' && currentRouteFeature && !isFeatureEnabled(establishmentData, currentRouteFeature);

  return (
      <SidebarProvider defaultOpen={true} className="flex-col">
          <ConnectivityBanner />
          <header className="flex h-16 shrink-0 items-center justify-between border-b bg-sidebar px-4 md:px-6 sticky top-0 z-40">
              <div className="flex items-center gap-4">
                <SidebarTrigger className="shrink-0" />
                <Link href="/dashboard" className="flex items-center gap-2">
                  <Image src="/logo.png" alt="AgroVista Logo" width={32} height={32} className="shrink-0" />
                  <span className="text-xl font-bold hidden sm:inline-block">AgroVista</span>
                </Link>
              </div>
              <div className="flex items-center gap-2 md:gap-3">
                {canAccessAttendance ? (
                  <Button
                    variant="outline"
                    size="sm"
                    asChild
                    className="h-9 px-2.5 sm:px-3 text-xs gap-1.5 border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-full font-medium shadow-2xs"
                  >
                    <Link href="/attendance">
                      <QrCode className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="hidden sm:inline">Asistencia</span>
                    </Link>
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsCredentialDialogOpen(true)}
                    className="h-9 px-2.5 sm:px-3 text-xs gap-1.5 border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-full font-medium shadow-2xs"
                  >
                    <QrCode className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="hidden sm:inline">Mi Credencial</span>
                  </Button>
                )}
                <NotificationBell />
                <UserMenu />
              </div>
          </header>

          <div className="flex flex-1 w-full min-w-0">
            <AppSidebarNav 
              navItems={navItems} 
              pathname={pathname} 
              pendingTasksCount={pendingTasksCount} 
              handleReset={handleReset} 
            />

            <SidebarInset className={cn("flex-1 min-w-0 overflow-x-hidden bg-muted/20", currentUser.bottomNavEnabled !== false && "pb-16 md:pb-0")}>
                <main className="p-3.5 sm:p-4 md:p-5 lg:p-6 max-w-7xl mx-auto w-full min-w-0 relative">
                  {showPaywallBlocker ? (
                    <div className="flex flex-col items-center justify-center h-[60vh] text-center px-4">
                      <div className="bg-background p-8 rounded-xl shadow-lg max-w-md border border-orange-200">
                        <PackageSearch className="w-16 h-16 text-orange-500 mx-auto mb-4" />
                        <h2 className="text-2xl font-bold mb-2">Suscripción Requerida</h2>
                        <p className="text-muted-foreground mb-6">
                          Su periodo de prueba ha finalizado o su suscripción está inactiva. Para continuar utilizando todas las herramientas de AgroVista, por favor active su suscripción.
                        </p>
                        <Button asChild className="w-full">
                          <Link href="/profile">Ir a Mi Suscripción</Link>
                        </Button>
                      </div>
                    </div>
                  ) : isFeatureBlocked ? (
                    <div className="flex flex-col items-center justify-center min-h-[55vh] text-center px-4">
                      <div className="bg-background p-8 rounded-2xl shadow-xl max-w-md border border-emerald-200/80 dark:border-emerald-800/60 space-y-4">
                        <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/70 flex items-center justify-center mx-auto text-emerald-700 dark:text-emerald-400">
                          <ShieldAlert className="w-7 h-7" />
                        </div>
                        <div>
                          <h2 className="text-xl font-bold text-foreground">Módulo no disponible</h2>
                          <p className="text-xs text-muted-foreground mt-1">
                            Este módulo no está habilitado actualmente en el plan de su establecimiento.
                          </p>
                        </div>
                        <div className="p-3.5 rounded-xl bg-muted/40 border border-border/50 text-xs text-muted-foreground text-left space-y-1">
                          <p className="font-semibold text-foreground">¿Querés activar este módulo?</p>
                          <p>Comunicate con el equipo de soporte o administración de AgroVista para solicitar la activación en tu cuenta.</p>
                        </div>
                        <Button asChild className="w-full bg-[#0D2618] hover:bg-[#153E26] text-white">
                          <Link href="/dashboard">Volver al Panel Principal</Link>
                        </Button>
                      </div>
                    </div>
                  ) : (
                    children
                  )}
                </main>
            </SidebarInset>
          </div>
          <MobileBottomNav user={currentUser} />

          <UserCredentialDialog
            isOpen={isCredentialDialogOpen}
            onOpenChange={setIsCredentialDialogOpen}
            user={currentUser}
          />
      </SidebarProvider>
  );
}


export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <UploadQueueProvider>
      <AppLayoutContent>
        {children}
      </AppLayoutContent>
    </UploadQueueProvider>
  );
}