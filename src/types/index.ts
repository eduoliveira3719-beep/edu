export type PropertyType = 'Casa' | 'Apartamento' | 'Sobrado' | 'Condomínio' | 'Comercial';

export type PackingType = 'Nenhuma' | 'Parcial' | 'Completa';

export type MoveType = 'Exclusiva' | 'Compartilhada';

export interface MoveItem {
  id: string;
  name: string;
  category: 'Eletro' | 'Sala' | 'Quarto' | 'Cozinha' | 'Escritório' | 'Caixas' | 'Especiais' | 'Outros';
  volumeM3: number;
  weightKg: number;
  requiresDisassembly?: boolean;
  isFragile?: boolean;
  quantity: number;
}

export interface SimulationData {
  id?: string;
  createdAt?: string;
  clientName?: string;
  clientPhone?: string;
  clientEmail?: string;
  clientNotes?: string;

  // Etapa 1: Origem
  originCity: string;
  originState: string;
  originZip?: string;
  originAddress?: string;

  // Etapa 2: Destino
  destinationCity: string;
  destinationState: string;
  destinationZip?: string;
  destinationAddress?: string;

  // Etapa 3 & 4: Tipos de Imóveis
  originPropertyType: PropertyType;
  destinationPropertyType: PropertyType;

  // Etapa 5: Elevador
  originHasElevator: boolean;
  destinationHasElevator: boolean;

  // Etapa 6: Escadas (lances)
  originStairsFlights: number;
  destinationStairsFlights: number;

  // Etapa 7: Itens transportados
  items: MoveItem[];
  customItems?: MoveItem[];

  // Etapa 8: Desmontagem
  needDisassembly: boolean;

  // Etapa 9: Montagem
  needAssembly: boolean;

  // Etapa 10: Embalagem
  packingService: PackingType;

  // Etapa 11: Embalagem de itens específicos
  packSpecificItems: {
    dishes: boolean;
    kitchen: boolean;
    decor: boolean;
    clothes: boolean;
    paintings: boolean;
    fragile: boolean;
  };

  // Etapa 12: Data desejada
  preferredDate: string;
  preferredShift?: 'Manhã' | 'Tarde' | 'Integral';

  // Etapa 13: Tipo de mudança
  moveType: MoveType;

  // Video attachment
  videoAttachment?: {
    name: string;
    size: number;
    url?: string;
    uploadedAt: string;
  } | null;
}

export interface QuoteResult {
  distanceKm: number;
  estimatedTravelHours: number;
  estimatedWorkDuration: string;
  totalVolumeM3: number;
  totalWeightKg: number;
  totalItemsCount: number;
  selectedItems: Array<{
    id: string;
    name: string;
    quantity: number;
    volumeM3: number;
  }>;
  recommendedTruck: {
    name: string;
    description: string;
    capacityM3: number;
  };
  recommendedCrew: {
    drivers: number;
    helpers: number;
    description: string;
  };
}

export interface SavedQuote {
  id: string;
  createdAt: string;
  simulation: SimulationData;
  quote: QuoteResult;
  status: 'Novo' | 'Aguardando Vídeo' | 'Vídeo Recebido' | 'Enviado no WhatsApp' | 'Atendido';
  adminNotes?: string;
}

/* ============================================================================
 * INVENTÁRIO DIGITAL TNK — v1 (compatibilidade) & v2 (contratos completos)
 * ==========================================================================*/

export type InventoryStatus = 'em_andamento' | 'finalizado';

export interface InventoryItem {
  id: string;
  itemNumber: number;
  description: string;
  collected: boolean;
  collectedAt?: string | null;
  conditionNote: string;
  received: boolean;
  receivedAt?: string | null;
}

export interface DigitalInventory {
  id: string;
  code: string;
  clientName: string;
  originCity: string;
  destinationCity: string;
  collectionDate: string;
  status: InventoryStatus;
  items: InventoryItem[];
  createdAt: string;
  updatedAt: string;
  finalizedAt?: string | null;
  finalizedByName?: string | null;
  reopenedAt?: string | null;
}

export type TnkRole = 'admin' | 'staff';

export interface StaffPermissions {
  canCreateContracts: boolean;
  canEditItems: boolean;
  canToggleCollection: boolean;
  canUncheckCollection: boolean;
  canReleaseDelivery: boolean;
  canManageOccurrences: boolean;
  canReopenContract: boolean;
}

export interface TnkUserProfile {
  id: string;
  name: string;
  email: string;
  role: TnkRole;
  active: boolean;
  permissions: StaffPermissions;
  createdAt: string;
}

export type ContractStatus =
  | 'rascunho'
  | 'coleta_em_andamento'
  | 'em_transporte'
  | 'entrega_em_andamento'
  | 'finalizado';

export type InventoryCategory =
  | 'Móveis'
  | 'Eletrodomésticos'
  | 'Eletrônicos'
  | 'Caixas'
  | 'Objetos Decorativos'
  | 'Utensílios'
  | 'Outros';

export interface InventoryUnit {
  id: string;
  unitNumber: number;
  label: string;
  collected: boolean;
  collectedAt?: string | null;
  collectedByName?: string | null;
  collectedByEmail?: string | null;
  received: boolean;
  receivedAt?: string | null;
}

