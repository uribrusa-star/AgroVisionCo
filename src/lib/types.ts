export type UserRole = 'Productor' | 'Ingeniero Agronomo' | 'Encargado' | 'SuperAdmin';

export type ContactRequestStatus = 'pending' | 'contacted' | 'completed';

export type ContactRequest = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  location?: string;
  message?: string;
  createdAt: string;
  status: ContactRequestStatus;
  notes?: string;
};

export type PushNotification = {
  id: string;
  userId: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt: string;
  read: boolean;
};

export type User = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  dni?: string;
  notificationEmail?: string;
  avatar: string;
  role: UserRole;
  password?: string; // Legacy plaintext password
  passwordHash?: string; // Secure scrypt cryptographic hash
  fcmTokens?: string[];
  lastLoginAt?: string;
  
  // Subscription fields
  subscriptionStatus?: 'trial' | 'active' | 'past_due' | 'canceled';
  subscriptionExpiryDate?: string;
  subscriptionPrice?: number;
  mercadoPagoSubscriptionId?: string;
  subscriptionAutoRenew?: boolean;
  subscriptionCancelledAt?: string;
  establishmentId?: string;

  // Customization fields
  bottomNavEnabled?: boolean;
  bottomNavItems?: string[];
  canManageAttendance?: boolean;
};

export type Collector = {
  id:string;
  name: string;
  avatar: string;
  totalHarvested: number; // in kg
  hoursWorked: number;
  productivity: number; // kg per hour
  joinDate: string;
  dni?: string;
  phone?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  address?: string;
  status?: 'active' | 'inactive';
  notes?: string;
};

export type Packer = {
  id: string;
  name: string;
  avatar: string;
  totalPackaged: number; // in kg
  hoursWorked: number;
  packagingRate: number; // kg per hour
  joinDate: string;
  dni?: string;
  phone?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  address?: string;
  status?: 'active' | 'inactive';
  notes?: string;
};

export type Harvest = {
  id: string;
  date: string;
  batchNumber: string;
  kilograms: number;
  collector: {
    id: string;
    name: string;
  };
  traceabilityId: string;
};

export type BatchVariety = {
  name: string;
  plantCount?: number;
  area?: number; // In hectares
  plantingDate?: string;
};

export type Batch = {
  id: string;
  preloadedDate: string;
  status: 'pending' | 'completed';
  completionDate?: string;
  campaignStatus?: 'active' | 'closed';
  campaignClosedDate?: string;
  varieties?: BatchVariety[];
}

export type MonthlyData = {
  month: string;
  total: number;
};

export type EngineerLogStats = {
  totalProduction: number;
  totalInputs: number;
  averagePrice: number;
  collectorCount: number;
};

export type AgronomistLogType = 
    | 'Fertilización' 
    | 'Fumigación' 
    | 'Control' 
    | 'Sanidad'
    | 'Labor Cultural'
    | 'Riego'
    | 'Condiciones Ambientales';

export type ImageWithHint = {
    url: string;
    hint?: string;
}

export type SanitaryStatus = 'active' | 'monitoring' | 'resolved';

export type AgronomistLog = {
    id: string;
    date: string;
    type: AgronomistLogType;
    batchIds?: string[];
    product?: string;
    quantityUsed?: number;
    supplies?: { supplyId: string, name: string, quantity: number }[];
    dissolution?: string;
    notes: string;
    images?: ImageWithHint[];
    diagnosis?: string;
    latitude?: number;
    longitude?: number;
    phiDays?: number; // Período de carencia en días (PHI)
    resolved?: boolean;
    resolvedAt?: string;
    sanitaryStatus?: SanitaryStatus;
    resolutionNotes?: string;
    statusUpdatedAt?: string;
    statusUpdatedBy?: string;
}

export function getSanitaryStatus(log?: Pick<AgronomistLog, 'sanitaryStatus' | 'resolved'> | null): SanitaryStatus {
    if (!log) return 'active';
    if (log.sanitaryStatus) return log.sanitaryStatus;
    return log.resolved ? 'resolved' : 'active';
}

