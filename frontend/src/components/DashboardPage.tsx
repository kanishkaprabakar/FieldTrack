import {
  Store,
  Activity,
  Users,
  MapPin,
  Receipt,
  TrendingUp,
  Lightbulb,
  AlertCircle
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts'
import type { DashboardData, MonthlyBilling, Page } from '../types'
import { formatCurrency, formatCrores } from '../api'

interface DashboardPageProps {
  data: DashboardData | null
  monthlyData: MonthlyBilling[]
  loading: boolean
  error: string
  onNavigate: (page: Page) => void
}

export function DashboardPage({
  data,
  monthlyData,
  loading,
  error,
  onNavigate
}: DashboardPageProps) {
  const cards = [
    {
      label: 'Total Outlets',
      value: data?.totalOutlets.toLocaleString('en-IN') ?? '—',
      note: 'Across 12 Tamil Nadu territories',
      icon: Store,
      color: 'blue'
    },
    {
      label: 'Active Outlets',
      value: data?.activeOutlets.toLocaleString('en-IN') ?? '—',
      note: data ? `${Math.round((data.activeOutlets / Math.max(1, data.totalOutlets)) * 100)}% active rate` : 'From imported records',
      icon: Activity,
      color: 'green'
    },
    {
      label: 'Total BDMs',
      value: data?.totalBDMs.toLocaleString('en-IN') ?? '—',
      note: 'Field managers in Tamil Nadu',
      icon: Users,
      color: 'purple'
    },
    {
      label: 'Total Visits',
      value: data?.totalVisits.toLocaleString('en-IN') ?? '—',
      note: data?.visitedOutletsCount ? `${data.visitedOutletsCount} unique outlets visited` : 'From imported records',
      icon: MapPin,
      color: 'orange'
    }
  ]

  const chartData = monthlyData.map((item) => ({
    ...item,
    month: new Date(item.month + '-01').toLocaleDateString('en-IN', {
      month: 'short',
      year: '2-digit'
    })
  }))

  const bdmChartData = (data?.bdmPerformance ?? []).map((b) => ({
    name: b.Name.split(' ')[0],
    territory: b.normalizedTerritory,
    visits: b.visitsCompleted,
    outletsCovered: b.inTerritoryCovered
  }))

  return (
    <>
      {error && <div className="error-message">{error}</div>}

      <section className="section-heading">
        <div>
          <h2>Business Overview</h2>
          <p>Live information from your FieldTrack database</p>
        </div>
        <span className="live-label"><span></span> LIVE DATA</span>
      </section>

      <section className="stats-grid">
        {cards.map((card) => {
          const Icon = card.icon
          return (
            <div className="stat-card" key={card.label}>
              <div className={`stat-icon ${card.color}`}><Icon size={21} /></div>
              <p>{card.label}</p>
              <h2>{loading ? '...' : card.value}</h2>
              <span className="stat-note">{card.note}</span>
            </div>
          )
        })}
      </section>

      <section className="billing-section">
        <div className="section-heading">
          <div>
            <h2>Billing Overview</h2>
            <p>Total recorded billing value across all months</p>
          </div>
          <button type="button" className="secondary-btn" onClick={() => onNavigate('Billing')}>
            View Billing Details
          </button>
        </div>

        <div className="billing-card">
          <div className="billing-icon"><Receipt size={22} /></div>
          <div>
            <span>Total Billing Value</span>
            <h2>{loading ? 'Loading...' : data ? formatCurrency(data.totalBilling) : '—'}</h2>
            <p>
              {data?.totalUnits
                ? `${data.totalUnits.toLocaleString('en-IN')} total iPhone units billed across imported months`
                : 'Based on imported monthly billing records'}
            </p>
          </div>
        </div>
      </section>

      <section className="chart-section">
        <div className="section-heading">
          <div>
            <h2>Monthly Billing Trend</h2>
            <p>Billing value and sales performance by month</p>
          </div>
          <span className="chart-period"><TrendingUp size={15} /> 2026</span>
        </div>

        <div className="chart-card">
          {loading ? (
            <p>Loading monthly billing data...</p>
          ) : monthlyData.length === 0 ? (
            <p>No monthly billing data available.</p>
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={chartData} margin={{ top: 15, right: 15, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={formatCrores} tickLine={false} axisLine={false} width={90} />
                <Tooltip
                  formatter={(value, name) => [
                    name === 'Billing Value' || name === 'totalValue'
                      ? formatCurrency(Number(value))
                      : Number(value).toLocaleString('en-IN'),
                    name === 'totalValue' ? 'Billing Value' : String(name)
                  ]}
                />
                <Bar dataKey="totalValue" name="Billing Value" fill="#4776e6" radius={[6, 6, 0, 0]} maxBarSize={55} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="monthly-summary">
          {monthlyData.map((item) => (
            <div className="monthly-item" key={item.month}>
              <span>{item.month}</span>
              <strong>{item.totalUnits.toLocaleString('en-IN')} units</strong>
              <span>{formatCrores(item.totalValue)}</span>
            </div>
          ))}
        </div>
      </section>

      {data?.insights && data.insights.length > 0 && (
        <section className="section-block">
          <div className="section-heading">
            <div>
              <h2>Business Insights</h2>
              <p>Automated operational highlights across territories and field activity</p>
            </div>
            <button type="button" className="secondary-btn" onClick={() => onNavigate('Manager Monitoring')}>
              <AlertCircle size={15} /> Open Manager Monitoring
            </button>
          </div>

          <div className="insights-grid">
            {data.insights.map((insight) => (
              <div className="insight-card" key={insight.title}>
                <div className="insight-header">
                  <Lightbulb size={16} color="#3978ef" />
                  <strong>{insight.title}</strong>
                </div>
                <p>{insight.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {bdmChartData.length > 0 && (
        <section className="section-block">
          <div className="section-heading">
            <div>
              <h2>BDM Performance &amp; Outlet Coverage</h2>
              <p>Visits completed and in-territory outlets covered per BDM</p>
            </div>
            <button type="button" className="secondary-btn" onClick={() => onNavigate('BDM Management')}>
              Manage BDMs
            </button>
          </div>

          <div className="chart-card">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={bdmChartData} margin={{ top: 10, right: 15, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} interval={0} fontSize={11} angle={-25} textAnchor="end" height={50} />
                <YAxis tickLine={false} axisLine={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="visits" name="Visits Completed" fill="#3978ef" radius={[5, 5, 0, 0]} />
                <Bar dataKey="outletsCovered" name="Territory Outlets Covered" fill="#16a475" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </>
  )
}
