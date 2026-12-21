export const DEFAULT_SIZE_OPTIONS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free Size']

const SKU_REGEX = /^[a-zA-Z0-9_-]+$/
const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/
export const isMongoObjectId = (value) => typeof value === 'string' && /^[0-9a-fA-F]{24}$/.test(value)

export const ALLOWED_COLOR_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
])
export const ALLOWED_COLOR_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp)$/i
export const MAX_COLOR_IMAGE_SIZE_BYTES = 5 * 1024 * 1024

/**
 * Validate a selected color image file (JPG, JPEG, PNG, WebP up to 5MB).
 */
export const validateColorImageFile = (file) => {
  if (!file) return 'No file selected.'
  const mime = String(file.type || '').toLowerCase()
  const name = String(file.name || '')
  const validType = (mime && ALLOWED_COLOR_IMAGE_MIME_TYPES.has(mime)) || (!mime && ALLOWED_COLOR_IMAGE_EXTENSIONS.test(name))
  if (!validType || (name && !ALLOWED_COLOR_IMAGE_EXTENSIONS.test(name) && !ALLOWED_COLOR_IMAGE_MIME_TYPES.has(mime))) {
    return `"${name || 'File'}" is not supported. Use JPG, JPEG, PNG, or WebP.`
  }
  if (typeof file.size === 'number' && file.size > MAX_COLOR_IMAGE_SIZE_BYTES) {
    return `"${name || 'File'}" exceeds the 5MB size limit.`
  }
  return ''
}

/**
 * Collect and deduplicate an ordered list of image URLs from both `images` and `image` fields.
 */
export const collectColorImageList = (source, resolveImgUrl = (u) => u) => {
  if (!source || typeof source !== 'object') return []
  const rawList = []
  if (Array.isArray(source.images)) {
    rawList.push(...source.images)
  }
  if (source.image) {
    rawList.push(source.image)
  }
  const seen = new Set()
  const result = []
  rawList.forEach((item) => {
    const rawUrl = typeof item === 'string' ? item : (item?.url || item?.imageUrl || '')
    const resolved = resolveImgUrl(rawUrl)
    if (resolved && !seen.has(resolved)) {
      seen.add(resolved)
      result.push(resolved)
    }
  })
  return result
}

/**
 * Normalize a color string into a valid 6-digit hex code for HTML color inputs.
 */