export type PhenologyLog = {
    id: string;
    date: string;
    developmentState: 'Plantación' | 'Desarrollo foliar' | 'Floración' | 'Caida de petalos' | 'Fase de fruto verde' | 'Fructificación' | 'Cambio de color (Vire)' | 'Maduracion comercial' | 'Maduración';
    batchIds?: string[];
    flowerCount?: number;
    fruitCount?: number;
    notes: string;
    images?: ImageWithHint[];
}

export type SupplyType = 'Fertilizante' | 'Fungicida' | 'Insecticida' | 'Acaricida';

export type Supply = {
  id: string;
  name: string;
  type: SupplyType;
  photoUrl?: string;
  stock?: number;
  lowStockThreshold?: number;
  info: {
    activeIngredient: string;
    dose: string;
    notes?: string;
  };
};

export type PredictionLog = {
  id: string;
  date: string;
  batchId: string;
  prediction: string;
  confidence: 'Alta' | 'Media' | 'Baja';
};

export type DiagnosisResult = {
  diagnosticoPrincipal: string;
  posiblesDiagnosticos: {
    nombre: string;
    probabilidad: number;
    descripcion: string;
  }[];
  recomendacionGeneral: string;
};


export type DiagnosisLog = {
  id: string;
  date: string;
  batchId: string;
  result: DiagnosisResult;
  userCorrection?: string;
  imageUrl?: string;
  description?: string;
};


export type PaymentType = 'kilo' | 'hour';

export type CollectorPaymentLog = {
  id: string;
  date: string;
  harvestId: string;
  collectorId: string;
  collectorName: string;
  kilograms: number;
  hours: number;
  ratePerKg: number;
  ratePerHour?: number;
  paymentType?: PaymentType;
  payment: number;
  traceabilityId: string;
}

export type PackagingLog = {
  id: string;
  date: string;
  packerId: string;
  packerName: string;
  kilogramsPackaged: number;
  hoursWorked: number;
  costPerHour: number;
  payment: number;
};

export type CulturalPracticeLog = {
    id: string;
    date: string;
    practiceType: string;
    personnelId: string;
    personnelName: string;
    personnelType: 'Recolector' | 'Embalador';
    hoursWorked: number;
    costPerHour: number;
    payment: number;
    notes: string;
    batchIds?: string[];
};

export type TaskStatus = 'pending' | 'in-progress' | 'completed';
export type TaskPriority = 'baja' | 'media' | 'alta';


export type Task = {
    id: string;
    title: string;
    description: string;
    assignedTo: { id: string, name: string };
    createdBy: { id: string, name: string };
    status: TaskStatus;
    priority: TaskPriority;
    materials?: { supplyId: string, name: string, quantity: number }[];
    batchId?: string;
    batchIds?: string[];
    createdAt: string;
    dueDate?: string;
};


export type BpaItemStatus = 'verified' | 'in_progress' | 'unverified';

export interface BpaChecklist {
  officialAudit?: BpaItemStatus;              // Auditoría Oficial del Establecimiento
  phiCompliance?: BpaItemStatus;              // Carencia PHI Cumplida
  safeWaterIrrigation?: BpaItemStatus;        // Agua y Riego Seguro
  integratedPestManagement?: BpaItemStatus;   // Manejo Integrado (MIP)
  harvestHygiene?: BpaItemStatus;             // Higiene de Recolección
}

export type BpaChecklistKey = keyof BpaChecklist;

