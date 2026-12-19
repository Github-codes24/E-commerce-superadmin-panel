import assert from 'node:assert/strict'
import test from 'node:test'
import { isPercentageDiscountType, isValidDiscountPercentage } from './discountValidation.js'
import {
  buildCouponUsageLimitPayload,
  buildCouponCustomerPayload,
  DEFAULT_COUPON_FORM,
  isValidCouponUsageLimit,
  normalizeCustomerEligibility,
  resolveCouponUsageLimit,
  validateCouponForm,
} from './couponRules.js'

test('accepts valid percentage values including decimals and the 100% limit', () => {
  for (const value of ['0.01', '10', '50', '99.99', '100']) {
    assert.equal(isValidDiscountPercentage(value), true, `${value} should be valid`)
  }
})

test('rejects empty, zero, negative, non-numeric, and above-100 percentages', () => {
  for (const value of ['', 0, '-1', '110', 'not-a-number', NaN]) {
    assert.equal(isValidDiscountPercentage(value), false, `${String(value)} should be invalid`)
  }
})

test('recognizes percentage discount types without treating fixed types as percentages', () => {
  assert.equal(isPercentageDiscountType('Percentage'), true)
  assert.equal(isPercentageDiscountType('PERCENT'), true)
  assert.equal(isPercentageDiscountType('FIXED'), false)
  assert.equal(isPercentageDiscountType('Flat'), false)
})

test('coupon form validation accepts required boundaries and rejects invalid percentages', () => {
  const baseForm = {
    ...DEFAULT_COUPON_FORM,
    code: 'VALID10',
    title: 'Valid coupon',
    startDate: '2026-01-01',
    endDate: '2027-01-01',
  }

  for (const value of ['10', '50', '100', '0.5']) {
    assert.equal(validateCouponForm({ ...baseForm, discountValue: value }).discountValue, undefined)
  }
  assert.ok(validateCouponForm({ ...baseForm, discountType: 'Percentage', discountValue: '0' }).discountValue)
  for (const value of ['', '0', '-1', '110', 'not-a-number']) {
    assert.ok(validateCouponForm({ ...baseForm, discountValue: value }).discountValue)
  }

  assert.equal(
    validateCouponForm({ ...baseForm, discountType: 'FIXED_AMOUNT', discountValue: '25' }).discountValue,
    undefined,
  )
})

test('all-customer eligibility uses the backend enum and includes no customer IDs', () => {
  assert.equal(DEFAULT_COUPON_FORM.customerEligibility, 'ALL_CUSTOMERS')
  assert.equal(normalizeCustomerEligibility('ALL'), 'ALL_CUSTOMERS')
  assert.equal(normalizeCustomerEligibility('ALL_CUSTOMERS'), 'ALL_CUSTOMERS')
  assert.deepEqual(
    buildCouponCustomerPayload({
      customerEligibility: 'ALL_CUSTOMERS',
      selectedCustomerIds: ['stale-customer-id'],
    }),
    { customerEligibility: 'ALL_CUSTOMERS', customerIds: [] },
  )
})

test('selected customer eligibility serializes IDs under the backend property name', () => {
  assert.deepEqual(
    buildCouponCustomerPayload({
      customerEligibility: 'SELECTED_CUSTOMERS',
      selectedCustomerIds: ['customer-1'],
    }),
    { customerEligibility: 'SELECTED_CUSTOMERS', customerIds: ['customer-1'] },
  )
  assert.ok(validateCouponForm({ ...DEFAULT_COUPON_FORM, customerEligibility: '' }).customerEligibility)
})

test('edit coupon usage limit prefers the API value and preserves it in the update payload', () => {
  const existingCoupon = { usageLimit: 37, totalUsageLimit: 0 }
  const originalValue = resolveCouponUsageLimit(existingCoupon)
  assert.equal(originalValue, 37)
  assert.deepEqual(
    buildCouponUsageLimitPayload({ totalUsageLimit: String(originalValue) }),
    { usageLimit: 37 },
  )

  const invalidExistingValue = resolveCouponUsageLimit({ usageLimit: 0, totalUsageLimit: 37 })
  assert.equal(invalidExistingValue, 0)
  assert.equal(isValidCouponUsageLimit(invalidExistingValue), false)
  assert.equal(resolveCouponUsageLimit({}), '')
})

test('usage limit must be a required positive integer', () => {
  for (const value of ['1', '37', 100]) {
    assert.equal(isValidCouponUsageLimit(value), true)
  }
  for (const value of ['', '0', 0, '-1', '1.5', NaN]) {
    assert.equal(isValidCouponUsageLimit(value), false)
    assert.ok(validateCouponForm({ ...DEFAULT_COUPON_FORM, totalUsageLimit: value }).totalUsageLimit)
  }
})