export const normalizeHexColor = (value, fallback = '#000000') => {
  if (!value || typeof value !== 'string') return fallback
  const trimmed = value.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase()
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed.match(/^#(.)(.)(.)$/)
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  return fallback
}

/**
 * Create a fresh color entry for the variant color builder.
 */
export const createEmptyColorItem = (seed = {}) => {
  const rawId = seed._id || seed.id
  const mongoId = isMongoObjectId(String(rawId || '')) ? String(rawId) : ''
  return {
    id: mongoId || seed.id || `color-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    _id: mongoId,
    name: String(seed.name || seed.colorName || '').trim(),
    code: normalizeHexColor(seed.code || seed.colorCode || seed.hex, '#000000'),
    additionalPrice:
      seed.additionalPrice !== undefined && seed.additionalPrice !== null && seed.additionalPrice !== ''
        ? String(seed.additionalPrice)
        : '0',
    images: Array.isArray(seed.images) ? seed.images.filter(Boolean) : (seed.image ? [seed.image].filter(Boolean) : []),
    fileByPreview: {},
    isActive: seed.isActive !== undefined ? Boolean(seed.isActive) : true,
  }
}

/**
 * Create the initial empty Product Variants form state.
 */
export const createEmptyVariantState = () => ({
  enableSize: false,
  enableColor: false,
  availableSizes: [...DEFAULT_SIZE_OPTIONS],
  selectedSizes: [], // [{ name: string, additionalPrice: string }]
  colors: [], // [{ id, name, code, additionalPrice, images, imageFiles }]
  variantMap: {}, // { [key]: { finalPrice, stock, sku, priceOverridden } }
})

/**
 * Build a stable lookup key for a size/color combination.
 */
export const buildVariantKey = (sizeName = '', colorId = '') =>
  `${String(sizeName || '').trim()}::${String(colorId || '').trim()}`

const sanitizeSkuSegment = (value, maxLen = 8) =>
  String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, maxLen)

/**
 * Generate a valid default SKU for a variant combination.
 */
export const generateDefaultVariantSku = (baseSku, sizeName, colorName, index, usedSkus = new Set()) => {
  const cleanBase = String(baseSku || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const parts = [cleanBase || 'VAR']
  const sizePart = sanitizeSkuSegment(sizeName, 8)
  const colorPart = sanitizeSkuSegment(colorName, 8)
  if (sizePart) parts.push(sizePart)
  if (colorPart) parts.push(colorPart)

  let candidate = parts.join('-').slice(0, 40)
  if (candidate.length < 2) {
    candidate = `VAR-${index + 1}`
  }

  let unique = candidate
  let suffix = 2
  while (usedSkus.has(unique.toUpperCase())) {
    const suffixStr = `-${suffix++}`
    unique = `${candidate.slice(0, Math.max(2, 40 - suffixStr.length))}${suffixStr}`
  }
  usedSkus.add(unique.toUpperCase())
  return unique
}

/**
 * Compute automatic variant price from base price and size/color additional pricing.
 */
export const computeAutoVariantPrice = (basePrice, sizeAdditional = 0, colorAdditional = 0) => {
  const base = Number(basePrice)
  const sAdd = Number(sizeAdditional)
  const cAdd = Number(colorAdditional)
  const total =
    (Number.isFinite(base) ? base : 0) +
    (Number.isFinite(sAdd) ? sAdd : 0) +
    (Number.isFinite(cAdd) ? cAdd : 0)
  return String(Math.max(0, Number(total.toFixed(2))))
}

/**
 * Build variant combination rows from selected sizes and colors, preserving edits in variantMap.
 */
export const buildVariantRows = (variantState, basePrice, baseStock, baseSku) => {
  const { enableSize, enableColor, selectedSizes = [], colors = [], variantMap = {} } = variantState || {}
  if (!enableSize && !enableColor) return []

  const sizeEntries = enableSize ? selectedSizes : [{ name: '', additionalPrice: '0' }]
  const colorEntries = enableColor ? colors : [{ id: '', name: '', code: '', additionalPrice: '0', images: [] }]

  if (enableSize && sizeEntries.length === 0) return []
  if (enableColor && colorEntries.length === 0) return []

  const rows = []
  const usedSkus = new Set()

  // Seed already-saved custom SKUs first so auto-generated SKUs avoid collisions
  sizeEntries.forEach((sz) => {
    colorEntries.forEach((col) => {
      const key = buildVariantKey(sz.name, col.id)
      const existingSku = String(variantMap[key]?.sku || '').trim()
      if (existingSku) usedSkus.add(existingSku.toUpperCase())
    })
  })

  let rowIdx = 0
  sizeEntries.forEach((sz) => {
    colorEntries.forEach((col) => {
      const key = buildVariantKey(sz.name, col.id)
      const existing = variantMap[key] || {}
      const sizeAdditional = enableSize ? (Number(sz.additionalPrice) || 0) : 0
      const colorAdditional = enableColor ? (Number(col.additionalPrice) || 0) : 0
      const autoPrice = computeAutoVariantPrice(basePrice, sizeAdditional, colorAdditional)
      const hasCustomPrice = Boolean(existing.priceOverridden) && existing.finalPrice !== undefined && existing.finalPrice !== ''

      const finalPrice = hasCustomPrice ? String(existing.finalPrice) : autoPrice
      const stock =
        existing.stock !== undefined && existing.stock !== null && existing.stock !== ''
          ? String(existing.stock)
          : (baseStock !== '' && baseStock !== undefined && baseStock !== null ? String(baseStock) : '0')
      const sku =
        existing.sku !== undefined && existing.sku !== null && String(existing.sku).trim() !== ''
          ? String(existing.sku)
          : generateDefaultVariantSku(baseSku, sz.name, col.name, rowIdx, usedSkus)

      rows.push({
        key,
        variantId: existing.variantId || '',
        sizeId: enableSize ? (sz.id || existing.sizeId || '') : '',
        size: enableSize ? sz.name : '',
        sizeAdditionalPrice: sizeAdditional,
        colorId: enableColor ? col.id : '',
        colorMongoId: enableColor ? (col._id || (isMongoObjectId(String(col.id || '')) ? String(col.id) : '') || existing.colorId || '') : '',
        colorName: enableColor ? col.name : '',
        colorCode: enableColor ? col.code : '',
        colorAdditionalPrice: colorAdditional,
        additionalPrice: Number((sizeAdditional + colorAdditional).toFixed(2)),
        autoPrice,
        priceOverridden: hasCustomPrice,
        finalPrice,
        stock,
        sku,
        isActive: existing.isActive !== undefined ? Boolean(existing.isActive) : true,
        images: enableColor && Array.isArray(col.images) ? col.images : [],
      })
      rowIdx += 1
    })
  })

  return rows
}

/**
 * Validate enabled size/color options and generated variant rows.
 */
export const validateVariantState = (variantState, variantRows) => {
  const { enableSize, enableColor, selectedSizes = [], colors = [] } = variantState || {}
  if (!enableSize && !enableColor) {
    return { error: '', rowErrors: {} }
  }

  if (enableSize) {
    if (selectedSizes.length === 0) {
      return {
        error: 'Please select at least one size or uncheck "Enable Size".',
        rowErrors: {},
      }
    }
    for (const sz of selectedSizes) {
      if (sz.additionalPrice !== '' && sz.additionalPrice !== undefined) {
        const addNum = Number(sz.additionalPrice)
        if (!Number.isFinite(addNum) || addNum < 0) {
          return {
            error: `Additional price for size "${sz.name}" must be 0 or greater.`,
            rowErrors: {},
          }
        }
      }
    }
  }

  if (enableColor) {
    if (colors.length === 0) {
      return {
        error: 'Please add at least one color or uncheck "Enable Color".',
        rowErrors: {},
      }
    }
    const seenColorNames = new Set()
    for (let i = 0; i < colors.length; i += 1) {
      const col = colors[i]
      const cleanName = String(col.name || '').trim()
      if (!cleanName) {
        return {
          error: `Color #${i + 1} requires a color name.`,
          rowErrors: {},
        }
      }
      const lowerName = cleanName.toLowerCase()
      if (seenColorNames.has(lowerName)) {
        return {
          error: `Duplicate color name "${cleanName}". Use distinct color names.`,
          rowErrors: {},
        }
      }
      seenColorNames.add(lowerName)

      if (!HEX_COLOR_REGEX.test(String(col.code || '').trim())) {
        return {
          error: `Color "${cleanName}" requires a valid hex color code (e.g. #000000).`,
          rowErrors: {},
        }
      }
      if (col.additionalPrice !== '' && col.additionalPrice !== undefined) {
        const addNum = Number(col.additionalPrice)
        if (!Number.isFinite(addNum) || addNum < 0) {
          return {
            error: `Additional price for color "${cleanName}" must be 0 or greater.`,
            rowErrors: {},
          }
        }
      }
    }
  }

  const rowErrors = {}
  const seenSkus = new Set()
  let firstRowError = ''

  for (const row of variantRows) {
    const label = [row.size, row.colorName].filter(Boolean).join(' / ') || 'Variant'
    const errs = {}

    const priceNum = Number(row.finalPrice)
    if (row.finalPrice === '' || row.finalPrice === null || !Number.isFinite(priceNum) || priceNum <= 0) {
      errs.finalPrice = 'Price must be > ₹0.'
    } else if (priceNum > 10000000) {
      errs.finalPrice = 'Price cannot exceed ₹10,000,000.'
    }

    const stockNum = Number(row.stock)
    if (row.stock === '' || row.stock === null || !Number.isFinite(stockNum) || !Number.isInteger(stockNum) || stockNum < 0) {
      errs.stock = 'Stock must be a whole number ≥ 0.'
    }

    const cleanSku = String(row.sku || '').trim()
    if (!cleanSku || cleanSku.length < 2 || cleanSku.length > 40 || !SKU_REGEX.test(cleanSku)) {
      errs.sku = 'SKU must be 2–40 chars (A-Z, 0-9, -, _).'
    } else if (seenSkus.has(cleanSku.toUpperCase())) {
      errs.sku = 'Duplicate SKU.'
    } else {
      seenSkus.add(cleanSku.toUpperCase())
    }

    if (Object.keys(errs).length > 0) {
      rowErrors[row.key] = errs
      if (!firstRowError) {
        firstRowError = `Invalid ${label}: ${Object.values(errs)[0]}`
      }
    }
  }

  return { error: firstRowError, rowErrors }
}