export function getResolvedBpaChecklist(
  establishment?: { hasGoodPracticesSeal?: boolean; bpaChecklist?: BpaChecklist } | null,
  phiCompliant = true
): Required<BpaChecklist> {
  const fallback: BpaItemStatus = establishment?.hasGoodPracticesSeal ? 'verified' : 'unverified';
  const raw = establishment?.bpaChecklist || {};

  return {
    officialAudit: raw.officialAudit ?? fallback,
    phiCompliance: !phiCompliant ? 'unverified' : (raw.phiCompliance ?? fallback),
    safeWaterIrrigation: raw.safeWaterIrrigation ?? fallback,
    integratedPestManagement: raw.integratedPestManagement ?? fallback,
    harvestHygiene: raw.harvestHygiene ?? fallback,
  };
}

export interface EstablishmentFeatures {
  traceabilityQr?: boolean;       // Pasaporte público y QR de lotes
  collectorsPackers?: boolean;    // Cosecheros y embaladores
  attendance?: boolean;           // Control de asistencia de personal
  engineerLog?: boolean;          // Bitácora del ingeniero agrónomo y técnico
  aiPredictions?: boolean;        // Predicciones y Asistente IA
  exportReports?: boolean;        // Exportación de informes PDF y Excel
}

export type LabAnalysisPdf = {
  fileName: string;
  uploadedAt: string;
  sizeBytes?: number;
  extractedSummary: string;
};

export type EstablishmentData = {
  id: string;
  isActive?: boolean;
  hasGoodPracticesSeal?: boolean;
  bpaChecklist?: BpaChecklist;
  features?: EstablishmentFeatures;
  producer: string;
  technicalManager: string;
  attendanceManagerId?: string;
  attendanceManagerName?: string;
  location: {
    coordinates: string;
    locality: string;
    province: string;
  };
  area: {
    total: number;
    strawberry: number;
  };
  system: string;
  planting: {
    variety: string;
    date: string;
    origin: string;
    density: string;
    mulching: string;
  };
  soil: {
    type: string;
    analysis: boolean;
    analysisPdf?: LabAnalysisPdf | null;
  };
  irrigation: {
    system: string;
    flowRate: string;
    frequency: string;
    waterAnalysis: boolean;
    waterAnalysisPdf?: LabAnalysisPdf | null;
  };
  management: {
    weeds: string;
    sanitaryPlan: string;
  };
  harvest: {
    period: string;
    frequency: string;
    destination: string;
  };
  economics: {
    objective: string;
  };
  geoJsonData?: string;
  images?: string[];
};

export type ProducerLogType = 'Nota' | 'Actividad Omitida';

export type ProducerLog = {
    id: string;
    date: string;
    notes: string;
    type?: ProducerLogType;
    omittedActivity?: string;
    images?: ImageWithHint[];
}

export type Transaction = {
    id: string;
    date: string;
    type: 'Ingreso' | 'Gasto';
    category: string;
    description: string;
    amount: number;
    quantity?: number;
    unit?: string;
    pricePerUnit?: number;
}

export type KnowledgeItem = {
    id: string;
    title: string;
    content: string;
    type: 'pdf' | 'text';
    date: string;
};