export interface ContractItemGroup {
  id: string;
  itemNumber: number;
  description: string;
  category: InventoryCategory;
  quantity: number;
  conditionNote: string;
  notes: string;
  photoIds: string[];
  units: InventoryUnit[];
  createdAt: string;
  updatedAt: string;
}

export type OccurrenceType =
  | 'item_nao_localizado'
  | 'item_danificado'
  | 'avaria'
  | 'quantidade_divergente'
  | 'outra';

export type OccurrenceStatus = 'aberta' | 'em_analise' | 'resolvida';

export interface InventoryOccurrence {
  id: string;
  type: OccurrenceType;
  itemId?: string | null;
  unitId?: string | null;
  itemLabel?: string | null;
  description: string;
  photoIds: string[];
  reportedByRole: 'client' | 'admin' | 'staff';
  reportedByName: string;
  status: OccurrenceStatus;
  resolutionNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryHistoryEntry {
  id: string;
  action: string;
  actorRole: 'client' | 'admin' | 'staff';
  actorName: string;
  detail: string;
  timestamp: string;
}

export interface InventoryContract {
  id: string;
  contractNumber: string;
  clientToken?: string | null;
  hasClientLink: boolean;
  clientName: string;
  clientWhatsapp: string;
  originCity: string;
  originAddress: string;
  destinationCity: string;
  destinationAddress: string;
  collectionDate: string;
  expectedDeliveryDate: string;
  notes: string;
  status: ContractStatus;
  deliveryReleased: boolean;
  deliveryReleasedAt?: string | null;
  deliveryReleasedBy?: string | null;
  items: ContractItemGroup[];
  occurrences: InventoryOccurrence[];
  history: InventoryHistoryEntry[];
  finalizedAt?: string | null;
  finalizedByName?: string | null;
  nonWaiverAccepted?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ContractIntakeStatus = 'pendente' | 'contrato_gerado' | 'convertido';

export type ContractIntakePropertyType = 'Casa' | 'Apartamento' | 'Comercial / Outro';

export type ContractIntakePaymentMethod =
  | 'pix_40_60'
  | 'cartao_12x'
  | 'outro_combinado';

export interface ContractIntakeAddress {
  zip: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  cityState: string;
  propertyType: ContractIntakePropertyType;
  hasElevator: boolean;
  stairsFloors: number;
  hasAccessRestriction: boolean;
  accessRestrictionNote: string;
}

export interface ContractIntake {
  id: string;
  protocol: string;
  contractNumber?: string | null;
  status: ContractIntakeStatus;
  clientName: string;
  clientCpf: string;
  clientWhatsapp: string;
  clientEmail: string;
  witnessName: string;
  witnessCpf: string;
  sameAddressAsCollection: boolean;
  residentialAddress: string;
  collection: ContractIntakeAddress;
  collectionDate: string;
  delivery: ContractIntakeAddress;
  deliveryDate: string;
  deliveryDateTbd: boolean;
  moveType: 'Exclusiva' | 'Compartilhada';
  itemsList: string;
  disassemblyItems: string;
  agreedTotalValue: number | null;
  paymentMethod: ContractIntakePaymentMethod;
  generalNotes: string;
  lgpdAccepted: boolean;
  linkedInventoryId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ProposalAddonCategory =
  | 'mao_de_obra'
  | 'desmontagem'
  | 'embalagem'
  | 'seguranca'
  | 'acesso'
  | 'outros';

export type ProposalAddonMode = 'toggle' | 'quantity';

export interface ProposalAddonItem {
  id: string;
  title: string;
  description: string;
  category: ProposalAddonCategory;
  mode: ProposalAddonMode;
  unitLabel: string;
  unitPrice: number;
  defaultQty: number;
  maxQty: number;
  includedInBase: boolean;
}

export interface ProposalSelectionEntry {
  itemId: string;
  quantity: number;
}

export type ProposalStatus = 'enviada' | 'visualizada' | 'aceita';

export interface MovingProposal {
  id: string;
  code: string;
  publicToken: string;
  clientName: string;
  clientWhatsapp: string;
  originCity: string;
  destinationCity: string;
  moveType: 'Exclusiva' | 'Compartilhada';
  estimatedDate: string;
  estimatedDateTbd: boolean;
  validityDays: number;
  basePrice: number;
  baseSummary: string;
  notes: string;
  addons: ProposalAddonItem[];
  status: ProposalStatus;
  acceptedAt?: string | null;
  acceptedSelections?: ProposalSelectionEntry[];
  acceptedTotal?: number | null;
  acceptedNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export type ContractSignatureStatus = 'aguardando_assinatura' | 'assinado';

export interface ContractSignatureEvidence {
  signedAt: string;
  signerName: string;
  signerCpf: string;
  ip: string;
  userAgent: string;
  documentHash: string;
  verificationCode: string;
  signatureDataUrl: string;
}

export interface ContractClauseSection {
  heading: string;
  paragraphs: string[];
}

export interface SignableContractRecord {
  id: string;
  intakeId?: string | null;
  protocol: string;
  contractNumber: string;
  totalValue: number | null;
  publicToken: string;
  status: ContractSignatureStatus;
  intake: ContractIntake;
  customClauses?: ContractClauseSection[] | null;
  customNotes?: string | null;
  evidence?: ContractSignatureEvidence | null;
  createdAt: string;
  updatedAt: string;
}

