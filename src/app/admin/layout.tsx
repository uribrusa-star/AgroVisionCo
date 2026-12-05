'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { Loader2, LogOut, ShieldAlert, KeyRound, Mail, Bell, Save, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { auth } from '@/lib/firebase';
import { signOut } from 'firebase/auth';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { currentUser, setCurrentUser, isClient, loading } = React.useContext(AppDataContext);
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();

  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [accountName, setAccountName] = useState('');
  const [accountEmail, setAccountEmail] = useState('');
  const [notificationEmail, setNotificationEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [isSavingAccount, setIsSavingAccount] = useState(false);

  const openAccountModal = () => {
    if (!currentUser) return;
    setAccountName(currentUser.name || 'Admin');
    setAccountEmail(currentUser.email || '');
    setNotificationEmail(currentUser.notificationEmail || currentUser.email || '');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPasswords(false);
    setIsAccountOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword && newPassword !== confirmPassword) {
      toast({
        title: 'Las contraseñas no coinciden',
        description: 'Verifique que la nueva contraseña y su confirmación sean iguales.',
        variant: 'destructive',
      });
      return;
    }

    setIsSavingAccount(true);
    try {
      const res = await fetch('/api/admin/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: accountName,
          email: accountEmail,
          notificationEmail,
          currentPassword: currentPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({
          title: 'No se pudo actualizar',
          description: data.error || 'Verifique los datos ingresados.',
          variant: 'destructive',
        });
        return;
      }

      if (data.user) {
        setCurrentUser(data.user, false);
      }
      toast({
        title: 'Cuenta actualizada',
        description: 'El correo y las credenciales de administrador se guardaron correctamente.',
      });
      setIsAccountOpen(false);
    } catch {
      toast({
        title: 'Error de conexión',
        description: 'No se pudo conectar con el servidor.',
        variant: 'destructive',
      });
    } finally {
      setIsSavingAccount(false);
    }
  };

  useEffect(() => {
    if (isClient && !loading) {
      if (!currentUser) {
        router.replace('/login');
      } else if (currentUser.role !== 'SuperAdmin') {
        router.replace('/dashboard');
      }
    }
  }, [isClient, loading, currentUser, router, pathname]);

  const handleLogout = async () => {
    if (typeof window !== 'undefined') {
      try {
        setCurrentUser(null, false);
        await signOut(auth).catch(() => {});
        await fetch('/api/logout', { method: 'POST' }).catch(() => {});
      } catch (error) {
        console.error('Error logging out:', error);
      } finally {
        window.localStorage.clear();
        window.sessionStorage.clear();
        window.location.replace('/login');
      }
    }
  };

  if (!isClient || loading || !currentUser || currentUser.role !== 'SuperAdmin') {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-100/70 dark:bg-stone-950 p-4">
        <Loader2 className="h-10 w-10 animate-spin text-[#2d4a22] dark:text-emerald-400" />
        <p className="mt-4 text-[#2d4a22] dark:text-emerald-400 font-medium">Verificando credenciales de administrador...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100/70 dark:bg-stone-950 transition-colors duration-300 flex flex-col">
      {/* Top Navbar */}
      <header className="bg-white dark:bg-stone-900 border-b border-slate-200 dark:border-stone-800 sticky top-0 z-50 shadow-sm transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-6 w-6 text-[#2d4a22] dark:text-emerald-400" />
              <span className="font-headline font-bold text-lg sm:text-xl text-[#2d4a22] dark:text-emerald-400">
                AgroVista <span className="text-stone-500 dark:text-stone-400 font-normal">| SuperAdmin</span>
              </span>
            </div>
            
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={openAccountModal}
                className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-stone-950 hover:border-[#0D2618]/40 transition-colors cursor-pointer text-right"
                title="Configurar correo y contraseña de Administrador"
              >
                <div className="hidden sm:block">
                  <p className="text-xs font-bold text-[#0D2618] dark:text-stone-100 leading-tight">{currentUser.name}</p>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-tight mt-0.5">
                    {currentUser.notificationEmail || currentUser.email}
                  </p>
                </div>
                <span className="w-7 h-7 rounded-lg bg-[#0D2618]/10 dark:bg-emerald-950/60 text-[#0D2618] dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <KeyRound className="h-3.5 w-3.5" />
                </span>
              </button>
              <Button variant="ghost" size="icon" onClick={handleLogout} className="text-stone-500 dark:text-stone-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40">
                <LogOut className="h-5 w-5" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {children}
      </main>

      {/* Modal Cuenta y Seguridad del Administrador */}
      <Dialog open={isAccountOpen} onOpenChange={setIsAccountOpen}>
        <DialogContent className="w-[95vw] sm:max-w-md p-0 overflow-hidden rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-card [&>button]:text-white/80 [&>button]:hover:text-white">
          <DialogHeader className="p-4 sm:p-5 bg-[#0D2618] text-white space-y-1 text-left">
            <DialogTitle className="text-base font-bold text-white flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-emerald-300" />
              Cuenta de Administrador
            </DialogTitle>
            <DialogDescription className="text-xs text-emerald-100/75">
              Edite su correo de acceso, el correo donde recibe notificaciones y su contraseña.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveAccount}>
            <div className="p-4 sm:p-5 space-y-3.5 max-h-[70vh] overflow-y-auto">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                  Nombre
                </Label>
                <Input
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="Nombre del administrador"
                  required
                  disabled={isSavingAccount}
                  className="h-9 text-sm bg-white dark:bg-stone-950"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400 flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" />
                  Correo de Acceso (Login)
                </Label>
                <Input
                  type="email"
                  value={accountEmail}
                  onChange={(e) => setAccountEmail(e.target.value)}
                  placeholder="tu-correo@gmail.com"
                  required
                  disabled={isSavingAccount}
                  className="h-9 text-sm bg-white dark:bg-stone-950"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400 flex items-center gap-1.5">
                    <Bell className="h-3.5 w-3.5" />
                    Correo de Notificaciones y Alertas
                  </Label>
                  {accountEmail && notificationEmail !== accountEmail && (
                    <button
                      type="button"
                      onClick={() => setNotificationEmail(accountEmail)}
                      className="text-[11px] font-semibold text-[#0D2618] dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Usar el mismo
                    </button>
                  )}
                </div>
                <Input
                  type="email"
                  value={notificationEmail}
                  onChange={(e) => setNotificationEmail(e.target.value)}
                  placeholder="correo-alertas@gmail.com"
                  required
                  disabled={isSavingAccount}
                  className="h-9 text-sm bg-white dark:bg-stone-950"
                />
                <p className="text-[11px] text-muted-foreground">
                  Aquí llegarán las alertas climáticas y avisos del sistema.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-400">
                    Cambiar Contraseña (opcional)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPasswords(!showPasswords)}
                    className="text-[11px] text-stone-500 hover:text-stone-800 flex items-center gap-1 cursor-pointer"
                  >
                    {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showPasswords ? 'Ocultar' : 'Ver'}
                  </button>
                </div>

                <Input
                  type={showPasswords ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Contraseña actual"
                  disabled={isSavingAccount}
                  className="h-9 text-sm bg-white dark:bg-stone-950"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input
                    type={showPasswords ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nueva contraseña (mín. 6)"
                    disabled={isSavingAccount}
                    className="h-9 text-sm bg-white dark:bg-stone-950"
                  />
                  <Input
                    type={showPasswords ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirmar nueva"
                    disabled={isSavingAccount}
                    className="h-9 text-sm bg-white dark:bg-stone-950"
                  />
                </div>
              </div>
            </div>

            <DialogFooter className="flex-row justify-end gap-2 px-4 sm:px-5 py-3 bg-[#FAF9F6] dark:bg-stone-900/40 border-t border-stone-200/80 dark:border-stone-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsAccountOpen(false)}
                disabled={isSavingAccount}
                className="h-9 px-4 text-xs font-semibold"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSavingAccount}
                className="h-9 px-4 text-xs font-semibold gap-1.5"
              >
                {isSavingAccount ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {isSavingAccount ? 'Guardando...' : 'Guardar Cambios'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
