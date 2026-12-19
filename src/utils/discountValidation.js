export const isPercentageDiscountType = (discountType) =>
  String(discountType || 'Percentage').trim().toLowerCase().includes('percent')

export const isValidDiscountPercentage = (value) => {
  if (value === '' || value === null || value === undefined) return false
  const percentage = Number(value)
  return Number.isFinite(percentage) && percentage > 0 && percentage <= 100
}

export const DISCOUNT_PERCENTAGE_ERROR = 'Discount percentage must be greater than 0 and at most 100.'
