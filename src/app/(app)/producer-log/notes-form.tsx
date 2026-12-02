
'use client';

import React, { useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { AppDataContext } from '@/context/app-data-context.tsx';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';

const LogSchema = z.object({
  notes: z.string().min(10, "Las notas deben tener al menos 10 caracteres."),
});

type LogFormValues = z.infer<typeof LogSchema>;

export function NotesForm() {
  const { addProducerLog } = React.useContext(AppDataContext);
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  
  const form = useForm<LogFormValues>({
    resolver: zodResolver(LogSchema),
    defaultValues: { notes: '' },
  });

  const watchedNotes = form.watch('notes') || '';
  const charCount = watchedNotes.trim().length;
  const todayLabel = new Date().toLocaleDateString('es-AR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const onSubmit = (data: LogFormValues) => {
    startTransition(() => {
      addProducerLog({
        date: new Date().toISOString(),
        notes: data.notes,
      });

      toast({
        title: "¡Nota Guardada!",
        description: "Su observación ha sido registrada en la bitácora.",
      });

      form.reset();
    });
  };

  return (
    <Card className="w-full shadow-xs border-stone-200/90 dark:border-stone-800 bg-white dark:bg-card">
      <CardHeader className="px-4 sm:px-6 py-4 border-b border-stone-100 dark:border-stone-800/80">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <CardTitle className="text-base sm:text-lg font-bold text-[#0D2618] dark:text-foreground">
              Observaciones Personales
            </CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              Anote problemas, decisiones, ideas o recordatorios del campo.
            </CardDescription>
          </div>
          <span className="shrink-0 text-[11px] font-mono tabular-nums font-semibold px-2 py-0.5 rounded-md bg-[#FAF9F6] dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 text-stone-600 dark:text-stone-400">
            {todayLabel}
          </span>
        </div>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <CardContent className="p-4 sm:p-6">
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem className="space-y-1.5">
                  <FormLabel className="font-semibold text-[11px] text-stone-600 dark:text-stone-400 uppercase tracking-wider block">
                    Notas del Día
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Ej. Revisar el sistema de riego del sector B, parece haber una fuga. Llamar al técnico mañana..."
                      className="resize-y min-h-[120px] text-sm bg-[#FAF9F6] dark:bg-stone-950 border-stone-200/90 dark:border-stone-800 focus-visible:bg-white dark:focus-visible:bg-stone-950"
                      {...field}
                      disabled={isPending}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </CardContent>
          <CardFooter className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 bg-[#FAF9F6] dark:bg-stone-900/40 border-t border-stone-200/80 dark:border-stone-800 px-4 sm:px-6 py-3.5 rounded-b-xl">
            <span className="text-[11px] font-mono tabular-nums text-stone-500 dark:text-stone-400">
              {charCount < 10
                ? `${charCount}/10 caracteres mín.`
                : `${charCount} caracteres`}
            </span>
            <Button
              type="submit"
              disabled={isPending}
              className="h-10 px-5 font-semibold text-sm w-full sm:w-auto"
            >
              {isPending ? 'Guardando...' : 'Guardar Nota'}
            </Button>
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}
