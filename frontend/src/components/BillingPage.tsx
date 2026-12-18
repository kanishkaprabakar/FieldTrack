import { useEffect, useState, useCallback } from 'react'
import { Search, Receipt, Package, Store } from 'lucide-react'
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts'
import { api, formatCurrency, formatCrores } from '../api'
import type {
  MonthlyBilling,
  PaginatedBillingResponse,
  PaginatedOutletBillingResponse
} from '../types'

interface BillingPageProps {
  refreshSignal: number
  onInspectOutlet: (outletCode: string) => void
}

export function BillingPage({ refreshSignal, onInspectOutlet }: BillingPageProps) {
  const [tab, setTab] = useState<'outlets' | 'ledger'>('outlets')
  const [monthly, setMonthly] = useState<MonthlyBilling[]>([])

  const [ledger, setLedger] = useState<PaginatedBillingResponse | null>(null)
  const [outletBilling, setOutletBilling] = useState<PaginatedOutletBillingResponse | null>(null)

  const [search, setSearch] = useState('')
  const [territory, setTerritory] = useState('All')
  const [month, setMonth] = useState('All')
  const [sort, setSort] = useState('value_desc')
  const [page, setPage] = useState(1)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchMonthlyAndFilters = useCallback(async () => {
    try {
      const [mRes, lRes] = await Promise.all([
        api.get<MonthlyBilling[]>('/api/billing/monthly'),
        api.get<PaginatedBillingResponse>('/api/billing', {
          params: {
            paginated: 'true',
            page: tab === 'ledger' ? page : 1,
            limit: 25,
            search: search.trim(),
            territory,
            month
          }
        })
      ])
      setMonthly(mRes.data)
      setLedger(lRes.data)
    } catch {
      setError('Unable to load billing data.')
    }
  }, [tab, page, search, territory, month])

  const fetchOutletBilling = useCallback(async () => {
    try {
      const res = await api.get<PaginatedOutletBillingResponse>('/api/billing/outlets', {
        params: {
          page,
          limit: 25,
          search: search.trim(),
          territory,
          month,
          sort
        }
      })
      setOutletBilling(res.data)
    } catch {
      setError('Unable to load outlet-wise billing.')
    }
  }, [page, search, territory, month, sort])

  useEffect(() => {
    let active = true
    const loadAll = async () => {
      setLoading(true)
      setError('')
      await Promise.all([
        fetchMonthlyAndFilters(),
        tab === 'outlets' ? fetchOutletBilling() : Promise.resolve()
      ])
      if (active) setLoading(false)
    }
    loadAll()
    return () => {
      active = false
    }
  }, [fetchMonthlyAndFilters, fetchOutletBilling, tab, refreshSignal])

  const chartData = monthly.map((m) => ({
    ...m,
    label: new Date(m.month + '-01').toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })
  }))

  const activeTotalPages =
    tab === 'outlets' ? outletBilling?.totalPages ?? 1 : ledger?.totalPages ?? 1
  const activeTotal = tab === 'outlets' ? outletBilling?.total ?? 0 : ledger?.total ?? 0

  return (
    <section>
      <div className="section-heading">
        <div>
          <h2>Billing Management &amp; Revenue Analytics</h2>
          <p>Monthly iPhone unit sales, billing value, and outlet-wise performance</p>
        </div>
        <div className="view-toggle">
          <button
            type="button"
            className={`toggle-btn ${tab === 'outlets' ? 'active' : ''}`}
            onClick={() => {
              setTab('outlets')
              setPage(1)
            }}
          >
            <Store size={15} /> Outlet-Wise Billing
          </button>
          <button
            type="button"
            className={`toggle-btn ${tab === 'ledger' ? 'active' : ''}`}
            onClick={() => {
              setTab('ledger')
              setPage(1)
            }}
          >
            <Receipt size={15} /> Monthly Ledger
          </button>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="stats-grid three-col">
        <div className="stat-card">
          <div className="stat-icon blue"><Receipt size={20} /></div>
          <p>Filtered Billing Value</p>
          <h2>{ledger ? formatCurrency(ledger.summary.totalValue) : '—'}</h2>
          <span className="stat-note">Total value for active filters</span>
        </div>
        <div className="stat-card">
          <div className="stat-icon green"><Package size={20} /></div>
          <p>Units Sold</p>
          <h2>{ledger ? ledger.summary.totalUnits.toLocaleString('en-IN') : '—'}</h2>
          <span className="stat-note">iPhone units billed</span>
        </div>
        <div className="stat-card">
          <div className="stat-icon purple"><Store size={20} /></div>
          <p>Billing Outlets</p>
          <h2>{ledger ? ledger.summary.uniqueOutlets.toLocaleString('en-IN') : '—'}</h2>
          <span className="stat-note">Unique outlets with billing records</span>
        </div>
      </div>

      <div className="chart-card" style={{ marginTop: 20 }}>
        <div className="section-heading">
          <div>
            <h2>Monthly Billing Value &amp; Units Sold</h2>
            <p>Revenue (bars) vs unit volume (line) across 2026</p>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={280}>
          <ComposedChart data={chartData} margin={{ top: 10, right: 15, left: 10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} />
            <YAxis yAxisId="left" tickFormatter={formatCrores} tickLine={false} axisLine={false} width={88} />
            <YAxis yAxisId="right" orientation="right" tickLine={false} axisLine={false} />
            <Tooltip
              formatter={(value, name) => [
                name === 'Billing Value' ? formatCurrency(Number(value)) : Number(value).toLocaleString('en-IN'),
                String(name)
              ]}
            />
            <Legend />
            <Bar yAxisId="left" dataKey="totalValue" name="Billing Value" fill="#3978ef" radius={[6, 6, 0, 0]} maxBarSize={48} />
            <Line yAxisId="right" type="monotone" dataKey="totalUnits" name="Units Sold" stroke="#16a475" strokeWidth={2.5} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="filter-panel" style={{ marginTop: 20 }}>
        <div className="filter-row">
          <div className="search-box">
            <Search size={18} color="#64748b" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search outlet code, name, or territory..."
            />
          </div>

          <select
            className="filter-select"
            value={territory}
            onChange={(e) => {
              setTerritory(e.target.value)
              setPage(1)
            }}
          >
            <option value="All">All Territories</option>
            {(ledger?.filters.territories ?? []).map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select
            className="filter-select"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value)
              setPage(1)
            }}
          >
            <option value="All">All Months</option>
            {(ledger?.filters.months ?? []).map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>

          {tab === 'outlets' && (
            <select
              className="filter-select"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value)
                setPage(1)
              }}
            >
              <option value="value_desc">Highest Value First</option>
              <option value="units_desc">Highest Units First</option>
              <option value="value_asc">Lowest Value First</option>
            </select>
          )}
        </div>
        <p className="filter-meta">
          Showing page {page} of {activeTotalPages} ({activeTotal.toLocaleString('en-IN')} records)
        </p>
      </div>

      {loading ? (
        <div className="panel-card"><p>Loading billing records...</p></div>
      ) : (
        <div className="table-card">
          {tab === 'outlets' ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Outlet Code</th>
                  <th>Outlet Name</th>
                  <th>Type</th>
                  <th>Territory</th>
                  <th>Status</th>
                  <th>Months Active</th>
                  <th>Total Units</th>
                  <th>Total Billing Value</th>
                  <th>Avg / Month</th>
                </tr>
              </thead>
              <tbody>
                {(outletBilling?.items ?? []).map((row) => (
                  <tr key={row.outletCode}>
                    <td>
                      <button type="button" className="link-btn" onClick={() => onInspectOutlet(row.outletCode)}>
                        {row.outletCode}
                      </button>
                    </td>
                    <td>{row.outletName}</td>
                    <td>{row.type}</td>
                    <td>{row.territory}</td>
                    <td>{row.status}</td>
                    <td>{row.monthsActive}</td>
                    <td>{row.totalUnits.toLocaleString('en-IN')}</td>
                    <td><strong>{formatCurrency(row.totalValue)}</strong></td>
                    <td>{formatCurrency(row.avgMonthlyValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Outlet Code</th>
                  <th>Outlet Name</th>
                  <th>Type</th>
                  <th>Territory</th>
                  <th>Units Sold</th>
                  <th>Billing Value</th>
                </tr>
              </thead>
              <tbody>
                {(ledger?.items ?? []).map((row) => (
                  <tr key={row._id}>
                    <td><strong>{row.Month}</strong></td>
                    <td>
                      <button type="button" className="link-btn" onClick={() => onInspectOutlet(row['Outlet Code'])}>
                        {row['Outlet Code']}
                      </button>
                    </td>
                    <td>{row.outletName}</td>
                    <td>{row.outletType}</td>
                    <td>{row.territory}</td>
                    <td>{row.unitsNum.toLocaleString('en-IN')}</td>
                    <td><strong>{formatCurrency(row.valueNum)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="pagination-bar">
            <button
              type="button"
              className="secondary-btn"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span>Page {page} of {activeTotalPages}</span>
            <button
              type="button"
              className="secondary-btn"
              disabled={page >= activeTotalPages}
              onClick={() => setPage((p) => Math.min(activeTotalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