/**
 * Hydrate variant state cleanly from a backend or cached product object during Edit Product.
 */
export const extractVariantStateFromProduct = (product = {}, customMatch = null, resolveImgUrl = (u) => u) => {
  const sources = [
    product,
    product?.variantConfig,
    product?.rawData,
    product?.rawData?.variantConfig,
    customMatch,
    customMatch?.variantConfig,
  ].filter((src) => src && typeof src === 'object')

  const pickArray = (...keys) => {
    for (const src of sources) {
      for (const key of keys) {
        if (Array.isArray(src[key]) && src[key].length > 0) {
          return src[key]
        }
      }
    }
    return []
  }

  const pickBool = (key) => {
    for (const src of sources) {
      if (typeof src[key] === 'boolean') return src[key]
    }
    return null
  }

  const rawVariants = pickArray('variants')
  const rawSizeOptions = pickArray('sizes', 'sizeOptions')
  const rawColorOptions = pickArray('colors', 'colorOptions')

  const basePrice = Number(product?.basePrice ?? product?.price ?? product?.rawData?.basePrice ?? product?.rawData?.price ?? 0) || 0

  // Build selected sizes (preserving backend _id when present)
  const sizeMap = new Map()
  const sizeIdLookup = new Map()
  rawSizeOptions.forEach((entry) => {
    if (typeof entry === 'string') {
      const name = entry.trim()
      if (name && !sizeMap.has(name)) {
        sizeMap.set(name, { id: '', name, additionalPrice: '0', isActive: true })
      }
    } else if (entry && typeof entry === 'object') {
      const name = String(entry.size || entry.name || entry.sizeName || entry.label || '').trim()
      const rawId = entry._id || entry.id
      const mongoId = isMongoObjectId(String(rawId || '')) ? String(rawId) : ''
      if (name && !sizeMap.has(name)) {
        const sizeObj = {
          id: mongoId,
          name,
          additionalPrice: String(Number(entry.additionalPrice ?? entry.extraPrice ?? 0) || 0),
          isActive: entry.isActive !== undefined ? Boolean(entry.isActive) : true,
        }
        sizeMap.set(name, sizeObj)
        if (mongoId) sizeIdLookup.set(mongoId, name)
      }
    }
  })
  rawVariants.forEach((v) => {
    const populatedSize = v?.sizeId && typeof v.sizeId === 'object' ? v.sizeId : null
    const rawSizeId = populatedSize ? (populatedSize._id || populatedSize.id) : (typeof v?.sizeId === 'string' ? v.sizeId : '')
    const sizeIdStr = isMongoObjectId(String(rawSizeId || '')) ? String(rawSizeId) : ''
    const name = String(
      populatedSize?.size ||
      populatedSize?.name ||
      populatedSize?.sizeName ||
      populatedSize?.label ||
      v?.size ||
      v?.sizeName ||
      (sizeIdStr ? sizeIdLookup.get(sizeIdStr) : '') ||
      ''
    ).trim()
    if (name && !sizeMap.has(name)) {
      const sizeObj = {
        id: sizeIdStr,
        name,
        additionalPrice: String(Number(populatedSize?.additionalPrice ?? v?.sizeAdditionalPrice ?? 0) || 0),
        isActive: populatedSize?.isActive !== undefined ? Boolean(populatedSize.isActive) : true,
      }
      sizeMap.set(name, sizeObj)
      if (sizeIdStr) sizeIdLookup.set(sizeIdStr, name)
    } else if (name && sizeIdStr && !sizeMap.get(name).id) {
      sizeMap.get(name).id = sizeIdStr
      sizeIdLookup.set(sizeIdStr, name)
    }
  })

  // Build color options (preserving backend _id, colorName, colorCode, image/images, isActive)
  const colorsByName = new Map()
  const colorIdLookup = new Map()
  rawColorOptions.forEach((entry, idx) => {
    if (typeof entry === 'string') {
      const name = entry.trim()
      if (name && !colorsByName.has(name.toLowerCase())) {
        colorsByName.set(
          name.toLowerCase(),
          createEmptyColorItem({ id: `color-saved-${idx}`, name, code: '#000000' })
        )
      }
    } else if (entry && typeof entry === 'object') {
      const name = String(entry.colorName || entry.name || entry.color || '').trim()
      const rawId = entry._id || entry.id
      const mongoId = isMongoObjectId(String(rawId || '')) ? String(rawId) : ''
      if (name && !colorsByName.has(name.toLowerCase())) {
        const imgs = collectColorImageList(entry, resolveImgUrl)
        const item = createEmptyColorItem({
          id: mongoId || entry.id || `color-saved-${idx}`,
          _id: mongoId,
          name,
          code: entry.colorCode || entry.code || entry.hex || '#000000',
          additionalPrice: entry.additionalPrice ?? entry.extraPrice ?? 0,
          images: imgs,
          isActive: entry.isActive !== undefined ? Boolean(entry.isActive) : true,
        })
        colorsByName.set(name.toLowerCase(), item)
        if (mongoId) colorIdLookup.set(mongoId, item)
      }
    }
  })
  rawVariants.forEach((v, idx) => {
    const populatedColor = v?.colorId && typeof v.colorId === 'object' ? v.colorId : null
    const rawColorId = populatedColor ? (populatedColor._id || populatedColor.id) : (typeof v?.colorId === 'string' ? v.colorId : '')
    const colorIdStr = isMongoObjectId(String(rawColorId || '')) ? String(rawColorId) : ''
    const existingById = colorIdStr ? colorIdLookup.get(colorIdStr) : null
    const name = String(
      populatedColor?.colorName ||
      populatedColor?.name ||
      v?.colorName ||
      v?.color ||
      existingById?.name ||
      ''
    ).trim()
    if (!name) return
    const key = name.toLowerCase()
    const populatedImgs = collectColorImageList(populatedColor, resolveImgUrl)
    const variantImgs = collectColorImageList(v, resolveImgUrl)
    const imgs = populatedImgs.length > 0 ? populatedImgs : variantImgs
    if (!colorsByName.has(key)) {
      const item = createEmptyColorItem({
        id: colorIdStr || `color-saved-${idx}`,
        _id: colorIdStr,
        name,
        code: populatedColor?.colorCode || populatedColor?.code || v.colorCode || v.hex || '#000000',
        additionalPrice: populatedColor?.additionalPrice ?? v.colorAdditionalPrice ?? 0,
        images: imgs,
        isActive: populatedColor?.isActive !== undefined ? Boolean(populatedColor.isActive) : true,
      })
      colorsByName.set(key, item)
      if (colorIdStr) colorIdLookup.set(colorIdStr, item)
    } else {
      const targetCol = colorsByName.get(key)
      if (imgs.length > 0 && targetCol.images.length === 0) {
        targetCol.images = imgs
      }
      if (colorIdStr && !targetCol._id) {
        targetCol._id = colorIdStr
        targetCol.id = colorIdStr
        colorIdLookup.set(colorIdStr, targetCol)
      }
    }
  })

  const selectedSizes = Array.from(sizeMap.values())
  const colors = Array.from(colorsByName.values())
  const explicitEnableSize = pickBool('hasSizeVariants') ?? pickBool('enableSize')
  const explicitEnableColor = pickBool('hasColorVariants') ?? pickBool('enableColor')

  const enableSize = explicitEnableSize !== null ? explicitEnableSize : selectedSizes.length > 0
  const enableColor = explicitEnableColor !== null ? explicitEnableColor : colors.length > 0

  const availableSizes = [...DEFAULT_SIZE_OPTIONS]
  selectedSizes.forEach((sz) => {
    if (!availableSizes.includes(sz.name)) {
      availableSizes.push(sz.name)
    }
  })

  // Rebuild variantMap preserving exact saved _id, price, stockQuantity/stock, SKU, and isActive per combination
  const variantMap = {}
  rawVariants.forEach((v) => {
    const populatedSize = v?.sizeId && typeof v.sizeId === 'object' ? v.sizeId : null
    const rawSizeId = populatedSize ? (populatedSize._id || populatedSize.id) : (typeof v?.sizeId === 'string' ? v.sizeId : '')
    const sizeIdStr = isMongoObjectId(String(rawSizeId || '')) ? String(rawSizeId) : ''
    const sizeName = enableSize
      ? String(
          populatedSize?.size ||
          populatedSize?.name ||
          populatedSize?.sizeName ||
          v?.size ||
          v?.sizeName ||
          (sizeIdStr ? sizeIdLookup.get(sizeIdStr) : '') ||
          ''
        ).trim()
      : ''

    const populatedColor = v?.colorId && typeof v.colorId === 'object' ? v.colorId : null
    const rawColorId = populatedColor ? (populatedColor._id || populatedColor.id) : (typeof v?.colorId === 'string' ? v.colorId : '')
    const colorIdStr = isMongoObjectId(String(rawColorId || '')) ? String(rawColorId) : ''
    const rawColorName = String(populatedColor?.colorName || populatedColor?.name || v?.colorName || v?.color || '').trim()
    const matchedColor = enableColor
      ? (
          (colorIdStr ? colors.find((c) => c.id === colorIdStr || c._id === colorIdStr) : null) ||
          colors.find((c) => c.name.toLowerCase() === rawColorName.toLowerCase())
        )
      : null
    const colorId = matchedColor?.id || ''
    if (enableSize && !sizeName) return
    if (enableColor && !colorId) return

    const key = buildVariantKey(sizeName, colorId)
    const sizeObj = selectedSizes.find((s) => s.name === sizeName)
    const autoPrice = computeAutoVariantPrice(
      basePrice,
      enableSize ? (sizeObj?.additionalPrice || 0) : 0,
      enableColor ? (matchedColor?.additionalPrice || 0) : 0
    )
    const rawPrice = v?.finalPrice ?? v?.price
    const savedPrice = rawPrice !== undefined && rawPrice !== null && rawPrice !== '' ? String(rawPrice) : ''
    const isOverridden =
      typeof v?.priceOverridden === 'boolean'
        ? v.priceOverridden
        : (savedPrice !== '' && Number(savedPrice) !== Number(autoPrice))

    const rawStock = v?.stockQuantity ?? v?.stock ?? v?.quantity
    const rawVariantId = v?._id || v?.id
    const variantMongoId = isMongoObjectId(String(rawVariantId || '')) ? String(rawVariantId) : ''

    variantMap[key] = {
      variantId: variantMongoId,
      sizeId: sizeObj?.id || sizeIdStr || '',
      colorId: matchedColor?._id || colorIdStr || '',
      finalPrice: savedPrice || autoPrice,
      stock: rawStock !== undefined && rawStock !== null ? String(rawStock) : '0',
      sku: String(v?.sku || ''),
      priceOverridden: isOverridden,
      isActive: v?.isActive !== undefined ? Boolean(v.isActive) : true,
    }
  })

  return {
    enableSize,
    enableColor,
    availableSizes,
    selectedSizes,
    colors,
    variantMap,
  }
}

