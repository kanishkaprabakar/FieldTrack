import { useEffect, useState, useCallback } from 'react'
import { Eye, AlertTriangle, ClipboardCheck, Users, Target } from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts'
import { api, formatCrores } from '../api'
import type { MonitoringResponse } from '../types'

interface MonitoringPageProps {
  refreshSignal: number
  onInspectOutlet: (outletCode: string) => void
}

export function MonitoringPage({ refreshSignal, onInspectOutlet }: MonitoringPageProps) {
  const [data, setData] = useState<MonitoringResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [territoryFilter, setTerritoryFilter] = useState('All')
  const [followUpPage, setFollowUpPage] = useState(1)

  const fetchMonitoring = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      const res = await api.get<MonitoringResponse>('/api/monitoring')
      setData(res.data)
    } catch {
      setError('Unable to load manager monitoring data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchMonitoring()
  }, [fetchMonitoring, refreshSignal])

  if (loading) {
    return <div className="panel-card"><p>Loading manager monitoring analytics...</p></div>
  }

  if (error || !data) {
    return <div className="error-message">{error || 'Monitoring data unavailable.'}</div>
  }

  const territories = Array.from(new Set(data.followUpOutlets.map((f) => f.territory))).sort()
  const filteredFollowUps = data.followUpOutlets.filter(
    (item) => territoryFilter === 'All' || item.territory === territoryFilter
  )

  const pageSize = 15
  const totalFollowUpPages = Math.max(1, Math.ceil(filteredFollowUps.length / pageSize))
  const pagedFollowUps = filteredFollowUps.slice(
    (followUpPage - 1) * pageSize,
    followUpPage * pageSize
  )

  const chartData = data.bdmComparison.map((b) => ({
    name: b.Name.split(' ')[0],
    visits: b.visitsCompleted,
    followUps: b.followUpsLogged,
    inTerritory: b.inTerritoryCovered
  }))

  return (
    <section>
      <div className="section-heading">
        <div>
          <h2>Manager Monitoring &amp; Field Visibility</h2>
          <p>BDM activity comparison, outlet coverage, follow-up alerts, and visit checklist reviews</p>
        </div>
        <span className="live-label"><span></span> LIVE MONITORING</span>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon blue"><Users size={20} /></div>
          <p>Avg Territory Coverage</p>
          <h2>{data.summary.avgCoveragePct}%</h2>
          <span className="stat-note">
            {data.summary.visitedOutletsCount} visited • {data.summary.unvisitedOutletsCount} unvisited
          </span>
        </div>
        <div className="stat-card">
          <div className="stat-icon orange"><AlertTriangle size={20} /></div>
          <p>Outlets Requiring Follow-Up</p>
          <h2>{data.summary.outletsRequiringFollowUp}</h2>
          <span className="stat-note">Based on latest visit status &amp; remarks</span>
        </div>
        <div className="stat-card">
          <div className="stat-icon green"><ClipboardCheck size={20} /></div>
          <p>Checklist Reviews</p>
          <h2>{data.summary.checklistReviewsCount}</h2>
          <span className="stat-note">Visits with completed store checklists</span>
        </div>
        <div className="stat-card">
          <div className="stat-icon purple"><Target size={20} /></div>
          <p>Active Field BDMs</p>
          <h2>{data.summary.totalBdms}</h2>
          <span className="stat-note">All territories monitored</span>
        </div>
      </div>

      <div className="chart-card" style={{ marginTop: 22 }}>
        <div className="section-heading">
          <div>
            <h2>BDM Activity &amp; Performance Comparison</h2>
            <p>Total visits, in-territory outlets covered, and follow-up visits per BDM</p>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={290}>
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" tickLine={false} axisLine={false} interval={0} fontSize={11} angle={-25} textAnchor="end" height={50} />
            <YAxis tickLine={false} axisLine={false} />
            <Tooltip />
            <Legend />
            <Bar dataKey="visits" name="Total Visits" fill="#3978ef" radius={[5, 5, 0, 0]} />
            <Bar dataKey="followUps" name="Follow-Up Visits" fill="#e58b32" radius={[5, 5, 0, 0]} />
            <Bar dataKey="inTerritory" name="Outlets Covered" fill="#16a475" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="table-card" style={{ marginTop: 22 }}>
        <div className="table-header-bar">
          <h3>BDM Performance Comparison</h3>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>BDM</th>
              <th>Territory</th>
              <th>Visits</th>
              <th>Coverage</th>
              <th>Avg Duration</th>
              <th>Follow-Ups</th>
              <th>Checklists</th>
              <th>Territory Billing</th>
            </tr>
          </thead>
          <tbody>
            {data.bdmComparison.map((b) => (
              <tr key={b['BDM Code']}>
                <td><strong>{b.Name}</strong> <span className="sub-muted">({b['BDM Code']})</span></td>
                <td>{b.normalizedTerritory}</td>
                <td>{b.visitsCompleted}</td>
                <td>{b.inTerritoryCovered}/{b.territoryOutlets} ({b.coveragePct}%)</td>
                <td>{b.avgDurationMins} mins</td>
                <td>{b.followUpsLogged}</td>
                <td>{b.checklistsCompleted}</td>
                <td>{formatCrores(b.totalBilling)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="table-card" style={{ marginTop: 22 }}>
        <div className="table-header-bar">
          <div>
            <h3>Outlets Requiring Follow-Up ({filteredFollowUps.length})</h3>
            <p className="sub-muted">Outlets whose latest visit flagged follow-up, pending collection, complaint, or display issue</p>
          </div>
          <select
            className="filter-select"
            value={territoryFilter}
            onChange={(e) => {
              setTerritoryFilter(e.target.value)
              setFollowUpPage(1)
            }}
          >
            <option value="All">All Territories</option>
            {territories.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>Outlet</th>
              <th>Territory</th>
              <th>Last Visit</th>
              <th>BDM</th>
              <th>Purpose</th>
              <th>Follow-Up Reasons</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {pagedFollowUps.map((item) => (
              <tr key={item.outletCode}>
                <td><strong>{item.outletName}</strong> <span className="sub-muted">({item.outletCode})</span></td>
                <td>{item.territory}</td>
                <td>{item.lastVisitDate}</td>
                <td>{item.bdmName}</td>
                <td>{item.purpose}</td>
                <td>{item.reasons.join(' • ')}</td>
                <td>
                  <button type="button" className="link-btn" onClick={() => onInspectOutlet(item.outletCode)}>
                    <Eye size={13} /> Inspect
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="pagination-bar">
          <button
            type="button"
            className="secondary-btn"
            disabled={followUpPage <= 1}
            onClick={() => setFollowUpPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span>Page {followUpPage} of {totalFollowUpPages}</span>
          <button
            type="button"
            className="secondary-btn"
            disabled={followUpPage >= totalFollowUpPages}
            onClick={() => setFollowUpPage((p) => Math.min(totalFollowUpPages, p + 1))}
          >
            Next
          </button>
        </div>
      </div>

      <div className="panel-card" style={{ marginTop: 22 }}>
        <div className="section-heading">
          <div>
            <h2>Recent Visit Checklist Reviews</h2>
            <p>Store audit responses submitted with field check-ins</p>
          </div>
        </div>
        {data.checklistVisits.length === 0 ? (
          <p className="sub-muted">
            No visit checklists have been submitted yet. Log a new visit or edit an existing visit on the Visits page to review checklist responses here.
          </p>
        ) : (
          <div className="insights-grid">
            {data.checklistVisits.map((v) => (
              <div className="insight-card" key={v._id}>
                <div className="insight-header">
                  <strong>{v['Visit ID']} • {v['Outlet Name'] || v['Outlet Code']}</strong>
                </div>
                <p className="sub-muted" style={{ marginBottom: 8 }}>
                  {v['BDM Name']} • {v.normalizedDate || v['Visit Date']}
                </p>
                {v.checklist && (
                  <div className="checklist-summary">
                    <div><span>Availability:</span> <strong>{v.checklist.productAvailability}</strong></div>
                    <div><span>Stock:</span> <strong>{v.checklist.stockCondition}</strong></div>
                    <div><span>Display:</span> <strong>{v.checklist.displayMerchandising}</strong></div>
                    <div><span>Feedback:</span> <strong>{v.checklist.customerFeedback || '—'}</strong></div>
                    <div>
                      <span>Follow-up:</span>{' '}
                      <strong>{v.checklist.followUpRequired ? `Yes (${v.checklist.followUpNotes || 'Flagged'})` : 'No'}</strong>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
