
'use client';

import React from 'react';
import { PageHeader } from "@/components/page-header";
import { YieldPredictionPanel } from './yield-prediction-panel';
import { AlertCircle } from 'lucide-react';
import { PredictionHistory } from './prediction-history';
import { PlantDiagnosisCard } from '../engineer-log/plant-diagnosis-card';
import { DiagnosisHistory } from '../engineer-log/diagnosis-history';
import { StrawberryExpertChat } from './strawberry-expert-chat';

export default function PredictionsPage() {
  return (
    <>
      <PageHeader
        title="Predicciones y Diagnósticos con IA"
        description="Utilice la IA para proyectar el rendimiento de sus lotes y para diagnosticar problemas de sanidad."
      />

      {/* Aviso discreto y compacto */}
      <div className="mb-5 px-3.5 py-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-900/60 flex items-start sm:items-center gap-2.5 text-amber-900 dark:text-amber-300">
        <AlertCircle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
        <p className="text-[11px] sm:text-xs leading-snug">
          <span className="font-semibold">Funcionalidad experimental:</span>{' '}
          <span className="text-amber-800/90 dark:text-amber-300/90">
            Los análisis se basan en los datos disponibles y modelos de IA. Tómelos como una guía y no como una garantía de resultados.
          </span>
        </p>
      </div>

      <div className="space-y-6">
        {/* 1. Chat Experto a ancho completo */}
        <div className="w-full">
          <StrawberryExpertChat />
        </div>

        {/* 2. Predicción y Diagnóstico lado a lado */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <YieldPredictionPanel />
          <PlantDiagnosisCard />
        </div>

        {/* 3. Historiales lado a lado */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <PredictionHistory />
          <DiagnosisHistory />
        </div>
      </div>
    </>
  );
}
