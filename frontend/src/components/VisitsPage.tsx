import { useEffect, useState, useCallback, type FormEvent } from 'react'
import {
  Search,
  Plus,
  LocateFixed,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ClipboardCheck,
  X
} from 'lucide-react'
import { api } from '../api'
import type {
  BdmPerformance,
  Outlet,
  PaginatedVisitsResponse,
  Visit,
  VisitChecklist,
  VisitGps
} from '../types'

interface VisitsPageProps {
  refreshSignal: number
  onVisitSaved: () => void
}

const PURPOSES = [
  'Routine visit',
  'Collection',
  'Stock check',
  'Follow up',
  'Order',
  'Complaint',
  'New onboarding'
]

function getCurrentTimeHHMM() {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

function getTodayISO() {
  return new Date().toISOString().slice(0, 10)
}

function computeMinutesDiff(start: string, end: string): number | null {
  const s = start.match(/^(\d{1,2}):(\d{2})$/)
  const e = end.match(/^(\d{1,2}):(\d{2})$/)
  if (!s || !e) return null
  const startMins = Number(s[1]) * 60 + Number(s[2])
  const endMins = Number(e[1]) * 60 + Number(e[2])
  return endMins >= startMins ? endMins - startMins : null
}

const EMPTY_CHECKLIST: VisitChecklist = {
  productAvailability: 'Full Stock',
  stockCondition: 'Good',
  displayMerchandising: 'Compliant',
  customerFeedback: '',
  followUpRequired: false,
  followUpNotes: ''
}

export function VisitsPage({ refreshSignal, onVisitSaved }: VisitsPageProps) {
  const [visits, setVisits] = useState<Visit[]>([])
  const [summary, setSummary] = useState<PaginatedVisitsResponse['summary'] | null>(null)
  const [bdms, setBdms] = useState<BdmPerformance[]>([])
  const [allOutlets, setAllOutlets] = useState<Outlet[]>([])
  const [territories, setTerritories] = useState<string[]>([])

  const [search, setSearch] = useState('')
  const [bdmFilter, setBdmFilter] = useState('All')
  const [purposeFilter, setPurposeFilter] = useState('All')
  const [territoryFilter, setTerritoryFilter] = useState('All')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [checklistOnly, setChecklistOnly] = useState(false)
  const [followUpOnly, setFollowUpOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // New Visit / Check-In Form State
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [outletSearch, setOutletSearch] = useState('')
  const [bdmCode, setBdmCode] = useState('')
  const [outletCode, setOutletCode] = useState('')
  const [visitDate, setVisitDate] = useState(getTodayISO)
  const [checkIn, setCheckIn] = useState(getCurrentTimeHHMM)
  const [checkOut, setCheckOut] = useState('')
  const [purpose, setPurpose] = useState('Routine visit')
  const [remarks, setRemarks] = useState('')
  const [checklist, setChecklist] = useState<VisitChecklist>({ ...EMPTY_CHECKLIST })
  const [gps, setGps] = useState<VisitGps | null>(null)
  const [gpsMessage, setGpsMessage] = useState('')
  const [gpsWarning, setGpsWarning] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [formSuccess, setFormSuccess] = useState('')

  // Visit Detail / Check-out Modal
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null)
  const [checkoutTime, setCheckoutTime] = useState(getCurrentTimeHHMM)
  const [checkoutRemarks, setCheckoutRemarks] = useState('')
  const [checkoutChecklist, setCheckoutChecklist] = useState<VisitChecklist>({ ...EMPTY_CHECKLIST })
  const [updatingVisit, setUpdatingVisit] = useState(false)
  const [modalError, setModalError] = useState('')

  const fetchVisits = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      const res = await api.get<PaginatedVisitsResponse>('/api/visits', {
        params: {
          page,
          limit: 25,
          search: search.trim(),
          bdmCode,
          purpose: purposeFilter,
          territory: territoryFilter,
          dateFrom,
          dateTo,
          hasChecklist: checklistOnly ? 'true' : '',
          followUpOnly: followUpOnly ? 'true' : ''
        }
      })
      setVisits(res.data.items)
      setTotal(res.data.total)
      setTotalPages(res.data.totalPages)
      setSummary(res.data.summary)
      setTerritories(res.data.filters.territories)
    } catch {
      setError('Unable to load visit logs.')
    } finally {
      setLoading(false)
    }
  }, [page, search, bdmFilter, purposeFilter, territoryFilter, dateFrom, dateTo, checklistOnly, followUpOnly])

  useEffect(() => {
    fetchVisits()
  }, [fetchVisits, refreshSignal])

  useEffect(() => {
    const loadReferenceData = async () => {
      try {
        const [bdmRes, outletRes] = await Promise.all([
          api.get<BdmPerformance[]>('/api/bdms'),
          api.get<Outlet[]>('/api/outlets', { params: { limit: 'all' } })
        ])
        setBdms(bdmRes.data)
        setAllOutlets(outletRes.data)
        if (bdmRes.data.length > 0) setBdmCode((prev) => prev || bdmRes.data[0]['BDM Code'])
        if (outletRes.data.length > 0) setOutletCode((prev) => prev || outletRes.data[0]['Outlet Code'])
      } catch {
        // Handled by main page error state if backend is offline
      }
    }
    loadReferenceData()
  }, [])

  const captureGps = () => {
    setGpsWarning('')
    setGpsMessage('Requesting browser GPS permission...')
    if (!navigator.geolocation) {
      setGpsMessage('')
      setGpsWarning('Geolocation is unavailable in this browser. Visit can still be logged.')
      setGps({ latitude: null, longitude: null, status: 'unavailable' })
      return
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: VisitGps = {
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy),
          status: 'granted',
          capturedAt: new Date().toISOString()
        }
        setGps(coords)
        setGpsMessage(`GPS captured: ${coords.latitude}, ${coords.longitude} (±${coords.accuracy}m)`)
      },
      (err) => {
        setGpsMessage('')
        const status = err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable'
        setGps({ latitude: null, longitude: null, status })
        setGpsWarning(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Check-in will continue without GPS coordinates.'
            : `GPS capture failed (${err.message}). Check-in will continue without coordinates.`
        )
      },
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }

  const calculatedDuration = checkOut ? computeMinutesDiff(checkIn, checkOut) : null

  const filteredFormOutlets = allOutlets.filter((o) => {
    if (!outletSearch.trim()) return true
    const q = outletSearch.toLowerCase()
    return (
      o['Outlet Code'].toLowerCase().includes(q) ||
      o['Outlet Name'].toLowerCase().includes(q) ||
      (o.normalizedTown || o.Town).toLowerCase().includes(q)
    )
  })

  const handleCreateVisit = async (e: FormEvent) => {
    e.preventDefault()
    setFormError('')
    setFormSuccess('')

    if (checkOut && calculatedDuration === null) {
      setFormError('Check-out time cannot be earlier than check-in time.')
      return
    }

    try {
      setSubmitting(true)
      const res = await api.post<Visit>('/api/visits', {
        bdmCode,
        outletCode,
        visitDate,
        checkIn,
        checkOut: checkOut || undefined,
        purpose,
        remarks,
        gps,
        checklist
      })
      setFormSuccess(`Visit ${res.data['Visit ID']} saved successfully!`)
      setRemarks('')
      setCheckOut('')
      setChecklist({ ...EMPTY_CHECKLIST })
      setPage(1)
      await fetchVisits()
      onVisitSaved()
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to save visit. Please verify all required fields.'
      setFormError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const openVisitModal = (visit: Visit) => {
    setSelectedVisit(visit)
    setCheckoutTime(visit['Check Out'] || getCurrentTimeHHMM())
    setCheckoutRemarks(visit.Remarks || '')
    setCheckoutChecklist(visit.checklist ? { ...visit.checklist } : { ...EMPTY_CHECKLIST })
    setModalError('')
  }

  const handleUpdateVisit = async (e: FormEvent, includeCheckOut: boolean) => {
    e.preventDefault()
    if (!selectedVisit) return
    setModalError('')

    if (includeCheckOut && computeMinutesDiff(selectedVisit['Check In'], checkoutTime) === null) {
      setModalError(`Check-out time (${checkoutTime}) cannot be earlier than Check-in (${selectedVisit['Check In']}).`)
      return
    }

    try {
      setUpdatingVisit(true)
      await api.patch(`/api/visits/${encodeURIComponent(selectedVisit['Visit ID'])}`, {
        ...(includeCheckOut ? { checkOut: checkoutTime } : {}),
        remarks: checkoutRemarks,
        checklist: checkoutChecklist
      })
      setSelectedVisit(null)
      await fetchVisits()
      onVisitSaved()
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Unable to update visit.'
      setModalError(msg)
    } finally {
      setUpdatingVisit(false)
    }
  }

  return (
    <section>
      <div className="section-heading">
        <div>
          <h2>Visit Management &amp; Field Checklist</h2>
          <p>Log BDM check-ins with GPS coordinates, calculate visit duration, and review 5,900+ visits</p>
        </div>
        <button
          type="button"
          className="primary-btn"
          onClick={() => {
            setShowCreateForm((prev) => !prev)
            setFormError('')
            setFormSuccess('')
          }}
        >
          <Plus size={16} /> {showCreateForm ? 'Close Check-In Form' : 'New Visit / Check-In'}
        </button>
      </div>

      {formSuccess && <div className="success-banner">{formSuccess}</div>}

      {showCreateForm && (
        <form className="panel-card form-card" onSubmit={handleCreateVisit}>
          <div className="form-header">
            <div>
              <h3>Log New Outlet Visit</h3>
              <p className="sub-muted">Record check-in, optional check-out, GPS coordinates, and store checklist</p>
            </div>
            <button type="button" className="secondary-btn" onClick={captureGps}>
              <LocateFixed size={15} /> Capture GPS Coordinates
            </button>
          </div>

          {gpsMessage && <div className="info-banner">{gpsMessage}</div>}
          {gpsWarning && (
            <div className="warn-banner">
              <AlertTriangle size={15} /> {gpsWarning}
            </div>
          )}
          {formError && <div className="error-message">{formError}</div>}

          <div className="form-grid">
            <label className="form-field">
              <span>Business Development Manager *</span>
              <select value={bdmCode} onChange={(e) => setBdmCode(e.target.value)} required>
                {bdms.map((b) => (
                  <option key={b['BDM Code']} value={b['BDM Code']}>
                    {b['BDM Code']} — {b.Name} ({b.normalizedTerritory})
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span>Filter Outlets (820)</span>
              <input
                value={outletSearch}
                onChange={(e) => {
                  const val = e.target.value
                  setOutletSearch(val)
                  const firstMatch = allOutlets.find((o) =>
                    `${o['Outlet Code']} ${o['Outlet Name']} ${o.normalizedTown || o.Town}`
                      .toLowerCase()
                      .includes(val.toLowerCase())
                  )
                  if (firstMatch) setOutletCode(firstMatch['Outlet Code'])
                }}
                placeholder="Type outlet code, name or town..."
              />
            </label>

            <label className="form-field">
              <span>Select Outlet * ({filteredFormOutlets.length} matches)</span>
              <select value={outletCode} onChange={(e) => setOutletCode(e.target.value)} required>
                {filteredFormOutlets.slice(0, 150).map((o) => (
                  <option key={o['Outlet Code']} value={o['Outlet Code']}>
                    {o['Outlet Code']} — {o['Outlet Name']} ({o.normalizedTown || o.Town})
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span>Visit Date *</span>
              <input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} required />
            </label>

            <label className="form-field">
              <span>Purpose *</span>
              <select value={purpose} onChange={(e) => setPurpose(e.target.value)} required>
                {PURPOSES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span>Check-In Time *</span>
              <div className="inline-input">
                <input type="time" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} required />
                <button type="button" className="secondary-btn" onClick={() => setCheckIn(getCurrentTimeHHMM())}>
                  Now
                </button>
              </div>
            </label>

            <label className="form-field">
              <span>Check-Out Time (Optional)</span>
              <div className="inline-input">
                <input type="time" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
                <button type="button" className="secondary-btn" onClick={() => setCheckOut(getCurrentTimeHHMM())}>
                  Now
                </button>
              </div>
              {checkOut && (
                <small className={calculatedDuration === null ? 'text-danger' : 'text-ok'}>
                  {calculatedDuration === null
                    ? 'Check-out must be later than check-in'
                    : `Calculated Duration: ${calculatedDuration} mins`}
                </small>
              )}
            </label>

            <label className="form-field span-2">
              <span>Visit Remarks</span>
              <input
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Notes on order discussion, owner availability, or issues..."
              />
            </label>
          </div>

          <div className="checklist-box">
            <h4><ClipboardCheck size={16} /> Visit Checklist</h4>
            <div className="form-grid">
              <label className="form-field">
                <span>Product Availability</span>
                <select
                  value={checklist.productAvailability}
                  onChange={(e) => setChecklist({ ...checklist, productAvailability: e.target.value })}
                >
                  <option value="Full Stock">Full Stock (All iPhone SKUs)</option>
                  <option value="Partial Stock">Partial Stock</option>
                  <option value="Low Stock">Low Stock</option>
                  <option value="Out of Stock">Out of Stock</option>
                </select>
              </label>

              <label className="form-field">
                <span>Stock Condition</span>
                <select
                  value={checklist.stockCondition}
                  onChange={(e) => setChecklist({ ...checklist, stockCondition: e.target.value })}
                >
                  <option value="Good">Good (Sealed &amp; Clean)</option>
                  <option value="Minor Damage">Minor Packaging Wear</option>
                  <option value="Damaged / Expired">Damaged / Issue Found</option>
                </select>
              </label>

              <label className="form-field">
                <span>Display &amp; Merchandising</span>
                <select
                  value={checklist.displayMerchandising}
                  onChange={(e) => setChecklist({ ...checklist, displayMerchandising: e.target.value })}
                >
                  <option value="Compliant">Compliant with Apple Norms</option>
                  <option value="Needs Improvement">Needs Improvement</option>
                  <option value="Non-Compliant">Non-Compliant</option>
                </select>
              </label>

              <label className="form-field">
                <span>Customer Feedback</span>
                <input
                  value={checklist.customerFeedback}
                  onChange={(e) => setChecklist({ ...checklist, customerFeedback: e.target.value })}
                  placeholder="Demand feedback, pricing comments, or promo requests..."
                />
              </label>

              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={checklist.followUpRequired}
                  onChange={(e) => setChecklist({ ...checklist, followUpRequired: e.target.checked })}
                />
                <span>Follow-up Required</span>
              </label>

              {checklist.followUpRequired && (
                <label className="form-field span-2">
                  <span>Follow-up Action Details</span>
                  <input
                    value={checklist.followUpNotes}
                    onChange={(e) => setChecklist({ ...checklist, followUpNotes: e.target.value })}
                    placeholder="Describe required follow-up action..."
                  />
                </label>
              )}
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="primary-btn" disabled={submitting}>
              {submitting ? 'Saving Visit...' : checkOut ? 'Save Completed Visit' : 'Check In & Save Visit'}
            </button>
          </div>
        </form>
      )}

      {summary && (
        <div className="mini-summary-row">
          <div className="mini-kpi"><span>Matching Visits</span><strong>{summary.totalMatching.toLocaleString('en-IN')}</strong></div>
          <div className="mini-kpi"><span>Avg Duration</span><strong>{summary.avgDurationMins} mins</strong></div>
          <div className="mini-kpi"><span>With Checklist</span><strong>{summary.withChecklist.toLocaleString('en-IN')}</strong></div>
          <div className="mini-kpi"><span>With GPS</span><strong>{summary.withGps.toLocaleString('en-IN')}</strong></div>
          <div className="mini-kpi"><span>Follow-Up Flagged</span><strong>{summary.followUpFlagged.toLocaleString('en-IN')}</strong></div>
        </div>
      )}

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
              placeholder="Search Visit ID, BDM, outlet, remarks..."
            />
          </div>

          <select
            className="filter-select"
            value={bdmFilter}
            onChange={(e) => {
              setBdmFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="All">All BDMs</option>
            {bdms.map((b) => (
              <option key={b['BDM Code']} value={b['BDM Code']}>
                {b.Name} ({b.normalizedTerritory})
              </option>
            ))}
          </select>

          <select
            className="filter-select"
            value={purposeFilter}
            onChange={(e) => {
              setPurposeFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="All">All Purposes</option>
            {PURPOSES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>

          <select
            className="filter-select"
            value={territoryFilter}
            onChange={(e) => {
              setTerritoryFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="All">All Territories</option>
            {territories.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div className="filter-row secondary-filters">
          <label className="date-filter">
            <span>From</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value)
                setPage(1)
              }}
            />
          </label>
          <label className="date-filter">
            <span>To</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value)
                setPage(1)
              }}
            />
          </label>
          <label className="checkbox-field inline">
            <input
              type="checkbox"
              checked={checklistOnly}
              onChange={(e) => {
                setChecklistOnly(e.target.checked)
                setPage(1)
              }}
            />
            <span>With Checklist Only</span>
          </label>
          <label className="checkbox-field inline">
            <input
              type="checkbox"
              checked={followUpOnly}
              onChange={(e) => {
                setFollowUpOnly(e.target.checked)
                setPage(1)
              }}
            />
            <span>Follow-up Flagged Only</span>
          </label>
          <span className="filter-meta">
            Showing {visits.length} on page {page} of {totalPages} ({total.toLocaleString('en-IN')} total)
          </span>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      {loading ? (
        <div className="panel-card"><p>Loading visits...</p></div>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Visit ID</th>
                <th>Date</th>
                <th>BDM</th>
                <th>Outlet</th>
                <th>Territory</th>
                <th>Purpose</th>
                <th>Timing &amp; Duration</th>
                <th>GPS / Checklist</th>
                <th>Remarks</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {visits.map((v) => (
                <tr key={v._id}>
                  <td><strong>{v['Visit ID']}</strong></td>
                  <td>{v.normalizedDate || v['Visit Date']}</td>
                  <td>{v['BDM Name']} <span className="sub-muted">({v['BDM Code']})</span></td>
                  <td>{v['Outlet Name'] || v['Outlet Code']} <span className="sub-muted">({v['Outlet Code']})</span></td>
                  <td>{v.territory || '—'}</td>
                  <td>{v.normalizedPurpose || v.Purpose}</td>
                  <td>
                    <div>In: {v['Check In'] || '—'}{v['Check Out'] ? ` • Out: ${v['Check Out']}` : ''}</div>
                    <small className="sub-muted">
                      {v['Duration (mins)'] ? `${v['Duration (mins)']} mins` : 'Duration not recorded'}
                    </small>
                  </td>
                  <td>
                    <div className="badge-stack">
                      {v.gpsCaptured && (
                        <span className="pill-badge" style={{ color: '#1d4ed8', background: '#dbeafe' }}>
                          GPS
                        </span>
                      )}
                      {v.checklistDone && (
                        <span className="pill-badge" style={{ color: '#16845b', background: '#e8f7ef' }}>
                          Checklist
                        </span>
                      )}
                      {v.followUp?.required && (
                        <span className="pill-badge" style={{ color: '#b45309', background: '#fff4e5' }}>
                          Follow-up
                        </span>
                      )}
                      {!v.gpsCaptured && !v.checklistDone && !v.followUp?.required && '—'}
                    </div>
                  </td>
                  <td>{v.Remarks || '—'}</td>
                  <td>
                    <button type="button" className="link-btn" onClick={() => openVisitModal(v)}>
                      {!v['Check Out'] ? 'Check-out / Edit' : 'View Checklist'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {visits.length === 0 && <p style={{ padding: 24, color: '#64748b' }}>No matching visits found.</p>}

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

      {selectedVisit && (
        <div className="modal-backdrop" onClick={() => setSelectedVisit(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="breadcrumb">VISIT {selectedVisit['Visit ID']} • {selectedVisit.normalizedDate || selectedVisit['Visit Date']}</span>
                <h3>{selectedVisit['Outlet Name'] || selectedVisit['Outlet Code']}</h3>
              </div>
              <button type="button" className="icon-close-btn" onClick={() => setSelectedVisit(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              <p className="sub-muted">
                BDM: <strong>{selectedVisit['BDM Name']}</strong> • Check-In: <strong>{selectedVisit['Check In']}</strong>
                {selectedVisit['Check Out'] && <> • Check-Out: <strong>{selectedVisit['Check Out']}</strong></>}
                {selectedVisit['Duration (mins)'] && <> • Duration: <strong>{selectedVisit['Duration (mins)']} mins</strong></>}
              </p>

              {selectedVisit.gps && (
                <div className="info-banner">
                  <CheckCircle2 size={15} />
                  {selectedVisit.gps.latitude !== null && selectedVisit.gps.longitude !== null
                    ? `Check-in GPS: ${selectedVisit.gps.latitude}, ${selectedVisit.gps.longitude} (status: ${selectedVisit.gps.status})`
                    : `GPS Status: ${selectedVisit.gps.status}`}
                </div>
              )}

              {modalError && <div className="error-message">{modalError}</div>}

              <form onSubmit={(e) => handleUpdateVisit(e, !selectedVisit['Check Out'])}>
                <div className="form-grid">
                  {!selectedVisit['Check Out'] && (
                    <label className="form-field">
                      <span><Clock size={13} /> Check-Out Time</span>
                      <div className="inline-input">
                        <input
                          type="time"
                          value={checkoutTime}
                          onChange={(e) => setCheckoutTime(e.target.value)}
                          required
                        />
                        <button type="button" className="secondary-btn" onClick={() => setCheckoutTime(getCurrentTimeHHMM())}>
                          Now
                        </button>
                      </div>
                      <small className="sub-muted">
                        Calculated duration:{' '}
                        {computeMinutesDiff(selectedVisit['Check In'], checkoutTime) ?? 'Invalid (earlier than check-in)'}{' '}
                        {computeMinutesDiff(selectedVisit['Check In'], checkoutTime) !== null ? 'mins' : ''}
                      </small>
                    </label>
                  )}

                  <label className="form-field span-2">
                    <span>Remarks</span>
                    <input
                      value={checkoutRemarks}
                      onChange={(e) => setCheckoutRemarks(e.target.value)}
                    />
                  </label>

                  <label className="form-field">
                    <span>Product Availability</span>
                    <select
                      value={checkoutChecklist.productAvailability}
                      onChange={(e) =>
                        setCheckoutChecklist({ ...checkoutChecklist, productAvailability: e.target.value })
                      }
                    >
                      <option value="Full Stock">Full Stock</option>
                      <option value="Partial Stock">Partial Stock</option>
                      <option value="Low Stock">Low Stock</option>
                      <option value="Out of Stock">Out of Stock</option>
                    </select>
                  </label>

                  <label className="form-field">
                    <span>Stock Condition</span>
                    <select
                      value={checkoutChecklist.stockCondition}
                      onChange={(e) =>
                        setCheckoutChecklist({ ...checkoutChecklist, stockCondition: e.target.value })
                      }
                    >
                      <option value="Good">Good</option>
                      <option value="Minor Damage">Minor Damage</option>
                      <option value="Damaged / Expired">Damaged / Expired</option>
                    </select>
                  </label>

                  <label className="form-field">
                    <span>Display &amp; Merchandising</span>
                    <select
                      value={checkoutChecklist.displayMerchandising}
                      onChange={(e) =>
                        setCheckoutChecklist({ ...checkoutChecklist, displayMerchandising: e.target.value })
                      }
                    >
                      <option value="Compliant">Compliant</option>
                      <option value="Needs Improvement">Needs Improvement</option>
                      <option value="Non-Compliant">Non-Compliant</option>
                    </select>
                  </label>

                  <label className="form-field">
                    <span>Customer Feedback</span>
                    <input
                      value={checkoutChecklist.customerFeedback}
                      onChange={(e) =>
                        setCheckoutChecklist({ ...checkoutChecklist, customerFeedback: e.target.value })
                      }
                    />
                  </label>

                  <label className="checkbox-field">
                    <input
                      type="checkbox"
                      checked={checkoutChecklist.followUpRequired}
                      onChange={(e) =>
                        setCheckoutChecklist({ ...checkoutChecklist, followUpRequired: e.target.checked })
                      }
                    />
                    <span>Follow-up Required</span>
                  </label>

                  {checkoutChecklist.followUpRequired && (
                    <label className="form-field span-2">
                      <span>Follow-up Notes</span>
                      <input
                        value={checkoutChecklist.followUpNotes}
                        onChange={(e) =>
                          setCheckoutChecklist({ ...checkoutChecklist, followUpNotes: e.target.value })
                        }
                      />
                    </label>
                  )}
                </div>

                <div className="form-actions">
                  <button type="submit" className="primary-btn" disabled={updatingVisit}>
                    {updatingVisit
                      ? 'Saving...'
                      : !selectedVisit['Check Out']
                        ? 'Complete Check-Out & Save Checklist'
                        : 'Save Checklist & Remarks'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
