import React, { useState, useMemo } from 'react'
import { Search, Download, History } from 'lucide-react'
import TablePagination from '../TablePagination'
import { exportRowsToCsv } from '../../utils/couponRules'

/**
 * Dedicated Redemption History table showing all 10 required columns,
 * search, coupon/status/date filters, pagination, and CSV export.
 */
function CouponRedemptionHistory({ redemptions = [], coupons = [] }) {
  const [search, setSearch] = useState('')
  const [couponFilter, setCouponFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  const couponCodes = useMemo(() => {
    const set = new Set([
      ...coupons.map((c) => c.code),
      ...redemptions.map((r) => r.couponCode),
    ].filter(Boolean))
    return Array.from(set)
  }, [coupons, redemptions])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return redemptions.filter((r) => {
      if (q) {
        const hit =
          String(r.orderId || '').toLowerCase().includes(q) ||
          String(r.customerName || '').toLowerCase().includes(q) ||
          String(r.customerEmail || '').toLowerCase().includes(q) ||
          String(r.couponCode || '').toLowerCase().includes(q) ||
          String(r.vendorName || '').toLowerCase().includes(q)
        if (!hit) return false
      }
      if (couponFilter && String(r.couponCode || '').toUpperCase() !== couponFilter.toUpperCase()) return false
      if (statusFilter && String(r.orderStatus || '').toLowerCase() !== statusFilter.toLowerCase()) return false
      if (startDate || endDate) {
        const d = r.redeemedAt ? new Date(r.redeemedAt) : null
        if (d && !Number.isNaN(d.getTime())) {
          if (startDate && d < new Date(`${startDate}T00:00:00`)) return false
          if (endDate && d > new Date(`${endDate}T23:59:59`)) return false
        }
      }
      return true
    })
  }, [redemptions, search, couponFilter, statusFilter, startDate, endDate])

  const totalItems = filtered.length
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage))
  const safePage = Math.min(currentPage, totalPages)
  const paginated = filtered.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage)

  const handleExport = () => {
    exportRowsToCsv(
      'coupon-redemption-history.csv',
      [
        'Order ID',
        'Customer Name',
        'Customer Email',
        'Coupon Code',
        'Order Amount',
        'Discount Amount',
        'Final Order Amount',
        'Vendor',
        'Redemption Date',
        'Order Status',
      ],
      filtered.map((r) => [
        r.orderId,
        r.customerName,
        r.customerEmail,
        r.couponCode,
        r.orderAmount,
        r.discountAmount,
        r.finalAmount,
        r.vendorName,
        r.redeemedAt ? new Date(r.redeemedAt).toLocaleString('en-IN') : '',
        r.orderStatus,
      ])
    )
  }

  return (
    <div className="cm-info-card">
      <div className="cm-sample-notice" style={{ marginBottom: '16px' }}>
        <History size={15} />
        <span>
          Redemption History displays order-level discount settlements (sample entries shown when dedicated backend redemption logs are unavailable).
        </span>
      </div>

      <div className="cm-filters-toolbar">
        <div className="table-search-wrapper" style={{ width: '260px' }}>
          <Search />
          <input
            type="text"
            placeholder="Search order, customer, code..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setCurrentPage(1) }}
          />
        </div>

        <div className="cm-filter-controls-row">
          <select
            className="status-select"
            value={couponFilter}
            onChange={(e) => { setCouponFilter(e.target.value); setCurrentPage(1) }}
          >
            <option value="">All Coupons</option>
            {couponCodes.map((code) => (
              <option key={code} value={code}>{code}</option>
            ))}
          </select>

          <select
            className="status-select"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1) }}
          >
            <option value="">All Order Status</option>
            <option value="Delivered">Delivered</option>
            <option value="Shipped">Shipped</option>
            <option value="Processing">Processing</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <input
            type="date"
            className="cm-date-mini"
            aria-label="From date"
            value={startDate}
            onChange={(e) => { setStartDate(e.target.value); setCurrentPage(1) }}
          />
          <input
            type="date"
            className="cm-date-mini"
            aria-label="To date"
            value={endDate}
            onChange={(e) => { setEndDate(e.target.value); setCurrentPage(1) }}
          />

          <button type="button" className="cm-btn-outline" onClick={handleExport}>
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>

      <div className="admins-table-wrapper">
        <table className="admins-table">
          <thead>
            <tr>
              <th>Order ID</th>
              <th>Customer Name</th>
              <th>Customer Email</th>
              <th>Coupon Code</th>
              <th>Order Amount</th>
              <th>Discount Amount</th>
              <th>Final Order Amount</th>
              <th>Vendor</th>
              <th>Redemption Date</th>
              <th>Order Status</th>
            </tr>
          </thead>
          <tbody>
            {paginated.length === 0 ? (
              <tr>
                <td colSpan="10" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                  No coupon redemption records match your filters.
                </td>
              </tr>
            ) : (
              paginated.map((r) => (
                <tr key={r.id}>
                  <td style={{ fontWeight: 700, color: 'var(--primary-dark)' }}>{r.orderId}</td>
                  <td style={{ fontWeight: 600 }}>{r.customerName}</td>
                  <td>{r.customerEmail}</td>
                  <td><span className="cm-code-chip">{r.couponCode}</span></td>
                  <td>₹{Number(r.orderAmount || 0).toLocaleString('en-IN')}</td>
                  <td style={{ color: '#059669', fontWeight: 700 }}>-₹{Number(r.discountAmount || 0).toLocaleString('en-IN')}</td>
                  <td style={{ fontWeight: 700 }}>₹{Number(r.finalAmount || 0).toLocaleString('en-IN')}</td>
                  <td>{r.vendorName}</td>
                  <td>{r.redeemedAt ? new Date(r.redeemedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</td>
                  <td>
                    <span className={`cm-lifecycle-badge ${String(r.orderStatus || '').toLowerCase() === 'cancelled' ? 'expired' : 'active'}`}>
                      {r.orderStatus}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={totalItems}
        itemsPerPage={itemsPerPage}
        onPageChange={setCurrentPage}
        onItemsPerPageChange={(next) => { setItemsPerPage(next); setCurrentPage(1) }}
        itemLabel="Redemptions"
      />
    </div>
  )
}

export default CouponRedemptionHistory
