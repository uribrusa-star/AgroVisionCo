'use client';

import React, { useState } from "react";
import { ProductionForm } from "./production-form";
import { BatchHistory } from "../engineer-log/batch-history";
import { AppDataContext } from "@/context/app-data-context.tsx";
import { PackagingForm } from "./packaging-form";
import { CulturalPracticesLogForm } from "./cultural-practices-log-form";
import { CulturalPracticesHistory } from "./cultural-practices-history";
import { WeatherCard } from "@/components/weather-card";
import { TareCalculator } from "./tare-calculator";
import { ProductionPaymentHistory } from "../production-payment-history";
import { Scale, Package, Shovel, QrCode, ScanLine } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { UserCredentialDialog } from "@/components/user-credential-dialog";
import { AttendanceScannerDialog } from "@/components/attendance-scanner-dialog";
import { canUserManageAttendance } from "@/lib/types";

export default function DataEntryPage() {
  const { currentUser } = React.useContext(AppDataContext);
  const [showCalculator, setShowCalculator] = useState(false);
  
  if (!currentUser) return null; // Guard clause

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <>
      {/* Cabecera */}
      <div className="mb-5 sm:mb-6">
        <div className="flex flex-row items-center justify-between gap-2 sm:gap-3 mb-1.5">
          <h1 className="text-[17px] sm:text-2xl md:text-3xl font-bold text-foreground whitespace-nowrap shrink-0 leading-tight">
            Entrada de Datos
          </h1>
          <div className="min-w-0 shrink">
            <WeatherCard compact />
          </div>
        </div>

        <p className="text-muted-foreground text-sm sm:text-base">
          Registre datos de producción, embalaje, pagos y gestione los lotes.
        </p>
      </div>

      <div className="w-full max-w-7xl mx-auto space-y-6 sm:space-y-8">
        {/* 1. Lotes del Establecimiento primero */}
        <div>
          <BatchHistory />
        </div>

        {/* 2. 3 Accesos Rápidos (Producción, Embalaje, Labores) debajo de Lotes */}
        <div className="flex justify-center w-full">
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 w-full max-w-md">
            <button
              type="button"
              onClick={() => scrollToSection('section-production')}
              aria-label="Ir a Carga de Producción"
              title="Producción"
              className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl bg-white dark:bg-card border border-stone-200/90 dark:border-stone-800 hover:border-[#0D2618]/50 hover:bg-[#FAF9F6] dark:hover:bg-stone-900/70 shadow-2xs transition-all active:scale-[0.98] cursor-pointer group"
            >
              <span className="w-9 h-9 rounded-lg bg-[#0D2618]/[0.07] dark:bg-emerald-950/50 text-[#0D2618] dark:text-emerald-400 group-hover:bg-[#0D2618] group-hover:text-white dark:group-hover:bg-primary flex items-center justify-center transition-colors">
                <Scale className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <span className="text-xs sm:text-sm font-semibold text-[#0D2618] dark:text-stone-200">
                Producción
              </span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('section-packaging')}
              aria-label="Ir a Costo de Embalaje"
              title="Embalaje"
              className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl bg-white dark:bg-card border border-stone-200/90 dark:border-stone-800 hover:border-[#0D2618]/50 hover:bg-[#FAF9F6] dark:hover:bg-stone-900/70 shadow-2xs transition-all active:scale-[0.98] cursor-pointer group"
            >
              <span className="w-9 h-9 rounded-lg bg-[#0D2618]/[0.07] dark:bg-emerald-950/50 text-[#0D2618] dark:text-emerald-400 group-hover:bg-[#0D2618] group-hover:text-white dark:group-hover:bg-primary flex items-center justify-center transition-colors">
                <Package className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <span className="text-xs sm:text-sm font-semibold text-[#0D2618] dark:text-stone-200">
                Embalaje
              </span>
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('section-cultural')}
              aria-label="Ir a Labores Culturales"
              title="Labores Culturales"
              className="flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl bg-white dark:bg-card border border-stone-200/90 dark:border-stone-800 hover:border-[#0D2618]/50 hover:bg-[#FAF9F6] dark:hover:bg-stone-900/70 shadow-2xs transition-all active:scale-[0.98] cursor-pointer group"
            >
              <span className="w-9 h-9 rounded-lg bg-[#0D2618]/[0.07] dark:bg-emerald-950/50 text-[#0D2618] dark:text-emerald-400 group-hover:bg-[#0D2618] group-hover:text-white dark:group-hover:bg-primary flex items-center justify-center transition-colors">
                <Shovel className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <span className="text-xs sm:text-sm font-semibold text-[#0D2618] dark:text-stone-200">
                Labores
              </span>
            </button>
          </div>
        </div>

        {/* Sección 1: Formulario de Producción y (Calculadora o Historial) */}
        <div id="section-production" className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
            <div>
               <ProductionForm onToggleCalculator={() => setShowCalculator(!showCalculator)} showCalculator={showCalculator} />
            </div>
            {showCalculator ? (
                <div className="h-full">
                   <TareCalculator />
                </div>
            ) : (
                <div>
                   <ProductionPaymentHistory />
                </div>
            )}
        </div>

        {/* Historial (si la calculadora está ocupando el espacio superior) */}
        {showCalculator && (
            <div>
                <ProductionPaymentHistory />
            </div>
        )}

        {/* Sección 2: Embalaje */}
        <div id="section-packaging" className="scroll-mt-24">
          <PackagingForm />
        </div>

        {/* Sección 3: Labores Culturales */}
        <div id="section-cultural" className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
            <CulturalPracticesLogForm />
            <CulturalPracticesHistory />
        </div>
      </div>
    </>
  );
}
