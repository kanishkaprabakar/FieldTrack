import { useEffect, useState, useCallback } from 'react'
import { Users, Phone, MapPin, Calendar, X, CheckCircle2 } from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'
import { api, formatCrores } from '../api'
import type { BdmPerformance, Outlet, Visit } from '../types'

interface BdmDetailResponse {
  bdm: BdmPerformance
  purposeBreakdown: { purpose: string; count: number }[]
  recentVisits: Visit[]
  territoryOutlets: Outlet[]
}

interface BdmPageProps {
  refreshSignal: number
}

export function BdmPage({ refreshSignal }: BdmPageProps) {
  const [bdms, setBdms] = useState<BdmPerformance[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const [detail, setDetail] = useState<BdmDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const fetchBdms = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      const res = await api.get<BdmPerformance[]>('/api/bdms')
      setBdms(res.data)
    } catch {
      setError('Unable to load BDM profiles.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchBdms()
  }, [fetchBdms, refreshSignal])

  useEffect(() => {
    if (!selectedCode) {
      setDetail(null)
      return
    }
    let cancelled = false
    const loadDetail = async () => {
      try {
        setDetailLoading(true)
        const res = await api.get<BdmDetailResponse>(`/api/bdms/${encodeURIComponent(selectedCode)}`)
        if (!cancelled) setDetail(res.data)
      } finally {
        if (!cancelled) setDetailLoading(false)
      }
    }
    loadDetail()
    return () => {
      cancelled = true
    }
  }, [selectedCode])

  const formatPhone = (raw: string) => {
    const cleaned = String(raw || '').trim()
    if (!cleaned || cleaned === '0') return 'Not provided'
    return cleaned
  }

  return (
    <section>
      <div className="section-heading">
        <div>
          <h2>BDM Directory &amp; Performance</h2>
          <p>All 12 Business Development Managers across Tamil Nadu territories</p>
        </div>
        <span className="live-label"><span></span> {bdms.length} BDMs ACTIVE</span>
      </div>

      {error && <div className="error-message">{error}</div>}

      {loading ? (
        <div className="panel-card"><p>Loading BDM profiles...</p></div>
      ) : (
        <div className="bdm-grid">
          {bdms.map((bdm) => (
            <div className="bdm-card" key={bdm['BDM Code']}>
              <div className="bdm-card-header">
                <div className="bdm-avatar">
                  <Users size={18} />
                </div>
                <div>
                  <span className="bdm-code">{bdm['BDM Code']}</span>
                  <h3>{bdm.Name}</h3>
                </div>
                <span className="territory-chip">
                  <MapPin size={12} /> {bdm.normalizedTerritory}
                </span>
              </div>

              <div className="bdm-meta">
                <span><Phone size={13} /> {formatPhone(bdm.Phone)}</span>
                <span><Calendar size={13} /> Joined {bdm.Joined}</span>
              </div>

              <div className="bdm-metrics">
                <div>
                  <small>Visits Completed</small>
                  <strong>{bdm.visitsCompleted.toLocaleString('en-IN')}</strong>
                </div>
                <div>
                  <small>Outlets Covered</small>
                  <strong>{bdm.inTerritoryCovered}/{bdm.territoryOutlets} ({bdm.coveragePct}%)</strong>
                </div>
                <div>
                  <small>Avg Duration</small>
                  <strong>{bdm.avgDurationMins} mins</strong>
                </div>
                <div>
                  <small>Territory Billing</small>
                  <strong>{formatCrores(bdm.totalBilling)}</strong>
                </div>
              </div>

              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${bdm.coveragePct}%` }} />
              </div>

              <div className="bdm-card-footer">
                <span className="sub-muted">
                  Total network outlets visited: {bdm.outletsCovered} • Follow-ups: {bdm.followUpsLogged}
                </span>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => setSelectedCode(bdm['BDM Code'])}
                >
                  View Stats
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedCode && (
        <div className="modal-backdrop" onClick={() => setSelectedCode(null)}>
          <div className="modal-card large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="breadcrumb">BDM PROFILE • {selectedCode}</span>
                <h3>{detail?.bdm.Name || 'Loading profile...'}</h3>
              </div>
              <button type="button" className="icon-close-btn" onClick={() => setSelectedCode(null)}>
                <X size={18} />
              </button>
            </div>

            {detailLoading || !detail ? (
              <p>Loading BDM analytics...</p>
            ) : (
              <div className="modal-body">
                <div className="mini-grid">
                  <div className="mini-stat">
                    <span>Territory</span>
                    <strong>{detail.bdm.normalizedTerritory}</strong>
                    <small>{detail.bdm.territoryOutlets} outlets in territory</small>
                  </div>
                  <div className="mini-stat">
                    <span>Visits Completed</span>
                    <strong>{detail.bdm.visitsCompleted}</strong>
                    <small>Avg {detail.bdm.avgDurationMins} mins / visit</small>
                  </div>
                  <div className="mini-stat">
                    <span>In-Territory Coverage</span>
                    <strong>{detail.bdm.coveragePct}%</strong>
                    <small>{detail.bdm.inTerritoryCovered} of {detail.bdm.territoryOutlets} outlets</small>
                  </div>
                  <div className="mini-stat">
                    <span>Territory Billing</span>
                    <strong>{formatCrores(detail.bdm.totalBilling)}</strong>
                    <small>Last visit: {detail.bdm.lastVisitDate || '—'}</small>
                  </div>
                </div>

                {detail.purposeBreakdown.length > 0 && (
                  <div className="modal-subsection">
                    <h4>Visit Purpose Breakdown</h4>
                    <ResponsiveContainer width="100%" height={210}>
                      <BarChart data={detail.purposeBreakdown}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="purpose" tickLine={false} axisLine={false} interval={0} fontSize={11} angle={-15} textAnchor="end" height={45} />
                        <YAxis tickLine={false} axisLine={false} />
                        <Tooltip />
                        <Bar dataKey="count" name="Visits" fill="#3978ef" radius={[5, 5, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                <div className="modal-subsection">
                  <h4>Recent Visits ({detail.recentVisits.length})</h4>
                  <div className="table-scroll">
                    <table className="data-table compact">
                      <thead>
                        <tr>
                          <th>Visit ID</th>
                          <th>Date</th>
                          <th>Outlet</th>
                          <th>Purpose</th>
                          <th>Duration</th>
                          <th>Remarks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.recentVisits.map((v) => (
                          <tr key={v._id}>
                            <td>{v['Visit ID']}</td>
                            <td>{v.normalizedDate || v['Visit Date']}</td>
                            <td>{v['Outlet Name'] || v['Outlet Code']}</td>
                            <td>{v.normalizedPurpose || v.Purpose}</td>
                            <td>{v['Duration (mins)'] ? `${v['Duration (mins)']} mins` : 'Open'}</td>
                            <td>
                              {v.Remarks || '—'}
                              {v.checklist && <CheckCircle2 size={13} color="#16a475" style={{ marginLeft: 6 }} />}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
