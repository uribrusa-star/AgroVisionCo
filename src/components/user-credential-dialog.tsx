'use client';

import React, { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { UserCredentialView } from './user-credential-view';
import { AttendanceScannerDialog } from './attendance-scanner-dialog';
import type { User } from '@/lib/types';

interface UserCredentialDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  user?: User;
  onOpenScanner?: () => void;
}

export function UserCredentialDialog({
  isOpen,
  onOpenChange,
  user,
  onOpenScanner
}: UserCredentialDialogProps) {
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  const handleOpenScanner = () => {
    onOpenChange(false);
    if (onOpenScanner) {
      onOpenScanner();
    } else {
      setTimeout(() => {
        setIsScannerOpen(true);
      }, 120);
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-3xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-sm">
          <DialogHeader className="mb-3 text-left sm:text-center">
            <DialogTitle className="font-semibold text-lg sm:text-xl tracking-tight text-foreground">
              Credencial Digital de Acceso
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Presente este código QR ante el escáner de la finca para registrar su ingreso y salida.
            </DialogDescription>
          </DialogHeader>

          <UserCredentialView 
            user={user} 
            onOpenScanner={handleOpenScanner} 
          />
        </DialogContent>
      </Dialog>

      <AttendanceScannerDialog
        isOpen={isScannerOpen}
        onOpenChange={setIsScannerOpen}
      />
    </>
  );
}
