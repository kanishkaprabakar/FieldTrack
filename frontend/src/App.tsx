import { useEffect, useState, useCallback } from 'react'
import {
  LayoutDashboard,
  Store,
  Users,
  MapPin,
  Receipt,
  Eye,
  RefreshCw
} from 'lucide-react'
import { api } from './api'
import type { DashboardData, MonthlyBilling, Page } from './types'
import { DashboardPage } from './components/DashboardPage'
import { OutletsPage } from './components/OutletsPage'
import { BdmPage } from './components/BdmPage'
import { VisitsPage } from './components/VisitsPage'
import { BillingPage } from './components/BillingPage'
import { MonitoringPage } from './components/MonitoringPage'

const NAVIGATION: { label: Page; icon: typeof LayoutDashboard; subtitle: string }[] = [
  {
    label: 'Dashboard',
    icon: LayoutDashboard,
    subtitle: 'Monitor your Tamil Nadu retail network, field activity, and billing performance.'
  },
  {
    label: 'Outlets',
    icon: Store,
    subtitle: 'Search, filter, map, and inspect all 820 retail outlets.'
  },
  {
    label: 'BDM Management',
    icon: Users,
    subtitle: 'Track all 12 Business Development Managers, territories, and outlet coverage.'
  },
  {
    label: 'Visits',
    icon: MapPin,
    subtitle: 'Log GPS check-ins, calculate duration, complete checklists, and review visit history.'
  },
  {
    label: 'Billing',
    icon: Receipt,
    subtitle: 'Analyze monthly billing trends, units sold, and outlet-wise revenue.'
  },
  {
    label: 'Manager Monitoring',
    icon: Eye,
    subtitle: 'Compare BDM performance, follow-up alerts, and completed visit checklists.'
  }
]

function App() {
  const [page, setPage] = useState<Page>('Dashboard')
  const [data, setData] = useState<DashboardData | null>(null)
  const [monthlyData, setMonthlyData] = useState<MonthlyBilling[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [systemHealthy, setSystemHealthy] = useState(true)
  const [refreshSignal, setRefreshSignal] = useState(0)
  const [inspectOutletCode, setInspectOutletCode] = useState<string | null>(null)

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const [dashboardResponse, monthlyResponse, healthResponse] = await Promise.all([
        api.get<DashboardData>('/api/dashboard'),
        api.get<MonthlyBilling[]>('/api/billing/monthly'),
        api.get<{ status: string }>('/api/health').catch(() => ({ data: { status: 'degraded' } }))
      ])

      setData(dashboardResponse.data)
      setMonthlyData(monthlyResponse.data)
      setSystemHealthy(healthResponse.data.status === 'ok')
    } catch {
      setError('Unable to connect to the backend. Check that the server is running.')
      setSystemHealthy(false)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchDashboard()
  }, [fetchDashboard, refreshSignal])

  const handleGlobalRefresh = () => {
    setRefreshSignal((s) => s + 1)
  }

  const handleInspectOutlet = (outletCode: string) => {
    setInspectOutletCode(outletCode)
    setPage('Outlets')
  }

  const currentNav = NAVIGATION.find((n) => n.label === page) ?? NAVIGATION[0]

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">F</div>
          <div>
            <h2>FieldTrack</h2>
            <span>OUTLET INTELLIGENCE</span>
          </div>
        </div>

        <p className="nav-heading">WORKSPACE</p>
        <nav>
          {NAVIGATION.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.label}
                type="button"
                className={`nav-link ${page === item.label ? 'active' : ''}`}
                onClick={() => setPage(item.label)}
              >
                <Icon size={19} /> <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className={`status-dot ${systemHealthy ? '' : 'offline'}`}></div>
          <span>{systemHealthy ? 'System operational' : 'Backend offline'}</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="breadcrumb">WORKSPACE / {page.toUpperCase()}</span>
            <h1>{page}</h1>
            <p>{currentNav.subtitle}</p>
          </div>

          <button type="button" className="refresh-button" onClick={handleGlobalRefresh}>
            <RefreshCw size={16} /> Refresh
          </button>
        </header>

        {page === 'Dashboard' && (
          <DashboardPage
            data={data}
            monthlyData={monthlyData}
            loading={loading}
            error={error}
            onNavigate={setPage}
          />
        )}

        {page === 'Outlets' && (
          <OutletsPage
            refreshSignal={refreshSignal}
            initialOutletCode={inspectOutletCode}
            onClearInitialOutlet={() => setInspectOutletCode(null)}
          />
        )}

        {page === 'BDM Management' && <BdmPage refreshSignal={refreshSignal} />}

        {page === 'Visits' && (
          <VisitsPage refreshSignal={refreshSignal} onVisitSaved={handleGlobalRefresh} />
        )}

        {page === 'Billing' && (
          <BillingPage refreshSignal={refreshSignal} onInspectOutlet={handleInspectOutlet} />
        )}

        {page === 'Manager Monitoring' && (
          <MonitoringPage refreshSignal={refreshSignal} onInspectOutlet={handleInspectOutlet} />
        )}

        <footer>
          FieldTrack <span>•</span> BDM Visit &amp; Outlet Intelligence System
        </footer>
      </main>
    </div>
  )
}

export default App