export type AppData = {
  loading: boolean;
  currentUser: User | null;
  users: User[];
  setCurrentUser: (user: User | null, rememberMe?: boolean) => void;
  harvests: Harvest[];
  collectors: Collector[];
  packers: Packer[];
  packagingLogs: PackagingLog[];
  culturalPracticeLogs: CulturalPracticeLog[];
  agronomistLogs: AgronomistLog[];
  phenologyLogs: PhenologyLog[];
  predictionLogs: PredictionLog[];
  diagnosisLogs: DiagnosisLog[];
  supplies: Supply[];
  tasks: Task[];
  batches: Batch[];
  collectorPaymentLogs: CollectorPaymentLog[];
  establishmentData: EstablishmentData | null;
  producerLogs: ProducerLog[];
  transactions: Transaction[];
  knowledgeBase: KnowledgeItem[];
  contactRequests: ContactRequest[];
  expertChatHistory: { role: 'user' | 'model'; content: string }[];
  setExpertChatHistory: (history: { role: 'user' | 'model'; content: string }[]) => void;
  addContactRequest: (request: Omit<ContactRequest, 'id' | 'createdAt' | 'status'>) => Promise<void>;
  updateContactRequestStatus: (requestId: string, status: ContactRequestStatus, notes?: string) => Promise<void>;
  deleteContactRequest: (requestId: string) => Promise<void>;
  addHarvest: (harvest: Omit<Harvest, 'id' | 'traceabilityId'>, hoursWorked: number, rate: number, paymentType?: PaymentType) => Promise<string | undefined>;
  addMultipleHarvests: (harvestsData: { harvest: Omit<Harvest, 'id' | 'traceabilityId'>, hoursWorked: number, ratePerKg: number, paymentType?: PaymentType }[]) => Promise<void>;
  editHarvest: (logId: string, harvestId: string, updatedData: { kilograms: number; hours: number; ratePerKg: number; ratePerHour?: number; paymentType?: PaymentType; batchNumber: string; date?: string }) => Promise<void>;
  editCollector: (collector: Collector) => Promise<void>;
  deleteCollector: (collectorId: string) => void;
  addAgronomistLog: (log: Omit<AgronomistLog, 'id'>) => Promise<string | void>;
  addMultipleAgronomistLogs: (logs: Omit<AgronomistLog, 'id'>[]) => Promise<void>;
  editAgronomistLog: (updatedLog: AgronomistLog) => void;
  appendImagesToAgronomistLog?: (logId: string, newImages: ImageWithHint[]) => Promise<void>;
  deleteAgronomistLog: (logId: string) => void;
  addPhenologyLog: (log: Omit<PhenologyLog, 'id'>) => Promise<string | void> | void;
  editPhenologyLog: (log: PhenologyLog) => void;
  appendImagesToPhenologyLog?: (logId: string, newImages: ImageWithHint[]) => Promise<void>;
  deletePhenologyLog: (logId: string) => Promise<void>;
  addPredictionLog: (log: Omit<PredictionLog, 'id'>) => void;
  deletePredictionLog: (logId: string) => void;
  addDiagnosisLog: (log: Omit<DiagnosisLog, 'id'>) => void;
  deleteDiagnosisLog: (logId: string) => void;
  addSupply: (supply: Omit<Supply, 'id'>) => void;
  editSupply: (supply: Supply) => void;
  deleteSupply: (supplyId: string) => void;
  addTask: (task: Omit<Task, 'id'>) => void;
  updateTaskStatus: (taskId: string, status: TaskStatus) => void;
  deleteTask: (taskId: string) => void;
  addCollector: (collector: Omit<Collector, 'id'>) => void;
  addPacker: (packer: Omit<Packer, 'id'>) => Promise<void>;
  editPacker: (packer: Packer) => Promise<void>;
  deletePacker: (packerId: string) => void;
  addPackagingLog: (log: Omit<PackagingLog, 'id'>) => void;
  deletePackagingLog: (logId: string) => Promise<void>;
  editPackagingLog: (logId: string, updated: { date: string; kilogramsPackaged: number; hoursWorked: number; costPerHour: number; payment: number }) => Promise<void>;
  addCulturalPracticeLog: (log: Omit<CulturalPracticeLog, 'id'>) => void;
  deleteCulturalPracticeLog: (logId: string) => Promise<void>;
  editCulturalPracticeLog: (logId: string, updated: { date: string; practiceType: string; batchIds: string[]; hoursWorked: number; costPerHour: number; payment: number; notes: string }) => Promise<void>;
  addBatch: (batch: Omit<Batch, 'status' | 'preloadedDate'> & { preloadedDate?: string, status?: 'pending' | 'completed' }) => void;
  editBatch: (batch: Batch) => Promise<void>;
  deleteBatch: (batchId: string) => void;
  addCollectorPaymentLog: (log: Omit<CollectorPaymentLog, 'id'>) => void;
  deleteCollectorPaymentLog: (logId: string) => Promise<void>;
  updateEstablishmentData: (data: Partial<EstablishmentData>) => Promise<void>;
  addProducerLog: (log: Omit<ProducerLog, 'id'>) => void;
  editProducerLog: (log: ProducerLog) => void;
  editTransaction: (transaction: Transaction) => void;
  deleteProducerLog: (logId: string) => void;
  addTransaction: (transaction: Omit<Transaction, 'id'>) => void;
  deleteTransaction: (transactionId: string) => Promise<void>;
  addKnowledgeItem: (item: Omit<KnowledgeItem, 'id'>) => Promise<void>;
  deleteKnowledgeItem: (itemId: string) => Promise<void>;
  updateUserPassword: (userId: string, newPassword: string) => Promise<void>;
  updateUserProfile: (userId: string, profileData: { name?: string; notificationEmail?: string; avatar?: string; phone?: string; dni?: string }) => Promise<void>;
  notifications: PushNotification[];
    auditLogs: AuditLog[];
    logUserAction: (action: string, description: string, category: AuditLogCategory) => Promise<void>;
  attendanceLogs: AttendanceLog[];
  recordAttendanceCheck: (data: {
    personnelId?: string;
    personnelName: string;
    role: string;
    dni?: string;
    method?: 'scan_gate' | 'self_check_in' | 'manual';
    notes?: string;
    targetDate?: string;
  }) => Promise<{ type: 'in' | 'out'; log: AttendanceLog; hoursWorked?: number }>;
  deleteAttendanceLog: (id: string) => Promise<void>;
  markNotificationAsRead: (notificationId: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;
  deleteNotification: (notificationId: string) => Promise<void>;
  saveFcmToken: (token: string) => Promise<void>;
  isClient: boolean;
};

export type BatchPhiStatus = {
  isBlocked: boolean;
  phiDays?: number;
  applicationDate?: string;
  unlockDate?: Date;
  productName?: string;
  logId?: string;
  remainingDays?: number;
  remainingHours?: number;
};


export type AuditLogCategory = 'harvest' | 'staff' | 'agronomy' | 'packaging' | 'cultural' | 'task' | 'general';

export type AuditLog = {
  id: string;
  userId: string;
  userName: string;
  userRole: string;
  action: string;
  description: string;
  category: AuditLogCategory;
  timestamp: string;
  establishmentId: string;
};

export type AttendanceStatus = 'in_progress' | 'completed';

export type AttendanceLog = {
  id: string;
  establishmentId: string;
  personnelId?: string;
  personnelName: string;
  role: string;
  dni?: string;
  date: string; // YYYY-MM-DD
  checkIn: string; // ISO String
  checkOut?: string; // ISO String
  totalHoursWorked?: number;
  status: AttendanceStatus;
  registeredBy: {
    id: string;
    name: string;
    role?: string;
  };
  method: 'scan_gate' | 'self_check_in' | 'manual';
  notes?: string;
};

export function canUserManageAttendance(
  user: { id?: string; role?: string; canManageAttendance?: boolean } | null | undefined, 
  establishment?: { attendanceManagerId?: string } | null | undefined
): boolean {
  if (!user) return false;
  if (user.role === 'Productor' || user.role === 'SuperAdmin') return true;
  if (establishment?.attendanceManagerId && user.id && establishment.attendanceManagerId === user.id) return true;
  if (user.canManageAttendance) return true;
  return false;
}

export const ROUTE_FEATURE_MAP: Record<string, keyof EstablishmentFeatures> = {
  '/traceability': 'traceabilityQr',
  '/collectors': 'collectorsPackers',
  '/packers': 'collectorsPackers',
  '/attendance': 'attendance',
  '/engineer-log': 'engineerLog',
  '/predictions': 'aiPredictions',
};

export function isFeatureEnabled(
  establishment: EstablishmentData | null | undefined,
  feature: keyof EstablishmentFeatures
): boolean {
  if (!establishment || !establishment.features) return true; // Retrocompatibilidad: activado por defecto
  return establishment.features[feature] !== false;
}
