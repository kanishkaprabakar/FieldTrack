export type Page =
  | 'Dashboard'
  | 'Outlets'
  | 'BDM Management'
  | 'Visits'
  | 'Billing'
  | 'Manager Monitoring'

export interface InsightItem {
  title: string
  detail: string
}

export interface TerritoryCoverage {
  territory: string
  outlets: number
  activeOutlets: number
  visits: number
  billing: number
}

export interface BdmPerformance {
  _id: string
  'BDM Code': string
  Name: string
  Territory: string
  Phone: string
  Joined: string
  bdmCode: string
  normalizedTerritory: string
  visitsCompleted: number
  outletsCovered: number
  inTerritoryCovered: number
  territoryOutlets: number
  coveragePct: number
  totalBilling: number
  avgDurationMins: number
  followUpsLogged: number
  checklistsCompleted: number
  lastVisitDate: string
}

export interface DashboardData {
  totalOutlets: number
  activeOutlets: number
  totalBDMs: number
  totalVisits: number
  totalBilling: number
  totalUnits?: number
  statusBreakdown?: Record<string, number>
  bdmPerformance?: BdmPerformance[]
  territoryCoverage?: TerritoryCoverage[]
  followUpCount?: number
  visitedOutletsCount?: number
  insights?: InsightItem[]
}

export interface MonthlyBilling {
  month: string
  totalValue: number
  totalUnits: number
}

export interface Outlet {
  _id: string
  'Outlet Code': string
  'Outlet Name': string
  Type: string
  Town: string
  'Owner Name': string
  Phone: string
  Onboarded?: string
  'Credit Days'?: string
  Latitude?: string
  Longitude?: string
  Status: string
  normalizedTown?: string
  normalizedStatus?: string
  normalizedOnboarded?: string
  latitudeNum?: number | null
  longitudeNum?: number | null
}

export interface PaginatedOutletsResponse {
  items: Outlet[]
  total: number
  page: number
  limit: number
  totalPages: number
  filters: {
    territories: string[]
    statuses: string[]
    types: string[]
  }
}

export interface OutletDetailResponse {
  outlet: Outlet
  bdm: {
    'BDM Code': string
    Name: string
    Territory: string
    Phone: string
  } | null
  billingSummary: {
    totalValue: number
    totalUnits: number
    monthsCount: number
  }
  billingHistory: {
    month: string
    units: number
    value: number
  }[]
  recentVisits: Visit[]
}

export interface VisitGps {
  latitude: number | null
  longitude: number | null
  accuracy?: number | null
  status: string
  capturedAt?: string
}

export interface VisitChecklist {
  productAvailability: string
  stockCondition: string
  displayMerchandising: string
  customerFeedback: string
  followUpRequired: boolean
  followUpNotes: string
  completedAt?: string
}

export interface Visit {
  _id: string
  'Visit ID': string
  'BDM Code': string
  'BDM Name': string
  'Outlet Code': string
  'Outlet Name': string
  'Visit Date': string
  'Check In': string
  'Check Out'?: string
  'Duration (mins)': string
  Purpose: string
  Remarks: string
  normalizedDate?: string
  normalizedPurpose?: string
  territory?: string
  durationNum?: number | null
  checklistDone?: boolean
  gpsCaptured?: boolean
  gps?: VisitGps
  gpsCheckOut?: VisitGps
  checklist?: VisitChecklist
  followUp?: {
    required: boolean
    reasons: string[]
  }
}

export interface PaginatedVisitsResponse {
  items: Visit[]
  total: number
  page: number
  limit: number
  totalPages: number
  summary: {
    totalMatching: number
    withChecklist: number
    withGps: number
    followUpFlagged: number
    avgDurationMins: number
  }
  filters: {
    purposes: string[]
    territories: string[]
  }
}

export interface BillingLedgerRow {
  _id: string
  'Outlet Code': string
  Month: string
  Units: string
  Value: string
  outletName: string
  territory: string
  outletType: string
  unitsNum: number
  valueNum: number
}

export interface PaginatedBillingResponse {
  items: BillingLedgerRow[]
  total: number
  page: number
  limit: number
  totalPages: number
  summary: {
    totalValue: number
    totalUnits: number
    uniqueOutlets: number
  }
  filters: {
    months: string[]
    territories: string[]
  }
}

export interface OutletBillingRow {
  outletCode: string
  outletName: string
  type: string
  territory: string
  status: string
  totalUnits: number
  totalValue: number
  monthsActive: number
  avgMonthlyValue: number
}

export interface PaginatedOutletBillingResponse {
  items: OutletBillingRow[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface MonitoringResponse {
  summary: {
    totalBdms: number
    avgCoveragePct: number
    visitedOutletsCount: number
    unvisitedOutletsCount: number
    outletsRequiringFollowUp: number
    checklistReviewsCount: number
  }
  bdmComparison: BdmPerformance[]
  followUpOutlets: {
    outletCode: string
    outletName: string
    territory: string
    status: string
    bdmCode: string
    bdmName: string
    lastVisitDate: string
    purpose: string
    reasons: string[]
    hasChecklist: boolean
  }[]
  checklistVisits: Visit[]
}
