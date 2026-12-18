import { useEffect, useState, useCallback } from 'react'
import { Search, Map as MapIcon, List, X, MapPin, Phone, User, Receipt, Calendar } from 'lucide-react'
import { api, formatCurrency } from '../api'
import type { Outlet, OutletDetailResponse, PaginatedOutletsResponse } from '../types'
import { OutletMap } from './OutletMap'

interface OutletsPageProps {
  refreshSignal: number
  initialOutletCode?: string | null
  onClearInitialOutlet?: () => void
}

export function OutletsPage({ refreshSignal, initialOutletCode, onClearInitialOutlet }: OutletsPageProps) {
  const [viewMode, setViewMode] = useState<'table' | 'map'>('table')
  const [outlets, setOutlets] = useState<Outlet[]>([])
  const [mapOutlets, setMapOutlets] = useState<Outlet[]>([])
  const [search, setSearch] = useState('')
  const [territory, setTerritory] = useState('All')
  const [status, setStatus] = useState('All')
  const [type, setType] = useState('All')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [territories, setTerritories] = useState<string[]>([])
  const [statuses, setStatuses] = useState<string[]>(['Active', 'Dormant', 'Hold', 'Inactive', 'Unknown'])
  const [types, setTypes] = useState<string[]>([])

  const [loading, setLoading] = useState(false)
  const [mapLoading, setMapLoading] = useState(false)
  const [error, setError] = useState('')

  const [selectedCode, setSelectedCode] = useState<string | null>(initialOutletCode || null)
  const [detail, setDetail] = useState<OutletDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')

  const fetchOutlets = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      const response = await api.get<PaginatedOutletsResponse>('/api/outlets', {
        params: {
          paginated: 'true',
          page,
          limit: 25,
          search: search.trim(),
          territory,
          status,
          type
        }
      })
      setOutlets(response.data.items)
      setTotal(response.data.total)
      setTotalPages(response.data.totalPages)
      setTerritories(response.data.filters.territories)
      setStatuses(response.data.filters.statuses)
      setTypes(response.data.filters.types)
    } catch {
      setError('Unable to load outlets. Please check the backend server.')
    } finally {
      setLoading(false)
    }
  }, [page, search, territory, status, type])

  const fetchMapOutlets = useCallback(async () => {
    try {
      setMapLoading(true)
      setError('')
      const response = await api.get<Outlet[]>('/api/outlets', {
        params: {
          limit: 'all',
          hasCoords: 'true',
          search: search.trim(),
          territory,
          status,
          type
        }
      })
      setMapOutlets(response.data)
    } catch {
      setError('Unable to load outlet map coordinates.')
    } finally {
      setMapLoading(false)
    }
  }, [search, territory, status, type])

  useEffect(() => {
    fetchOutlets()
  }, [fetchOutlets, refreshSignal])

  useEffect(() => {
    if (viewMode === 'map') {
      fetchMapOutlets()
    }
  }, [viewMode, fetchMapOutlets, refreshSignal])

  useEffect(() => {
    if (initialOutletCode) {
      setSelectedCode(initialOutletCode)
    }
  }, [initialOutletCode])

  useEffect(() => {
    if (!selectedCode) {
      setDetail(null)
      return
    }
    let cancelled = false
    const loadDetail = async () => {
      try {
        setDetailLoading(true)
        setDetailError('')
        const res = await api.get<OutletDetailResponse>(`/api/outlets/${encodeURIComponent(selectedCode)}`)
        if (!cancelled) setDetail(res.data)
      } catch {
        if (!cancelled) setDetailError('Unable to load outlet details.')
      } finally {
        if (!cancelled) setDetailLoading(false)
      }
    }
    loadDetail()
    return () => {
      cancelled = true
    }
  }, [selectedCode])

  const closeDetail = () => {
    setSelectedCode(null)
    if (onClearInitialOutlet) onClearInitialOutlet()
  }

  const getStatusBadgeStyle = (val: string) => {
    if (val === 'Active') return { color: '#16845b', background: '#e8f7ef' }
    if (val === 'Dormant') return { color: '#b45309', background: '#fff4e5' }
    if (val === 'Inactive') return { color: '#b91c1c', background: '#fee2e2' }
    if (val === 'Hold') return { color: '#4338ca', background: '#e0e7ff' }
    return { color: '#475569', background: '#f1f5f9' }
  }

  return (
    <section>
      <div className="section-heading">
        <div>
          <h2>Outlet Directory</h2>
          <p>Browse all 820 retail outlets, inspect details, and explore locations on the map</p>
        </div>
        <div className="view-toggle">
          <button
            type="button"
            className={`toggle-btn ${viewMode === 'table' ? 'active' : ''}`}
            onClick={() => setViewMode('table')}
          >
            <List size={15} /> Directory
          </button>
          <button
            type="button"
            className={`toggle-btn ${viewMode === 'map' ? 'active' : ''}`}
            onClick={() => setViewMode('map')}
          >
            <MapIcon size={15} /> Interactive Map
          </button>
        </div>
      </div>

      <div className="filter-panel">
        <div className="filter-row">
          <div className="search-box">
            <Search size={18} color="#64748b" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search by outlet, code, town, owner or phone..."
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
            {territories.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select
            className="filter-select"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(1)
            }}
          >
            <option value="All">All Statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            className="filter-select"
            value={type}
            onChange={(e) => {
              setType(e.target.value)
              setPage(1)
            }}
          >
            <option value="All">All Types</option>
            {types.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <p className="filter-meta">
          Showing {outlets.length} on page {page} of {totalPages} ({total.toLocaleString('en-IN')} matching outlets)
        </p>
      </div>

      {error && <div className="error-message">{error}</div>}

      {viewMode === 'map' ? (
        mapLoading ? (
          <div className="panel-card"><p>Loading outlet GPS coordinates...</p></div>
        ) : (
          <OutletMap outlets={mapOutlets} onSelectOutlet={(code) => setSelectedCode(code)} />
        )
      ) : loading ? (
        <div className="panel-card"><p>Loading outlets...</p></div>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Outlet Code</th>
                <th>Outlet Name</th>
                <th>Type</th>
                <th>Territory / Town</th>
                <th>Owner Name</th>
                <th>Phone</th>
                <th>Coordinates</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {outlets.map((outlet) => {
                const displayStatus = outlet.normalizedStatus || outlet.Status || 'Unknown'
                const badge = getStatusBadgeStyle(displayStatus)
                return (
                  <tr key={outlet._id}>
                    <td><strong>{outlet['Outlet Code']}</strong></td>
                    <td>{outlet['Outlet Name'] || '—'}</td>
                    <td>{outlet.Type || '—'}</td>
                    <td>
                      {outlet.normalizedTown || outlet.Town || '—'}
                      {outlet.Town && outlet.normalizedTown && outlet.Town !== outlet.normalizedTown && (
                        <span className="sub-muted"> ({outlet.Town})</span>
                      )}
                    </td>
                    <td>{outlet['Owner Name'] || '—'}</td>
                    <td>{outlet.Phone || '—'}</td>
                    <td className="mono-cell">
                      {typeof outlet.latitudeNum === 'number' && typeof outlet.longitudeNum === 'number'
                        ? `${outlet.latitudeNum.toFixed(4)}, ${outlet.longitudeNum.toFixed(4)}`
                        : '—'}
                    </td>
                    <td>
                      <span className="pill-badge" style={badge}>{displayStatus}</span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => setSelectedCode(outlet['Outlet Code'])}
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          {outlets.length === 0 && (
            <p style={{ padding: 24, color: '#64748b' }}>No matching outlets found.</p>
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
            <span>Page {page} of {totalPages}</span>
            <button
              type="button"
              className="secondary-btn"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {selectedCode && (
        <div className="modal-backdrop" onClick={closeDetail}>
          <div className="modal-card large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="breadcrumb">OUTLET PROFILE • {selectedCode}</span>
                <h3>{detail?.outlet['Outlet Name'] || 'Loading outlet...'}</h3>
              </div>
              <button type="button" className="icon-close-btn" onClick={closeDetail}>
                <X size={18} />
              </button>
            </div>

            {detailLoading ? (
              <p>Loading outlet details...</p>
            ) : detailError ? (
              <div className="error-message">{detailError}</div>
            ) : detail && (
              <div className="modal-body">
                <div className="detail-grid">
                  <div className="detail-item">
                    <User size={15} />
                    <div>
                      <span>Owner &amp; Contact</span>
                      <strong>{detail.outlet['Owner Name'] || '—'}</strong>
                      <small><Phone size={12} /> {detail.outlet.Phone || 'No phone'}</small>
                    </div>
                  </div>
                  <div className="detail-item">
                    <MapPin size={15} />
                    <div>
                      <span>Territory &amp; Coordinates</span>
                      <strong>{detail.outlet.normalizedTown || detail.outlet.Town} ({detail.outlet.Type})</strong>
                      <small>
                        {detail.outlet.latitudeNum !== null && detail.outlet.longitudeNum !== null
                          ? `${detail.outlet.latitudeNum}, ${detail.outlet.longitudeNum}`
                          : 'No GPS coordinates recorded'}
                      </small>
                    </div>
                  </div>
                  <div className="detail-item">
                    <Calendar size={15} />
                    <div>
                      <span>Onboarding &amp; Terms</span>
                      <strong>Status: {detail.outlet.normalizedStatus || detail.outlet.Status}</strong>
                      <small>
                        Onboarded: {detail.outlet.normalizedOnboarded || detail.outlet.Onboarded || '—'} • Credit: {detail.outlet['Credit Days'] || '—'}
                      </small>
                    </div>
                  </div>
                  <div className="detail-item">
                    <Receipt size={15} />
                    <div>
                      <span>Total Billing &amp; Territory BDM</span>
                      <strong>{formatCurrency(detail.billingSummary.totalValue)} ({detail.billingSummary.totalUnits} units)</strong>
                      <small>
                        Assigned BDM: {detail.bdm ? `${detail.bdm.Name} (${detail.bdm['BDM Code']})` : 'Unassigned'}
                      </small>
                    </div>
                  </div>
                </div>

                {detail.billingHistory.length > 0 && (
                  <div className="modal-subsection">
                    <h4>Monthly Billing History</h4>
                    <div className="mini-grid">
                      {detail.billingHistory.map((b) => (
                        <div className="mini-stat" key={b.month}>
                          <span>{b.month}</span>
                          <strong>{b.units} units</strong>
                          <small>{formatCurrency(b.value)}</small>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="modal-subsection">
                  <h4>Recent Visits ({detail.recentVisits.length})</h4>
                  {detail.recentVisits.length === 0 ? (
                    <p className="sub-muted">No visits recorded for this outlet yet.</p>
                  ) : (
                    <div className="table-scroll">
                      <table className="data-table compact">
                        <thead>
                          <tr>
                            <th>Visit ID</th>
                            <th>Date</th>
                            <th>BDM</th>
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
                              <td>{v['BDM Name']}</td>
                              <td>{v.normalizedPurpose || v.Purpose}</td>
                              <td>{v['Duration (mins)'] ? `${v['Duration (mins)']} mins` : 'Open'}</td>
                              <td>{v.Remarks || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