/**
 * Build normalized variant fields ready for FormData and JSON API payloads.
 */
export const buildVariantApiPayload = (variantState, variantRows, resolvedColors) => {
  const enableSize = Boolean(variantState?.enableSize)
  const enableColor = Boolean(variantState?.enableColor)
  const hasVariants = enableSize || enableColor

  if (!hasVariants) {
    return {
      hasVariants: false,
      hasSizeVariants: false,
      hasColorVariants: false,
      enableSize: false,
      enableColor: false,
      sizes: [],
      sizeOptions: [],
      colors: [],
      colorOptions: [],
      variants: [],
      variantConfig: {
        enableSize: false,
        enableColor: false,
        sizeOptions: [],
        colorOptions: [],
        variants: [],
      },
    }
  }

  const sizeOptions = enableSize
    ? (variantState.selectedSizes || []).map((sz) => {
        const cleanName = String(sz.name || '').trim()
        return {
          ...(isMongoObjectId(String(sz.id || '')) ? { _id: String(sz.id) } : {}),
          name: cleanName,
          size: cleanName,
          additionalPrice: Number(sz.additionalPrice) || 0,
          isActive: sz.isActive !== false,
        }
      })
    : []

  const colorImageMap = new Map()
  const colorOptions = enableColor
    ? (resolvedColors || []).map((col) => {
        const cleanName = String(col.name || '').trim()
        const hexCode = normalizeHexColor(col.code)
        const mongoId = isMongoObjectId(String(col._id || col.id || '')) ? String(col._id || col.id) : ''
        // Exclude inline data:/blob: URIs from JSON FormData fields and deduplicate preserving order
        const seenUrls = new Set()
        const imgs = (Array.isArray(col.images) ? col.images : []).filter((u) => {
          if (typeof u !== 'string') return false
          const trimmed = u.trim()
          if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:') || seenUrls.has(trimmed)) {
            return false
          }
          seenUrls.add(trimmed)
          return true
        })
        const entry = {
          ...(mongoId ? { _id: mongoId, id: mongoId } : {}),
          name: cleanName,
          colorName: cleanName,
          code: hexCode,
          colorCode: hexCode,
          hex: hexCode,
          additionalPrice: Number(col.additionalPrice) || 0,
          image: imgs[0] || '',
          images: imgs,
          isActive: col.isActive !== false,
        }
        if (col.id) colorImageMap.set(col.id, entry)
        if (mongoId) colorImageMap.set(mongoId, entry)
        return entry
      })
    : []

  const variants = (variantRows || []).map((row) => {
    const col = row.colorId ? (colorImageMap.get(row.colorId) || colorImageMap.get(row.colorMongoId)) : null
    const mongoVariantId = isMongoObjectId(String(row.variantId || '')) ? String(row.variantId) : ''
    const mongoSizeId = isMongoObjectId(String(row.sizeId || '')) ? String(row.sizeId) : ''
    const mongoColorId = isMongoObjectId(String(col?._id || row.colorMongoId || row.colorId || ''))
      ? String(col?._id || row.colorMongoId || row.colorId)
      : ''
    return {
      ...(mongoVariantId ? { _id: mongoVariantId } : {}),
      ...(mongoSizeId ? { sizeId: mongoSizeId } : {}),
      ...(mongoColorId ? { colorId: mongoColorId } : {}),
      sku: String(row.sku || '').trim(),
      size: enableSize ? row.size : null,
      sizeName: enableSize ? row.size : null,
      sizeAdditionalPrice: enableSize ? (Number(row.sizeAdditionalPrice) || 0) : 0,
      color: enableColor ? (col?.colorName || col?.name || row.colorName || null) : null,
      colorName: enableColor ? (col?.colorName || col?.name || row.colorName || null) : null,
      colorCode: enableColor ? (col?.colorCode || col?.code || row.colorCode || null) : null,
      colorAdditionalPrice: enableColor ? (Number(row.colorAdditionalPrice) || 0) : 0,
      additionalPrice: Number(row.additionalPrice) || 0,
      price: Number(row.finalPrice) || 0,
      finalPrice: Number(row.finalPrice) || 0,
      priceOverridden: Boolean(row.priceOverridden),
      stock: Number(row.stock) || 0,
      stockQuantity: Number(row.stock) || 0,
      isActive: row.isActive !== false,
      images: col ? col.images : [],
    }
  })

  return {
    hasVariants: true,
    hasSizeVariants: enableSize,
    hasColorVariants: enableColor,
    enableSize,
    enableColor,
    sizes: sizeOptions,
    sizeOptions,
    colors: colorOptions,
    colorOptions,
    variants,
    variantConfig: {
      enableSize,
      enableColor,
      sizeOptions,
      colorOptions,
      variants,
    },
  }
}
