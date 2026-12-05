
'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import React, { useTransition, useContext, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { AppDataContext } from '@/context/app-data-context.tsx';
import { Loader2, ShieldCheck, Eye, EyeOff, ArrowLeft, KeyRound, Mail } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Checkbox } from '@/components/ui/checkbox';
import { signInWithCustomToken } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';


const LoginSchema = z.object({
  email: z.string().email("Por favor ingrese un correo válido."),
  password: z.string().min(1, "La contraseña es requerida."),
  rememberMe: z.boolean().default(false),
});

type LoginFormValues = z.infer<typeof LoginSchema>;

export default function LoginPage() {
  const { isClient, currentUser, loading, setCurrentUser, users } = useContext(AppDataContext);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showPassword, setShowPassword] = React.useState(false);
  const [showForgotModal, setShowForgotModal] = React.useState(false);
  const [redirectTimeout, setRedirectTimeout] = React.useState(false);
  const { toast } = useToast();

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(LoginSchema),
    defaultValues: { email: '', password: '', rememberMe: false },
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setRedirectTimeout(true);
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (isClient && currentUser) {
      if (currentUser.role === 'SuperAdmin') {
        router.replace('/admin');
      } else {
        router.replace('/dashboard');
      }
    }
  }, [isClient, currentUser, router]);

  const onSubmit = async (values: LoginFormValues) => {
    startTransition(async () => {
      
      try {
        const response = await fetch('/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...values }),
        });

        if (response.ok) {
          const result = await response.json();
          
          if (result.firebaseToken) {
            try {
              await signInWithCustomToken(auth, result.firebaseToken);
            } catch (firebaseAuthError) {
              console.error("Error autenticando cliente Firebase:", firebaseAuthError);
            }
          }

          setCurrentUser(result.user, values.rememberMe);
          toast({
              title: `¡Bienvenido de nuevo, ${result.user.name}!`,
              description: "Ha iniciado sesión correctamente.",
          });
          if (result.user.role === 'SuperAdmin') {
            router.push('/admin');
          } else {
            router.push('/dashboard');
          }
        } else {
          const errorData = await response.json().catch(() => ({}));
          const fallbackMsg =
            response.status >= 500
              ? `El servidor no respondió correctamente (error ${response.status}). Intente nuevamente en unos segundos.`
              : "Correo electrónico o contraseña incorrectos.";
          form.setError("root", { message: errorData.error || fallbackMsg });
        }
      } catch (error) {
        // Handle offline login fallback (using local users state)
        const offlineUser = users?.find(u => u.email?.toLowerCase() === values.email?.toLowerCase());
        if (offlineUser && offlineUser.password === values.password) {
            setCurrentUser(offlineUser, values.rememberMe);
            toast({
                title: "Modo sin conexión",
                description: "Sesión iniciada localmente. Los datos se sincronizarán al conectarse.",
            });
            if (offlineUser.role === 'SuperAdmin') {
              router.push('/admin');
            } else {
              router.push('/dashboard');
            }
        } else {
            form.setError("root", { message: "Error de red: Revise su conexión o asegúrese de que el usuario exista en el sistema offline."});
        }
      }
    });
  };

  // Only show loading screen during initial SSR hydration or while actively redirecting an authenticated user
  const isRedirecting = isClient && currentUser && !redirectTimeout;
  if (!isClient || isRedirecting) {
    return (
        <div className="flex flex-col items-center justify-center min-h-screen bg-background p-4">
            <div className="flex flex-col items-center gap-4">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="text-muted-foreground">Cargando aplicación...</p>
            </div>
        </div>
    );
  }

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center p-4 overflow-hidden">
      {/* Fondo fotográfico de producción con overlay verde oscuro AgTech sobrio */}
      <div className="absolute inset-0 z-0">
        {/* Versión móvil: perspectiva vertical más amplia y alejada sin recortar los surcos ni verse demasiado cerca */}
        <div className="block sm:hidden absolute inset-0">
          <Image
            src="/login-bg-mobile.webp"
            alt="Campo de producción de frutillas AgroVista"
            fill
            priority
            quality={85}
            className="object-cover object-center"
          />
        </div>
        {/* Versión escritorio: panorámica completa */}
        <div className="hidden sm:block absolute inset-0">
          <Image
            src="/login-bg.webp"
            alt="Campo de producción de frutillas AgroVista"
            fill
            priority
            quality={85}
            className="object-cover object-center"
          />
        </div>
        {/* Capa de contraste verde bosque oscuro y desenfoque sutil */}
        <div className="absolute inset-0 bg-[#071E12]/75 backdrop-blur-[1.5px]" />
      </div>

      {/* Botón Volver al Inicio (arriba a la izquierda) */}
      <div className="absolute top-4 left-4 sm:top-6 sm:left-6 z-20">
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/35 hover:bg-black/55 text-white/95 hover:text-white border border-white/20 backdrop-blur-md transition-all text-xs sm:text-sm font-medium shadow-md group"
          title="Volver a la página principal"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
          <span>Volver al inicio</span>
        </Link>
      </div>

      {/* Tarjeta de Login blanca limpia y destacada */}
      <Card className="relative z-10 w-full max-w-sm shadow-2xl border-0 sm:border sm:border-white/30 bg-white text-stone-900 rounded-2xl">
        <CardHeader className="text-center pb-4 pt-7">
          <div className="mx-auto mb-3">
            <Image src="/logo.png" alt="AgroVista Logo" width={56} height={56} priority />
          </div>
          <CardTitle className="text-2xl font-bold font-headline text-stone-900">Bienvenido a AgroVista</CardTitle>
          <CardDescription className="text-stone-500 text-xs sm:text-sm">Ingrese sus credenciales para acceder a su panel.</CardDescription>
        </CardHeader>
        <CardContent className="pt-0 pb-7">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              {form.formState.errors.root && (
                <Alert variant="destructive">
                  <AlertTitle>Error de inicio de sesión</AlertTitle>
                  <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
                </Alert>
              )}
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-stone-700">Correo Electrónico</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        placeholder="ejemplo@agrovista.co"
                        {...field}
                        disabled={isPending}
                        className="bg-stone-50/80 border-stone-200 focus:bg-white text-stone-900 rounded-lg text-sm"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-stone-700">Contraseña</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Input 
                          type={showPassword ? "text" : "password"} 
                          placeholder="••••••••" 
                          {...field} 
                          disabled={isPending} 
                          className="pr-10 bg-stone-50/80 border-stone-200 focus:bg-white text-stone-900 rounded-lg text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 focus:outline-none transition-colors"
                          tabIndex={-1}
                          title={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Fila de Recordarme y Olvidé mi contraseña */}
              <div className="flex items-center justify-between pt-1">
                <FormField
                  control={form.control}
                  name="rememberMe"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center space-x-2 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          disabled={isPending}
                        />
                      </FormControl>
                      <FormLabel className="text-xs text-stone-600 font-medium cursor-pointer">
                        Recordarme
                      </FormLabel>
                    </FormItem>
                  )}
                />
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="text-xs text-emerald-800 hover:text-emerald-950 font-semibold hover:underline transition-colors focus:outline-none"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>

              {/* Botón Iniciar Sesión en verde bosque corporativo */}
              <Button
                type="submit"
                className="w-full bg-[#0D2618] hover:bg-[#153E26] text-white font-bold py-5 rounded-xl transition-all duration-200 shadow-md text-sm mt-2"
                disabled={isPending}
              >
                {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {isPending ? 'Iniciando sesión...' : 'Iniciar Sesión'}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>

      {/* Leyenda de Seguridad en texto blanco/verde claro para alto contraste sobre el fondo */}
      <div className="relative z-10 mt-5 max-w-sm flex items-center justify-center gap-1.5 text-center text-xs text-emerald-100/90 px-3 drop-shadow-sm font-medium">
        <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
        <span>Conexión cifrada de grado bancario (SSL/TLS 1.3). Sus datos están 100% protegidos.</span>
      </div>

      {/* Modal de Asistencia y Recuperación de Contraseña (Opción A) */}
      <Dialog open={showForgotModal} onOpenChange={setShowForgotModal}>
        <DialogContent className="sm:max-w-md bg-white text-stone-900 rounded-2xl p-6 border-stone-200">
          <DialogHeader className="text-left space-y-2">
            <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-800 flex items-center justify-center mb-1">
              <KeyRound className="h-5 w-5" />
            </div>
            <DialogTitle className="text-lg font-bold text-stone-900">
              Recuperación de Acceso
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm text-stone-600 leading-relaxed">
              Por políticas de seguridad y confidencialidad de datos agrícolas de tu establecimiento, el restablecimiento de contraseñas es gestionado de manera centralizada.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-sm">
            <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/80 space-y-1">
              <p className="font-semibold text-stone-800 text-xs uppercase tracking-wider text-emerald-900">
                1. Contactar a tu Administrador
              </p>
              <p className="text-xs text-stone-600 leading-relaxed">
                Comunicate con el administrador o encargado general de tu establecimiento para que te reasigne una nueva contraseña temporal desde el panel de usuarios.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/80 space-y-1">
              <p className="font-semibold text-stone-800 text-xs uppercase tracking-wider text-emerald-900">
                2. Soporte Técnico AgroVista
              </p>
              <p className="text-xs text-stone-600 leading-relaxed">
                Si sos el titular de la cuenta o necesitás asistencia técnica directa:
              </p>
              <a
                href="mailto:contactoagrovision@gmail.com?subject=Solicitud%20de%20restablecimiento%20de%20contrase%C3%B1a"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:text-emerald-950 hover:underline pt-0.5"
              >
                <Mail className="h-3.5 w-3.5" />
                contactoagrovision@gmail.com
              </a>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="button"
              onClick={() => setShowForgotModal(false)}
              className="bg-[#0D2618] hover:bg-[#153E26] text-white font-medium rounded-lg text-xs px-5"
            >
              Entendido
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
