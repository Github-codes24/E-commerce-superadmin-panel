import React, { useState } from 'react'
import { X, Copy, Check, Ticket, Calendar, Store, ShieldCheck, Globe } from 'lucide-react'
import {
  formatDiscountSummary,
  getDiscountTypeLabel,
  resolveCouponLifecycleStatus,
  evaluateCouponAndMultiVendorSplit,
} from '../../utils/couponRules'

/**
 * Customer-facing Coupon Preview modal + interactive multi-vendor settlement simulator.
 */
function CouponPreviewModal({ coupon, onClose }) {
  const [copied, setCopied] = useState(false)
  const [simCartA, setSimCartA] = useState(1200)
  const [simCartB, setSimCartB] = useState(800)
  const [simNewCustomer, setSimNewCustomer] = useState(true)

  if (!coupon) return null

  const lifecycle = resolveCouponLifecycleStatus(coupon)
  const summaryText = formatDiscountSummary(coupon)
  const simulation = evaluateCouponAndMultiVendorSplit(coupon, {
    cartItems: [
      { id: 'v1', name: 'Vendor Store A Item', vendorName: 'Urban Looms', subtotal: Number(simCartA) || 0, eligible: true },
      { id: 'v2', name: 'Vendor Store B Item', vendorName: 'Apex Electronics', subtotal: Number(simCartB) || 0, eligible: true },
    ],
    isNewCustomer: simNewCustomer,
    country: (coupon.selectedCountries && coupon.selectedCountries[0]) || 'India',
  })

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(coupon.code || '')
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard fallback ignored
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="cm-preview-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cm-preview-heading"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="offer-modal-header-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span className="cm-header-badge-icon">
              <Ticket size={18} />
            </span>
            <div>
              <h2 id="cm-preview-heading" style={{ margin: 0, fontSize: '17px' }}>Coupon Preview</h2>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Storefront & Checkout Rule Simulation
              </span>
            </div>
          </div>
          <button
            type="button"
            className="offer-modal-circle-close"
            onClick={onClose}
            aria-label="Close preview"
          >
            <X size={18} />
          </button>
        </div>

        <div className="cm-preview-body">
          {/* Customer Wallet Card Preview */}
          <div className="cm-wallet-ticket">
            <div className="cm-wallet-ticket-left">
              <div className="cm-wallet-badge-row">
                <span className={`cm-lifecycle-badge ${lifecycle.toLowerCase()}`}>{lifecycle}</span>
                <span className="cm-method-pill">
                  {coupon.discountMethod === 'AUTOMATIC' ? 'Auto-Applied' : 'Manual Code'}
                </span>
              </div>
              <div className="cm-wallet-discount">{summaryText}</div>
              <h3>{coupon.title || coupon.code}</h3>
              <p>{coupon.description || 'Applies automatically to eligible marketplace items at checkout.'}</p>
              <div className="cm-wallet-meta">
                <span>
                  <Calendar size={13} />
                  {coupon.startDate || 'Now'} to {coupon.endDate || 'No expiry'}
                </span>
                <span>
                  <Store size={13} />
                  {coupon.vendorScope === 'SELECTED'
                    ? `${coupon.selectedVendorIds?.length || 0} Selected Vendor(s)`
                    : 'All Marketplace Vendors'}
                </span>
                <span>
                  <Globe size={13} />
                  {coupon.geoScope === 'SELECTED'
                    ? (coupon.selectedCountries?.join(', ') || 'Selected Regions')
                    : 'All Locations'}
                </span>
              </div>
            </div>

            <div className="cm-wallet-ticket-right">
              {coupon.image && (
                <img src={coupon.image} alt={coupon.title} className="cm-wallet-thumb" />
              )}
              <div className="cm-code-box">
                <span>{coupon.code || 'COUPON'}</span>
                <button type="button" onClick={handleCopy} title="Copy coupon code">
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
              <small>
                Min Cart: ₹{Number(coupon.minCartValue || 0).toLocaleString('en-IN')}
                {coupon.maxDiscountAmount && coupon.discountType === 'PERCENTAGE'
                  ? ` • Max Cap ₹${Number(coupon.maxDiscountAmount).toLocaleString('en-IN')}`
                  : ''}
              </small>
            </div>
          </div>

          {/* Interactive Checkout & Multi-Vendor Settlement Simulator */}
          <div className="cm-sim-box">
            <div className="cm-sim-header">
              <div>
                <h4>
                  <ShieldCheck size={15} /> Interactive Business Rules & Multi-Vendor Split Simulator
                </h4>
                <p>
                  Discount Type: <strong>{getDiscountTypeLabel(coupon.discountType)}</strong> •{' '}
                  Settlement:{' '}
                  <strong>
                    {coupon.vendorSettlementMode === 'PLATFORM_ABSORBED'
                      ? 'Platform Absorbed (100% Super Admin)'
                      : 'Proportional Vendor Deduction'}
                  </strong>
                </p>
              </div>
              <label className="cm-sim-checkbox">
                <input
                  type="checkbox"
                  checked={simNewCustomer}
                  onChange={(e) => setSimNewCustomer(e.target.checked)}
                />
                <span>Simulate New / First-Order Customer</span>
              </label>
            </div>

            <div className="cm-sim-inputs">
              <label>
                <span>Vendor A Item Subtotal (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={simCartA}
                  onChange={(e) => setSimCartA(e.target.value)}
                />
              </label>
              <label>
                <span>Vendor B Item Subtotal (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={simCartB}
                  onChange={(e) => setSimCartB(e.target.value)}
                />
              </label>
              <div className="cm-sim-result-card">
                <span>Discount Applied</span>
                <strong>
                  {simulation.valid ? `-₹${simulation.discountAmount.toLocaleString('en-IN')}` : '₹0 (Blocked)'}
                </strong>
                <small>Final Payable: ₹{simulation.finalPayable.toLocaleString('en-IN')}</small>
              </div>
            </div>

            {!simulation.valid && (
              <div className="cm-sim-warning">
                <strong>Blocked by Business Rules:</strong> {simulation.reasons.join(' ')}
              </div>
            )}

            <div className="cm-sim-split-table">
              <table>
                <thead>
                  <tr>
                    <th>Vendor Item</th>
                    <th>Subtotal</th>
                    <th>Allocated Discount</th>
                    <th>Vendor Deduction</th>
                    <th>Platform Absorbed</th>
                    <th>Net Vendor Settlement</th>
                  </tr>
                </thead>
                <tbody>
                  {simulation.allocations.map((row) => (
                    <tr key={row.id}>
                      <td>{row.vendorName}</td>
                      <td>₹{row.subtotal.toLocaleString('en-IN')}</td>
                      <td>-₹{row.itemDiscount.toLocaleString('en-IN')}</td>
                      <td>₹{row.vendorShareDeducted.toLocaleString('en-IN')}</td>
                      <td>₹{row.platformAbsorbed.toLocaleString('en-IN')}</td>
                      <td style={{ fontWeight: 700, color: 'var(--primary-dark)' }}>
                        ₹{row.netVendorSettlement.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default CouponPreviewModal
