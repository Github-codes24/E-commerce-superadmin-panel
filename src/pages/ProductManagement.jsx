import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { LayoutGrid, Eye, Edit, Trash2, Search, ArrowLeft, Upload, Plus, X, ChevronLeft, ChevronRight, ChevronDown, Palette, Calendar, Layers, Tag, Package, CheckCircle2, RotateCw, Mail, Phone, AlertCircle, Check, Maximize2, ZoomIn, ZoomOut, Star, ThumbsUp, MessageSquare, Filter, Sparkles, Truck, Clock, DollarSign, EyeOff, Share2, Link2, Copy, ExternalLink } from 'lucide-react'
import {
  getAllProducts,
  getProductById,
  approveProduct,
  rejectProduct,
  createProduct,
  updateProduct,
  getProductVariants,
  addProductVariant,
  updateProductVariant,
  deleteProductVariant,
  addProductColor,
  updateProductColor,
  deleteProductColor,
  deleteProduct,
  updateProductStatus,
  getAllCategories,
  getSuperAdminParentCategories,
  getSuperAdminParentCategorySubcategories,
  getSuperAdminMainCategorySubcategories,
  getSuperAdminSubcategories,
  createCategory
} from '../services/superAdminService'
import { uploadFileToS3 } from '../services/s3Service'
import TablePagination from '../components/TablePagination'
import BulkDeleteBar from '../components/BulkDeleteBar'
import {
  createEmptyColorItem,
  createEmptyVariantState,
  isMongoObjectId,
  normalizeHexColor,
  buildVariantRows,
  validateVariantState,
  extractVariantStateFromProduct,
  buildVariantApiPayload,
  validateColorImageFile,
  collectColorImageList,
} from '../utils/productVariants'
import RichTextEditor from '../components/RichTextEditor'
import { sanitizeProductDescriptionHtml, stripHtmlToText } from '../utils/htmlSanitizer'
import './ProductManagement.css'

// Helper for local persistence of custom created / edited products
const getStoredCustomProducts = () => {
  try {
    const saved = localStorage.getItem('zyvora_custom_products')
    return saved ? JSON.parse(saved) : []
  } catch {
    return []
  }
}

const extractProductsResponse = (response) => {
  const candidates = [
    response?.data?.products,
    response?.products,
    response?.data?.data?.products,
    response?.message?.products,
    response?.data?.items,
    response?.items,
    response?.data?.data,
    response?.data,
    response?.message,
    response
  ]
  const products = candidates.find(Array.isArray)
  const pagination = response?.data?.pagination ||
    response?.pagination ||
    response?.data?.data?.pagination ||
    response?.message?.pagination || {}
  const summary = response?.summary || response?.data?.summary || response?.data?.data?.summary || null

  return { products, pagination, summary }
}

const saveCustomProducts = (products) => {
  try {
    localStorage.setItem('zyvora_custom_products', JSON.stringify(products))
  } catch (e) {
    console.warn('Failed to save custom products to localStorage:', e)
  }
}

const requireSuperAdminSession = () => {
  const token = localStorage.getItem('token') || localStorage.getItem('adminToken')
  if (!token) {
    throw new Error('A login session is required to manage products.')
  }
}

// Helper to get custom categories from localStorage
const getStoredCustomCategories = () => {
  try {
    const saved = localStorage.getItem('zyvora_custom_categories')
    return saved ? JSON.parse(saved) : []
  } catch {
    return []
  }
}

// ============================================================================
// Customer Reviews & Ratings Helpers & Persistence
// ============================================================================
// Helper to accurately classify products into categories for contextual reviews
export const detectProductCategoryType = (product) => {
  const cat = (product?.category || product?.categoryId?.name || '').toLowerCase()
  const name = (product?.productName || product?.name || '').toLowerCase()
  const desc = stripRichTextHtml(product?.description || product?.desc || '').toLowerCase()
  const tags = (typeof product?.tag === 'string' ? product.tag : Array.isArray(product?.tags) ? product.tags.join(' ') : '').toLowerCase()
  const combined = `${cat} ${name} ${desc} ${tags}`

  // 1. Furniture & Wooden Home Fixtures
  if (
    cat.includes('furniture') ||
    combined.includes('chair') ||
    combined.includes('table') ||
    combined.includes('sofa') ||
    combined.includes('couch') ||
    combined.includes('bed') ||
    combined.includes('desk') ||
    combined.includes('dining') ||
    combined.includes('wardrobe') ||
    combined.includes('bookshelf') ||
    combined.includes('cabinet') ||
    combined.includes('bench') ||
    combined.includes('stool') ||
    combined.includes('mattress') ||
    combined.includes('wood')
  ) {
    return 'furniture'
  }

  // 2. Electronics - Smart TV / Television / Display screens
  if (
    combined.includes('smart tv') ||
    combined.includes('television') ||
    combined.includes('oled') ||
    combined.includes('qled') ||
    combined.includes('monitor') ||
    combined.includes('display') ||
    combined.includes('projector') ||
    (combined.includes('tv') && !combined.includes('towel'))
  ) {
    return 'electronics_tv'
  }

  // 3. Electronics - Mobile / Smartphone / Tablet
  if (
    cat.includes('mobile') ||
    combined.includes('smartphone') ||
    combined.includes('iphone') ||
    combined.includes('android') ||
    combined.includes('tablet') ||
    combined.includes('ipad') ||
    combined.includes('galaxy s') ||
    (combined.includes('phone') && !combined.includes('headphone') && !combined.includes('earphone'))
  ) {
    return 'electronics_mobile'
  }

  // 4. Electronics - Laptop / Computer / PC
  if (
    combined.includes('laptop') ||
    combined.includes('macbook') ||
    combined.includes('computer') ||
    combined.includes('desktop') ||
    combined.includes('notebook')
  ) {
    return 'electronics_laptop'
  }

  // 5. Electronics - Audio / Headphone / Earphone / Speaker
  if (
    combined.includes('headphone') ||
    combined.includes('earphone') ||
    combined.includes('earbud') ||
    combined.includes('airpod') ||
    combined.includes('speaker') ||
    combined.includes('soundbar') ||
    combined.includes('audio') ||
    combined.includes('sound')
  ) {
    return 'electronics_audio'
  }

  // 6. Electronics - Smartwatch / Wearable
  if (
    combined.includes('smartwatch') ||
    (combined.includes('watch') && (cat.includes('electron') || combined.includes('smart') || combined.includes('digital') || combined.includes('fitness')))
  ) {
    return 'electronics_wearable'
  }

  // 7. General Electronics
  if (
    cat.includes('electron') ||
    cat.includes('gadget') ||
    combined.includes('camera') ||
    combined.includes('drone') ||
    combined.includes('charger') ||
    combined.includes('appliance')
  ) {
    return 'electronics_general'
  }

  // 8. Footwear / Shoes
  if (
    cat.includes('shoe') ||
    cat.includes('footwear') ||
    combined.includes('shoe') ||
    combined.includes('sneaker') ||
    combined.includes('boot') ||
    combined.includes('sandal') ||
    combined.includes('heel') ||
    combined.includes('loafer') ||
    combined.includes('slipper')
  ) {
    return 'footwear'
  }

  // 9. Bags & Luggage
  if (
    cat.includes('bag') ||
    combined.includes('handbag') ||
    combined.includes('backpack') ||
    combined.includes('tote') ||
    combined.includes('purse') ||
    combined.includes('wallet') ||
    combined.includes('luggage') ||
    combined.includes('suitcase') ||
    combined.includes('duffle')
  ) {
    return 'bags'
  }

  // 10. Jewellery & Accessories
  if (
    cat.includes('jewel') ||
    combined.includes('neckless') ||
    combined.includes('necklace') ||
    combined.includes('ring') ||
    combined.includes('earring') ||
    combined.includes('pendant') ||
    combined.includes('bracelet') ||
    combined.includes('bangle') ||
    combined.includes('gold') ||
    combined.includes('diamond') ||
    combined.includes('silver') ||
    (combined.includes('watch') && !cat.includes('electron'))
  ) {
    return 'jewellery'
  }

  // 11. Home & Lighting Decor
  if (
    cat.includes('home') ||
    combined.includes('lamp') ||
    combined.includes('light') ||
    combined.includes('chandelier') ||
    combined.includes('vase') ||
    combined.includes('curtain') ||
    combined.includes('decor') ||
    combined.includes('clock')
  ) {
    return 'home_decor'
  }

  // 12. Beauty & Cosmetics
  if (
    cat.includes('beauty') ||
    cat.includes('cosmetic') ||
    combined.includes('serum') ||
    combined.includes('cream') ||
    combined.includes('lotion') ||
    combined.includes('perfume') ||
    combined.includes('fragrance') ||
    combined.includes('lipstick') ||
    combined.includes('makeup') ||
    combined.includes('shampoo') ||
    combined.includes('skincare')
  ) {
    return 'beauty'
  }

  // 13. Fashion / Clothing / Apparel
  if (
    cat.includes('fashion') ||
    cat.includes('cloth') ||
    cat.includes('apparel') ||
    combined.includes('shirt') ||
    combined.includes('t-shirt') ||
    combined.includes('tshirt') ||
    combined.includes('dress') ||
    combined.includes('jeans') ||
    combined.includes('trouser') ||
    combined.includes('pant') ||
    combined.includes('kurta') ||
    combined.includes('saree') ||
    combined.includes('jacket') ||
    combined.includes('hoodie') ||
    combined.includes('cotton') ||
    combined.includes('wear')
  ) {
    return 'fashion'
  }

  return 'general'
}

// Generate rich, category-specific reviews for any product
export const getDefaultReviewsForProduct = (product) => {
  const prodName = product?.name || product?.productName || 'Product'
  const brandName = product?.brand || product?.brandName || 'Brand'
  const colorName = product?.color || 'Standard'
  const catType = detectProductCategoryType(product)

  // 1. FURNITURE
  if (catType === 'furniture') {
    return [
      {
        id: 'rev_1',
        userName: 'Vikramaditya Singhania',
        userAvatarColor: '#8e24aa',
        rating: 5,
        title: 'Solid wood build, zero wobbling and outstanding comfort!',
        comment: `Purchased this ${prodName} by ${brandName} for our living room setup. The wood finish is silky smooth, joints are tightly fitted, and it took under 15 minutes to assemble. Extremely sturdy and supports weight effortlessly!`,
        date: '19 Apr 2026',
        variant: `Finish: ${colorName} • Verified Purchase`,
        helpfulVotes: 19,
        verified: true,
      },
      {
        id: 'rev_2',
        userName: 'Ananya Deshmukh',
        userAvatarColor: '#0284c7',
        rating: 5,
        title: 'Elegant modern aesthetic, cushions are supportive yet plush',
        comment: `The silhouette looks even richer than in the catalog pictures. Excellent lumbar support and high-density foam that doesn't sink over time. Perfect statement piece for modern home decor.`,
        date: '15 Apr 2026',
        variant: `Finish: ${colorName} • Verified Purchase`,
        helpfulVotes: 14,
        verified: true,
      },
      {
        id: 'rev_3',
        userName: 'Rajesh K. Nambiar',
        userAvatarColor: '#059669',
        rating: 4,
        title: 'Heavy-duty construction, clear step-by-step manual',
        comment: `Arrived securely strapped with thick corner edge-protectors. Hardware screws and Allen key were included. Feels like heirloom furniture that will last for decades. Giving 4 stars only because courier delivery took 4 days.`,
        date: '11 Apr 2026',
        variant: `Finish: ${colorName} • Verified Purchase`,
        helpfulVotes: 8,
        verified: true,
      },
      {
        id: 'rev_4',
        userName: 'Meera Chawla',
        userAvatarColor: '#d97706',
        rating: 5,
        title: 'Flawless polish and smooth edges – great craftsmanship',
        comment: `Child-safe rounded corners and zero rough splinters. The wood stain is uniform and repels light water droplets easily. Exceptional value compared to offline luxury showrooms!`,
        date: '06 Apr 2026',
        variant: `Finish: ${colorName} • Verified Purchase`,
        helpfulVotes: 5,
        verified: true,
      },
      {
        id: 'rev_5',
        userName: 'Sandeep Bansal',
        userAvatarColor: '#dc2626',
        rating: 4,
        title: 'Solid and sturdy frame, slightly heavier than anticipated',
        comment: `Build quality and balance are top-notch. You might need two people to move it around during room rearrangement, but that speaks to how robust the solid timber really is. Highly satisfied!`,
        date: '29 Mar 2026',
        variant: `Finish: ${colorName} • Verified Purchase`,
        helpfulVotes: 3,
        verified: true,
      },
    ]
  }

  // 2. ELECTRONICS - SMART TV / DISPLAY
  if (catType === 'electronics_tv') {
    return [
      {
        id: 'rev_1',
        userName: 'Devansh Reddy',
        userAvatarColor: '#8e24aa',
        rating: 5,
        title: 'Breathtaking 4K HDR clarity and vibrant deep blacks!',
        comment: `Upgraded to this ${prodName} by ${brandName} and the visual difference is night and day. Dolby Vision content looks cinematic, viewing angles are ultra-wide, and the panel renders fast action with zero motion blur.`,
        date: '20 Apr 2026',
        variant: `Model: ${colorName} • Verified Purchase`,
        helpfulVotes: 23,
        verified: true,
      },
      {
        id: 'rev_2',
        userName: 'Pooja Kashyap',
        userAvatarColor: '#0284c7',
        rating: 5,
        title: 'Snappy Smart TV interface, great inbuilt Dolby Atmos audio',
        comment: `Apps like Netflix, Prime Video, and YouTube launch instantaneously without any lag. Inbuilt stereo speakers deliver surprisingly punchy bass and clear dialogues. Wall mounting was a breeze!`,
        date: '16 Apr 2026',
        variant: `Model: ${colorName} • Verified Purchase`,
        helpfulVotes: 16,
        verified: true,
      },
      {
        id: 'rev_3',
        userName: 'Naveen Swaminathan',
        userAvatarColor: '#059669',
        rating: 4,
        title: 'Great console gaming performance, sleek ultra-thin bezels',
        comment: `HDMI 2.1 eARC and ALLM low latency mode work flawlessly. The remote is ergonomic with voice search buttons. Picture presets out-of-the-box needed slight calibration for movie mode.`,
        date: '10 Apr 2026',
        variant: `Model: ${colorName} • Verified Purchase`,
        helpfulVotes: 9,
        verified: true,
      },
      {
        id: 'rev_4',
        userName: 'Kavita Pillai',
        userAvatarColor: '#d97706',
        rating: 5,
        title: 'Zero backlight bleeding and safe tamper-proof delivery',
        comment: `Shipped with heavy-duty thermocol padding and fragile labeling. Tested thoroughly for dead pixels and panel uniformity – 100% spotless screen. Well worth the price tag!`,
        date: '04 Apr 2026',
        variant: `Model: ${colorName} • Verified Purchase`,
        helpfulVotes: 4,
        verified: true,
      },
    ]
  }

  // 3. ELECTRONICS - MOBILE / SMARTPHONE / TABLET
  if (catType === 'electronics_mobile') {
    return [
      {
        id: 'rev_1',
        userName: 'Arjun Mathur',
        userAvatarColor: '#8e24aa',
        rating: 5,
        title: 'Blazing fast performance, all-day battery and pro-grade cameras!',
        comment: `Switched to this ${prodName} by ${brandName}. The 120Hz AMOLED panel is buttery smooth under direct sunlight. Camera captures stunning detail in low light portraits and the battery easily lasts 1.5 days on heavy 5G usage.`,
        date: '19 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 27,
        verified: true,
      },
      {
        id: 'rev_2',
        userName: 'Simran Walia',
        userAvatarColor: '#0284c7',
        rating: 5,
        title: 'Premium metal-glass hand feel and super rapid charging',
        comment: `0 to 80% charge in barely 25 minutes! Haptics are crisp and stereo speakers are loud enough for music in a room without an external speaker. Software UI is clean without bloatware.`,
        date: '15 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 18,
        verified: true,
      },
      {
        id: 'rev_3',
        userName: 'Gaurav Bhatia',
        userAvatarColor: '#059669',
        rating: 4,
        title: 'Top-tier multitasking and gaming, thermal cooling holds up',
        comment: `Played intensive 3D games for 2 hours straight; barely felt warm to the touch. Call reception and 5G band support are rock solid. Camera bump is noticeable so definitely use a protective case.`,
        date: '11 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 10,
        verified: true,
      },
      {
        id: 'rev_4',
        userName: 'Tanvi Saxena',
        userAvatarColor: '#d97706',
        rating: 5,
        title: 'Crisp selfie camera and secure biometric facial unlock',
        comment: `Unlocks instantly even in low light. Display colors are punchy and video stabilization is gimbal-like. Received genuine sealed retail unit with manufacturer warranty card.`,
        date: '03 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 6,
        verified: true,
      },
    ]
  }

  // 4. ELECTRONICS - LAPTOP / COMPUTER
  if (catType === 'electronics_laptop') {
    return [
      {
        id: 'rev_1',
        userName: 'Siddharth Roy',
        userAvatarColor: '#8e24aa',
        rating: 5,
        title: 'Fast boot time, whisper-quiet fans, and crisp retina-class display',
        comment: `Using this ${prodName} for software programming and multitasking. Boots into OS in under 6 seconds, keyboard tactile feedback is sublime, and battery easily gives 9+ hours of screen-on work.`,
        date: '18 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 21,
        verified: true,
      },
      {
        id: 'rev_2',
        userName: 'Isha Gujral',
        userAvatarColor: '#0284c7',
        rating: 5,
        title: 'Ultra portable, premium aluminum chassis and huge trackpad',
        comment: `Super lightweight for daily office and cafe commutes. Display has matte anti-glare coating which prevents eye strain during long working hours. Highly recommended!`,
        date: '14 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 12,
        verified: true,
      },
      {
        id: 'rev_3',
        userName: 'Alok Trivedi',
        userAvatarColor: '#059669',
        rating: 4,
        title: 'Excellent value for productivity, crisp 1080p web camera',
        comment: `Great microphone clarity for client video calls. Multi-tasking with 30+ browser tabs and background spreadsheet tasks never stuttered. Solid hardware build.`,
        date: '08 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 7,
        verified: true,
      },
    ]
  }

  // 5. ELECTRONICS - AUDIO / HEADPHONES / EARBUDS
  if (catType === 'electronics_audio') {
    return [
      {
        id: 'rev_1',
        userName: 'Devansh Reddy',
        userAvatarColor: '#8e24aa',
        rating: 5,
        title: 'Crisp audio balance, punchy bass, and exceptional battery life!',
        comment: `The soundstage on this ${prodName} by ${brandName} is phenomenal. Active noise cancellation blocks out ambient office hum and commuter noise completely. Battery easily lasts 35+ hours!`,
        date: '19 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 22,
        verified: true,
      },
      {
        id: 'rev_2',
        userName: 'Ananya Iyer',
        userAvatarColor: '#0284c7',
        rating: 5,
        title: 'Seamless dual-device Bluetooth pairing and featherweight comfort',
        comment: `Instant switching between my laptop during Zoom meetings and my smartphone for incoming calls. Cushioned ear cups cause zero ear fatigue even after 6 hours continuous wear.`,
        date: '15 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 15,
        verified: true,
      },
      {
        id: 'rev_3',
        userName: 'Kunal Joshi',
        userAvatarColor: '#059669',
        rating: 4,
        title: 'Clean acoustic highs, companion EQ app is handy',
        comment: `Punchy bass profile and warm mids. Fast charging gives 4 hours playback in just 10 minutes of plug-in. Great daily audio gear for commutes and gym workouts.`,
        date: '10 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 8,
        verified: true,
      },
      {
        id: 'rev_4',
        userName: 'Meera Nair',
        userAvatarColor: '#d97706',
        rating: 5,
        title: 'Super premium packaging and crystal clear mics',
        comment: `Mic clarity for Zoom calls and office meetings is top tier. Zero background echoes according to my colleagues. Absolutely delighted!`,
        date: '04 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 4,
        verified: true,
      },
    ]
  }

  // 6. ELECTRONICS - SMARTWATCH / WEARABLE
  if (catType === 'electronics_wearable') {
    return [
      {
        id: 'rev_1',
        userName: 'Rohan Mehra',
        userAvatarColor: '#8e24aa',
        rating: 5,
        title: 'Accurate health tracking, bright AMOLED display in direct sunlight',
        comment: `Heart rate monitoring and SpO2 sensors match medical pulse oximeter readings accurately. Step counter has zero false counts while driving. Battery lasts a full 7 days on single charge.`,
        date: '17 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 17,
        verified: true,
      },
      {
        id: 'rev_2',
        userName: 'Neha Sehgal',
        userAvatarColor: '#0284c7',
        rating: 5,
        title: 'Sleek premium dial design and water-resistant for swimming',
        comment: `Wore it for regular pool sessions and daily jogs. Bluetooth notification syncing is instantaneous and watch faces are crisp with high pixel density. Beautiful wearable gadget!`,
        date: '12 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 11,
        verified: true,
      },
    ]
  }

  // 7. ELECTRONICS - GENERAL
  if (catType === 'electronics_general') {
    return [
      {
        id: 'rev_1',
        userName: 'Akash Sengupta',
        userAvatarColor: '#8e24aa',
        rating: 5,
        title: 'Robust electronic engineering, instant plug & play setup',
        comment: `Build quality of this ${prodName} by ${brandName} is top-tier. Power efficiency is excellent, zero heat buildup during long operation, and comes with full manufacturer warranty documentation.`,
        date: '18 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 14,
        verified: true,
      },
      {
        id: 'rev_2',
        userName: 'Ritika Sen',
        userAvatarColor: '#0284c7',
        rating: 5,
        title: 'High performance gadget – exceeded catalog specifications',
        comment: `Very responsive device with reliable circuitry and sleek industrial casing. Packed securely with anti-static bubble wrap and fast dispatch. Totally worth it!`,
        date: '13 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 9,
        verified: true,
      },
    ]
  }

  // 8. FOOTWEAR / SHOES
  if (catType === 'footwear') {
    return [
      {
        id: 'rev_1',
        userName: 'Aarav Sharma',
        userAvatarColor: '#8e24aa',
        rating: 5,
        title: 'Extremely comfortable memory foam cushioning and arch support!',
        comment: `Purchased these ${brandName} shoes two weeks ago. The sole cushioning feels like walking on clouds, absorbs heel impact during runs, and the stitching around the toe box is super resilient.`,
        date: '19 Apr 2026',
        variant: `Color: ${colorName} • Size: Standard • Verified Purchase`,
        helpfulVotes: 20,
        verified: true,
      },
      {
        id: 'rev_2',
        userName: 'Priya Patel',
        userAvatarColor: '#0284c7',
        rating: 5,
        title: 'Sleek silhouette, zero heel blisters right out of the box',
        comment: `Wore them for an entire weekend walking tour in the city without any break-in pain. Breathable mesh prevents sweaty feet and the rubber outsole provides solid wet grip.`,
        date: '15 Apr 2026',
        variant: `Color: ${colorName} • Size: Standard • Verified Purchase`,
        helpfulVotes: 13,
        verified: true,
      },
      {
        id: 'rev_3',
        userName: 'Rohan Verma',
        userAvatarColor: '#059669',
        rating: 4,
        title: 'Durable construction, great traction on smooth & wet floors',
        comment: `Top notch material quality and great grip on tiled surfaces. If you have broader feet, ordering half a size up gives a relaxed toe-box fit. Very durable sole.`,
        date: '10 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 7,
        verified: true,
      },
      {
        id: 'rev_4',
        userName: 'Sneha Kulkarni',
        userAvatarColor: '#d97706',
        rating: 5,
        title: 'Worth every rupee – fast delivery too',
        comment: `Received in authentic packaging with spare laces. The breathability is great for hot summer days. Zero creasing after a week of active wear!`,
        date: '02 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 4,
        verified: true,
      },
    ]
  }

  // 9. BAGS & LUGGAGE
  if (catType === 'bags') {
    return [
      {
        id: 'rev_1',
        userName: 'Sonalika Aggarwal',
        userAvatarColor: '#8e24aa',
        rating: 5,
        title: 'Supple leather finish, heavy-duty metal zippers and roomy interior!',
        comment: `This ${prodName} from ${brandName} is a masterpiece. The leather grain feels luxurious, shoulder strap doesn't dig in, and it comfortably holds my 14" laptop, planner, and daily essentials with room to spare.`,
        date: '19 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 18,
        verified: true,
      },
      {
        id: 'rev_2',
        userName: 'Radhika Menghani',
        userAvatarColor: '#0284c7',
        rating: 5,
        title: 'Neat edge paint, reinforced handles and elegant golden hardware',
        comment: `Looks like a designer luxury bag costing thrice the amount. The magnetic closure snaps shut firmly and interior fabric lining is tear-resistant and easy to wipe clean.`,
        date: '14 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 12,
        verified: true,
      },
      {
        id: 'rev_3',
        userName: 'Abhishek Saxena',
        userAvatarColor: '#059669',
        rating: 4,
        title: 'Great everyday executive bag, multiple smart organizer pockets',
        comment: `Dedicated slots for pens, cards, and charger cables prevent clutter. Stood up well during travel and sudden rains. Solid stitching around stress points.`,
        date: '08 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 6,
        verified: true,
      },
    ]
  }

  // 10. JEWELLERY & ACCESSORIES
  if (catType === 'jewellery') {
    return [
      {
        id: 'rev_1',
        userName: 'Pooja Chhabra',
        userAvatarColor: '#8e24aa',
        rating: 5,
        title: 'Dazzling luster, intricate filigree carving and hypoallergenic on skin!',
        comment: `Wore this ${prodName} by ${brandName} to a family celebration. The polish catches the light brilliantly, clasp mechanism is safe and secure, and it caused zero skin redness or itching.`,
        date: '20 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 22,
        verified: true,
      },
      {
        id: 'rev_2',
        userName: 'Bhavna Kothari',
        userAvatarColor: '#0284c7',
        rating: 5,
        title: 'Comes in a lavish velvet gift box with hallmark authenticity tag',
        comment: `Packaging alone feels worth a million bucks! The stone settings are tight with no loose prongs, and weight feels substantial yet comfortable around the neck all evening.`,
        date: '15 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 14,
        verified: true,
      },
      {
        id: 'rev_3',
        userName: 'Smriti Jha',
        userAvatarColor: '#059669',
        rating: 4,
        title: 'Stunning craftsmanship, matched photos down to the finest detail',
        comment: `Very delicate finishing and exquisite royal look. The adjustable extension chain makes it easy to style with both deep and high neckline ethnic outfits.`,
        date: '09 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 7,
        verified: true,
      },
    ]
  }

  // 11. HOME DECOR & LIGHTING
  if (catType === 'home_decor') {
    return [
      {
        id: 'rev_1',
        userName: 'Harshita Bajaj',
        userAvatarColor: '#8e24aa',
        rating: 5,
        title: 'Creates the coziest warm ambient glow – instant room transformation!',
        comment: `Placed this ${prodName} by ${brandName} on our bedside table. The diffused light creates a relaxing, warm aesthetic without any harsh glare. Sturdy weighted base prevents accidental tipping.`,
        date: '18 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 17,
        verified: true,
      },
      {
        id: 'rev_2',
        userName: 'Manish Khanna',
        userAvatarColor: '#0284c7',
        rating: 5,
        title: 'Heavy brass/metal finish, flicker-free high-grade electrical wiring',
        comment: `Flicker-free switch mechanism and compatible with all smart LED bulbs. Arrived securely packed in double-wall cardboard with custom thermocol casing to prevent transit damage.`,
        date: '13 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 10,
        verified: true,
      },
      {
        id: 'rev_3',
        userName: 'Divya Sundaram',
        userAvatarColor: '#059669',
        rating: 4,
        title: 'Minimalist and chic, cord length is generously long',
        comment: `Generous 1.8-meter braided power cord made reaching the wall socket effortless. Elegant modern design that draws compliments from every visitor.`,
        date: '07 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 5,
        verified: true,
      },
    ]
  }

  // 12. BEAUTY & SKINCARE
  if (catType === 'beauty') {
    return [
      {
        id: 'rev_1',
        userName: 'Kritika Singhal',
        userAvatarColor: '#8e24aa',
        rating: 5,
        title: 'Gentle on sensitive skin, absorbs quickly with a radiant natural glow!',
        comment: `Using this ${prodName} by ${brandName} for 3 weeks now. Non-sticky texture that penetrates deep into skin without clogging pores or causing acne breakouts. Fragrance is subtle and soothing.`,
        date: '18 Apr 2026',
        variant: `Variant: Standard • Verified Purchase`,
        helpfulVotes: 16,
        verified: true,
      },
      {
        id: 'rev_2',
        userName: 'Aarti Oberoi',
        userAvatarColor: '#0284c7',
        rating: 5,
        title: 'Visible skin improvements within days, tamper-evident sealed pump',
        comment: `Airless pump dispenser ensures hygienic application with zero wastage. Skin texture feels noticeably softer and well-hydrated throughout the day.`,
        date: '13 Apr 2026',
        variant: `Variant: Standard • Verified Purchase`,
        helpfulVotes: 9,
        verified: true,
      },
    ]
  }

  // 13. FASHION & CLOTHING
  if (catType === 'fashion') {
    return [
      {
        id: 'rev_1',
        userName: 'Rahul Malhotra',
        userAvatarColor: '#8e24aa',
        rating: 5,
        title: '100% breathable premium fabric and tailored silhouette!',
        comment: `Purchased this ${prodName} by ${brandName}. The cotton/linen fabric is super soft against the skin, collars hold their crisp shape, and stitching along the shoulder seams is flawless.`,
        date: '18 Apr 2026',
        variant: `Color: ${colorName} • Size: Standard • Verified Purchase`,
        helpfulVotes: 16,
        verified: true,
      },
      {
        id: 'rev_2',
        userName: 'Tanvi Kapoor',
        userAvatarColor: '#0284c7',
        rating: 5,
        title: 'Colors matched photos 100%, zero color bleeding after machine wash',
        comment: `Often garments look vibrant only in studio lighting, but this piece looks stunning in real life. Fabric did not shrink or bleed color during the first cold wash. Elegant drape!`,
        date: '14 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 11,
        verified: true,
      },
      {
        id: 'rev_3',
        userName: 'Arjun Sen',
        userAvatarColor: '#059669',
        rating: 4,
        title: 'Comfortable everyday wear, accurate sizing as per size chart',
        comment: `Fits true to chest and sleeve measurements. Fabric is breathable for warm weather and transitions easily into semi-formal office wear. 4.5/5 value for money.`,
        date: '09 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 6,
        verified: true,
      },
      {
        id: 'rev_4',
        userName: 'Deepa Chandran',
        userAvatarColor: '#d97706',
        rating: 5,
        title: 'Neat interlocked stitching and premium reinforced buttons',
        comment: `Button stitching is reinforced with zero loose threads. Arrived wrinkle-free on a hanger in a sealed garment bag. Will definitely order in other colors!`,
        date: '03 Apr 2026',
        variant: `Color: ${colorName} • Verified Purchase`,
        helpfulVotes: 4,
        verified: true,
      },
    ]
  }

  // 14. GENERAL DYNAMIC FALLBACK
  return [
    {
      id: 'rev_1',
      userName: 'Amitabh Sen',
      userAvatarColor: '#8e24aa',
      rating: 5,
      title: `Authentic quality and outstanding value for ${prodName}`,
      comment: `Received this ${prodName} by ${brandName} in sealed original packaging. Build materials feel sturdy, finish is immaculate, and it delivers 100% on the advertised specifications.`,
      date: '18 Apr 2026',
      variant: `Variant: ${colorName} • Verified Purchase`,
      helpfulVotes: 14,
      verified: true,
    },
    {
      id: 'rev_2',
      userName: 'Shweta Goswami',
      userAvatarColor: '#0284c7',
      rating: 5,
      title: 'Exceeded expectations – accurate to catalog photos',
      comment: `Very impressed with the durability and sleek finish. Prompt dispatch and hassle-free courier delivery. Highly recommended product from ${brandName}!`,
      date: '14 Apr 2026',
      variant: `Variant: ${colorName} • Verified Purchase`,
      helpfulVotes: 9,
      verified: true,
    },
    {
      id: 'rev_3',
      userName: 'Nitin Kaushik',
      userAvatarColor: '#059669',
      rating: 4,
      title: 'Practical, reliable build quality and easy to use',
      comment: `Been using it daily for over two weeks now. Functions exactly as intended without any hiccups. Great customer support when checking on tracking status.`,
      date: '09 Apr 2026',
      variant: `Variant: ${colorName} • Verified Purchase`,
      helpfulVotes: 5,
      verified: true,
    },
  ]
}

// Dynamic feedback highlights tailored per category
export const getCategoryFeedbackHighlights = (product) => {
  const catType = detectProductCategoryType(product)

  if (catType === 'furniture') {
    return [
      { name: 'Solid Construction', desc: 'Sturdy solid timber, zero wobbling or squeaking', percent: 98 },
      { name: 'Finish & Polish', desc: 'Smooth stain, child-safe rounded edges', percent: 95 },
      { name: 'Packaging & Transit', desc: 'Thick edge corner protectors & clear manual', percent: 93 },
    ]
  }

  if (catType === 'electronics_tv') {
    return [
      { name: 'Display & 4K Clarity', desc: 'Vibrant HDR colors, rich contrast and deep blacks', percent: 98 },
      { name: 'Sound & Audio', desc: 'Crisp dialogues and punchy stereo output', percent: 95 },
      { name: 'Smart OS Speed', desc: 'Instant streaming app launches with zero lag', percent: 92 },
    ]
  }

  if (catType === 'electronics_mobile') {
    return [
      { name: 'Camera & Display', desc: 'Sharp 120Hz AMOLED and stunning low-light shots', percent: 98 },
      { name: 'Battery Backup', desc: 'All-day 5G battery with ultra-fast charging', percent: 96 },
      { name: 'Build & Ergonomics', desc: 'Sleek metal-glass finish and crisp tactile haptics', percent: 94 },
    ]
  }

  if (catType === 'electronics_laptop') {
    return [
      { name: 'Processing & Speed', desc: 'Instant OS boot, smooth multitasking & coding', percent: 98 },
      { name: 'Keyboard & Trackpad', desc: 'Tactile key travel and large precision glass touchpad', percent: 95 },
      { name: 'Thermal Management', desc: 'Whisper-quiet cooling fans under heavy loads', percent: 92 },
    ]
  }

  if (catType === 'electronics_audio') {
    return [
      { name: 'Soundstage & Bass', desc: 'Deep bass profile and crisp distortion-free highs', percent: 98 },
      { name: 'Noise Cancellation', desc: 'Blocks out ambient commuter & office hum', percent: 96 },
      { name: 'Battery & Ergonomics', desc: '30+ hrs playtime and zero ear fatigue', percent: 93 },
    ]
  }

  if (catType === 'footwear') {
    return [
      { name: 'Sole Cushioning', desc: 'Memory foam absorbs heel impact on long walks', percent: 98 },
      { name: 'Accurate Sizing', desc: 'True to standard shoe charts, zero heel blisters', percent: 95 },
      { name: 'Traction & Grip', desc: 'Slip-resistant rubber outsole on wet floors', percent: 92 },
    ]
  }

  if (catType === 'fashion') {
    return [
      { name: 'Fabric Comfort', desc: '100% breathable, ultra-soft against skin', percent: 98 },
      { name: 'Fit & Silhouette', desc: 'Flattering drape matching size chart measurements', percent: 95 },
      { name: 'Colorfast Quality', desc: 'Zero color fading or shrinkage after washing', percent: 92 },
    ]
  }

  if (catType === 'bags') {
    return [
      { name: 'Material & Texture', desc: 'Supple grain finish with reinforced stitching', percent: 98 },
      { name: 'Hardware & Zippers', desc: 'Heavy-duty metal pullers that glide effortlessly', percent: 95 },
      { name: 'Spacious Storage', desc: 'Roomy compartments with padded device sleeve', percent: 93 },
    ]
  }

  if (catType === 'jewellery') {
    return [
      { name: 'Luster & Finish', desc: 'Dazzling royal shine with intricate filigree', percent: 99 },
      { name: 'Skin Safe & Clasp', desc: 'Hypoallergenic on skin with secure safety clasp', percent: 96 },
      { name: 'Gift Presentation', desc: 'Comes in luxurious velvet box with hallmark tag', percent: 94 },
    ]
  }

  if (catType === 'home_decor') {
    return [
      { name: 'Ambient Glow', desc: 'Cozy, warm illumination without harsh flicker', percent: 98 },
      { name: 'Stable Heavy Base', desc: 'Solid weighted footing prevents tipping', percent: 95 },
      { name: 'Safe Dispatch', desc: 'Reinforced thermocol casing, zero transit damage', percent: 93 },
    ]
  }

  if (catType === 'beauty') {
    return [
      { name: 'Skin Compatibility', desc: 'Gentle on sensitive skin with zero irritation', percent: 98 },
      { name: 'Hydration & Glow', desc: 'Non-greasy rapid absorption and natural glow', percent: 95 },
      { name: 'Hygienic Dispenser', desc: 'Airless sealed pump prevents contamination', percent: 93 },
    ]
  }

  return [
    { name: 'Authentic Quality', desc: '100% true to images and material specs', percent: 98 },
    { name: 'Build Durability', desc: 'Sturdy materials engineered for long lasting use', percent: 94 },
    { name: 'Fast Dispatch', desc: 'Shipped securely in protective courier packaging', percent: 92 },
  ]
}

// Helper to detect if a cached review list is from the legacy generic templates
const isLegacyGenericReviewList = (reviews, categoryType) => {
  if (!Array.isArray(reviews) || reviews.length === 0) return true

  // If review list contains any user-submitted reviews, NEVER treat as legacy
  const hasUserCustom = reviews.some(r =>
    r.userCreated === true || (typeof r.id === 'string' && r.id.startsWith('rev_') && Number(r.id.replace('rev_', '')) > 1000000000)
  )
  if (hasUserCustom) return false

  // If non-apparel has fabric/stitching comment:
  if (categoryType !== 'fashion') {
    const hasFabricComment = reviews.some(r =>
      (r.comment || '').toLowerCase().includes('the fabric and finish on this') ||
      (r.comment || '').toLowerCase().includes('stitching is super neat')
    )
    if (hasFabricComment) return true
  }

  // If non-audio has ANC/headphone comment:
  if (categoryType !== 'electronics_audio') {
    const hasAudioComment = reviews.some(r =>
      (r.comment || '').toLowerCase().includes('active noise cancellation blocks out all ambient hum') ||
      (r.comment || '').toLowerCase().includes('crisp audio quality and exceptional battery life')
    )
    if (hasAudioComment) return true
  }

  // If non-footwear has walking on clouds / heel blisters comment:
  if (categoryType !== 'footwear') {
    const hasFootwearComment = reviews.some(r =>
      (r.comment || '').toLowerCase().includes('walking on clouds') ||
      (r.comment || '').toLowerCase().includes('heel blisters')
    )
    if (hasFootwearComment) return true
  }

  return false
}

export const getStoredProductReviews = (productId, product) => {
  if (!productId) return []
  try {
    const catType = detectProductCategoryType(product)

    // 1. LIVE BACKEND DATA:
    const liveReviews = product?.reviews || product?.customerReviews || product?.feedbacks
    if (Array.isArray(liveReviews) && liveReviews.length > 0) {
      return liveReviews.map((r, idx) => ({
        id: r._id || r.id || `live_rev_${idx}`,
        userName: r.userName || r.user?.name || r.name || r.customerName || 'Verified Customer',
        userAvatarColor: '#8e24aa',
        rating: Number(r.rating || r.starRating || r.stars || 5),
        title: r.title || r.headline || 'Great product!',
        comment: r.comment || r.review || r.feedback || r.text || '',
        date: r.date || (r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '15 Apr 2026'),
        variant: r.variant || (product?.color ? `Color: ${product.color} • Verified Purchase` : 'Verified Purchase'),
        helpfulVotes: Number(r.helpfulVotes || r.likes || 0),
        verified: r.verified !== false,
      }))
    }

    // 2. Locally persisted reviews (Version 4 storage key for category-accurate reviews):
    const v4Key = `zyvora_product_reviews_v4_${productId}`
    const savedV4 = localStorage.getItem(v4Key)
    if (savedV4) {
      const parsed = JSON.parse(savedV4)
      if (Array.isArray(parsed) && parsed.length > 0 && !isLegacyGenericReviewList(parsed, catType)) {
        return parsed
      }
    }

    // Check legacy key for any user-added custom reviews to preserve
    const legacyKey = `zyvora_product_reviews_${productId}`
    const savedLegacy = localStorage.getItem(legacyKey)
    let userCustomReviews = []
    if (savedLegacy) {
      try {
        const legacyParsed = JSON.parse(savedLegacy)
        if (Array.isArray(legacyParsed)) {
          // Keep only explicitly added admin reviews (timestamped IDs)
          userCustomReviews = legacyParsed.filter(r =>
            r.userCreated === true || (typeof r.id === 'string' && r.id.startsWith('rev_') && Number(r.id.replace('rev_', '')) > 1000000000)
          )
        }
      } catch { }
    }

    return userCustomReviews
  } catch (e) {
    console.warn('Error reading stored product reviews:', e)
    return []
  }
}

export const saveStoredProductReviews = (productId, reviews) => {
  if (!productId) return
  try {
    const v4Key = `zyvora_product_reviews_v4_${productId}`
    localStorage.setItem(v4Key, JSON.stringify(reviews))
  } catch (e) {
    console.warn('Error saving stored product reviews:', e)
  }
}

// Render dynamic star ratings helper
export const renderStarRating = (rating, size = 16) => {
  const fullStars = Math.floor(rating)
  const hasHalfStar = rating - fullStars >= 0.3 && rating - fullStars <= 0.7
  const emptyStars = Math.max(0, 5 - fullStars - (hasHalfStar ? 1 : 0))

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
      {[...Array(fullStars)].map((_, i) => (
        <Star key={`full-${i}`} style={{ width: `${size}px`, height: `${size}px`, fill: '#f59e0b', color: '#f59e0b' }} />
      ))}
      {hasHalfStar && (
        <span style={{ position: 'relative', display: 'inline-block', width: `${size}px`, height: `${size}px` }}>
          <Star style={{ width: `${size}px`, height: `${size}px`, color: '#f59e0b', position: 'absolute', top: 0, left: 0 }} />
          <span style={{ position: 'absolute', top: 0, left: 0, width: '50%', overflow: 'hidden' }}>
            <Star style={{ width: `${size}px`, height: `${size}px`, fill: '#f59e0b', color: '#f59e0b' }} />
          </span>
        </span>
      )}
      {[...Array(emptyStars)].map((_, i) => (
        <Star key={`empty-${i}`} style={{ width: `${size}px`, height: `${size}px`, color: '#cbd5e1' }} />
      ))}
    </div>
  )
}


// Validation helper for Product Color:
// Rejects numbers, random symbols, and gibberish. Allows valid color names (letters, spaces, commas, hyphens, slashes, ampersands).
export const validateProductColor = (color) => {
  if (!color || !color.toString().trim()) {
    return '' // Optional
  }
  const trimmed = color.toString().trim()
  if (trimmed.length > 50) {
    return 'Color cannot exceed 50 characters.'
  }
  if (trimmed.length < 2) {
    return 'Color name must be at least 2 characters.'
  }
  // Disallow numbers
  if (/\d/.test(trimmed)) {
    return 'Color cannot contain numbers. Only letters, spaces, commas, and hyphens/slashes are allowed.'
  }
  // Check for invalid or random characters
  if (!/^[a-zA-Z\s,/\-&]+$/.test(trimmed)) {
    return 'Color contains invalid or random characters. Only letters, spaces, commas, and hyphens are allowed.'
  }
  // Must contain letters
  if (!/[a-zA-Z]/.test(trimmed)) {
    return 'Please enter a valid color name (e.g. Black, Silver, Blue).'
  }
  // Cannot start or end with a separator
  if (/^[,/\-&]|[,/\-&]$/.test(trimmed)) {
    return 'Color cannot start or end with a separator (, / - &).'
  }
  // Check individual parts if separated by comma or slash
  const parts = trimmed.split(/[,/]/).map(p => p.trim())
  for (const part of parts) {
    if (!part) {
      return 'Please enter valid comma-separated color names without empty items.'
    }
    const lettersOnly = part.replace(/[^a-zA-Z]/g, '')
    if (lettersOnly.length < 2) {
      return `"${part}" is not a valid color name (minimum 2 letters required).`
    }
  }
  return ''
}

// Validation helper for Return Policy:
// Rejects numeric-only values, random special characters, and requires meaningful policy terms (e.g. 7 Days Replacement).
export const validateReturnPolicy = (policy) => {
  if (!policy || !policy.toString().trim()) {
    return '' // Optional (defaults to '7 Days Replacement' if blank)
  }
  const trimmed = policy.toString().trim()
  if (trimmed.length > 100) {
    return 'Return Policy cannot exceed 100 characters.'
  }
  if (trimmed.length < 3) {
    return 'Return Policy must be at least 3 characters long.'
  }
  // Cannot be numeric only
  if (/^\d+$/.test(trimmed)) {
    return 'Return Policy cannot be numeric only (e.g. 7 Days Replacement).'
  }
  // Must contain descriptive words (letters)
  if (!/[a-zA-Z]/.test(trimmed)) {
    return 'Return Policy must contain descriptive policy words (e.g. 7 Days Replacement).'
  }
  // At least one word with 3+ letters
  if (!/[a-zA-Z]{3,}/.test(trimmed)) {
    return 'Return Policy must contain valid policy terms (e.g. 7 Days Replacement, No Returns).'
  }
  // Allowed characters: letters, numbers, spaces, and punctuation: &, ', ., ,, /, -, %, (, )
  if (!/^[a-zA-Z0-9\s&'.,/()%\-]+$/.test(trimmed)) {
    return 'Return Policy contains invalid or random characters. Use standard policy text (e.g. 7 Days Replacement).'
  }
  // Cannot start or end with invalid separator
  if (/^[,/%\-]|[,/%\-]$/.test(trimmed)) {
    return 'Return Policy cannot start or end with punctuation separators.'
  }
  // Cannot be mostly symbols
  const alphanumericCount = trimmed.replace(/[^a-zA-Z0-9]/g, '').length
  if (alphanumericCount < trimmed.length * 0.5) {
    return 'Return Policy contains too many symbols. Please enter a valid policy description.'
  }
  return ''
}

// Validation helper for Product Name
export const validateProductName = (name) => {
  if (!name || !name.toString().trim()) {
    return 'Product Name is required.'
  }
  const trimmed = name.toString().trim()
  if (trimmed.length < 2) {
    return 'Product Name must be at least 2 characters long.'
  }
  if (trimmed.length > 120) {
    return 'Product Name cannot exceed 120 characters.'
  }
  if (/^\d+$/.test(trimmed)) {
    return 'Product Name cannot be numbers only. Please enter a valid product name.'
  }
  if (!/[a-zA-Z]/.test(trimmed)) {
    return 'Product Name must contain letters.'
  }
  if (!/^[a-zA-Z0-9\s&'.,\-+/()#]+$/.test(trimmed)) {
    return 'Product Name contains invalid characters.'
  }
  return ''
}

// Validation helper for Brand Name
export const validateBrandName = (brand) => {
  if (!brand || !brand.toString().trim()) {
    return 'Brand Name is required.'
  }
  const trimmed = brand.toString().trim()
  if (trimmed.length < 2) {
    return 'Brand Name must be at least 2 characters long.'
  }
  if (trimmed.length > 60) {
    return 'Brand Name cannot exceed 60 characters.'
  }
  if (/^\d+$/.test(trimmed)) {
    return 'Brand Name cannot be numbers only. Please enter a valid brand.'
  }
  if (!/[a-zA-Z]/.test(trimmed)) {
    return 'Brand Name must contain letters.'
  }
  if (!/^[a-zA-Z0-9\s&'.,\-]+$/.test(trimmed)) {
    return 'Brand Name contains invalid characters.'
  }
  return ''
}

// Validation helper for SKU
export const validateSKU = (sku) => {
  if (!sku || !sku.toString().trim()) {
    return 'SKU is required.'
  }
  const trimmed = sku.toString().trim()
  if (trimmed.length < 2) {
    return 'SKU must be at least 2 characters long.'
  }
  if (trimmed.length > 40) {
    return 'SKU cannot exceed 40 characters.'
  }
  if (!/^[a-zA-Z0-9_\-]+$/.test(trimmed)) {
    return 'SKU can only contain letters, numbers, hyphens (-), and underscores (_).'
  }
  return ''
}

// Validation helper for Price
export const validatePrice = (price) => {
  if (price === '' || price === null || price === undefined) {
    return 'Price is required.'
  }
  const num = Number(price)
  if (isNaN(num)) {
    return 'Price must be a valid number.'
  }
  if (num <= 0) {
    return 'Price must be greater than ₹0.'
  }
  if (num > 10000000) {
    return 'Price cannot exceed ₹10,000,000.'
  }
  return ''
}

// Calculate discount amount and final discounted price from actual price and discount percentage
const calculateDiscountPricing = (price, discountPercent) => {
  if (price === '' || price === null || price === undefined) {
    return {
      hasValidPrice: false,
      actualPrice: null,
      discountPercent: 0,
      discountAmount: null,
      discountedPrice: null,
    }
  }
  const actualPrice = Number(price)
  if (!Number.isFinite(actualPrice) || actualPrice < 0) {
    return {
      hasValidPrice: false,
      actualPrice: null,
      discountPercent: 0,
      discountAmount: null,
      discountedPrice: null,
    }
  }

  const isPctEmpty = discountPercent === '' || discountPercent === null || discountPercent === undefined
  const parsedPct = isPctEmpty ? 0 : Number(discountPercent)
  if (!Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 100) {
    return {
      hasValidPrice: true,
      actualPrice,
      discountPercent: null,
      discountAmount: null,
      discountedPrice: null,
    }
  }

  const discountAmount = Math.round(((actualPrice * parsedPct) / 100) * 100) / 100
  const discountedPrice = Math.max(0, Math.round((actualPrice - discountAmount) * 100) / 100)

  return {
    hasValidPrice: true,
    actualPrice,
    discountPercent: parsedPct,
    discountAmount,
    discountedPrice,
  }
}

// Format currency in INR with two decimal places when fractional
const formatInrPrice = (amount) => {
  if (amount === '' || amount === null || amount === undefined) return '—'
  const num = Number(amount)
  if (!Number.isFinite(num)) return '—'
  const rounded = Math.round(num * 100) / 100
  const hasDecimals = !Number.isInteger(rounded)
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`
}

// Validation helper for Discount Percentage (0% - 100%)
const validateDiscountPercent = (discountPercent) => {
  if (discountPercent === '' || discountPercent === null || discountPercent === undefined) {
    return ''
  }
  const pct = Number(discountPercent)
  if (!Number.isFinite(pct)) {
    return 'Discount percentage must be a valid number.'
  }
  if (pct < 0) {
    return 'Discount percentage cannot be less than 0%.'
  }
  if (pct > 100) {
    return 'Discount percentage cannot exceed 100%.'
  }
  return ''
}

// Validation helper for Stock Quantity
export const validateStock = (stock) => {
  if (stock === '' || stock === null || stock === undefined) {
    return 'Stock Quantity is required.'
  }
  const s = Number(stock)
  if (isNaN(s) || !Number.isInteger(s)) {
    return 'Stock must be a whole number.'
  }
  if (s < 0) {
    return 'Stock cannot be negative.'
  }
  if (s > 1000000) {
    return 'Stock quantity cannot exceed 1,000,000 units.'
  }
  return ''
}

// Validation helper for Category
export const validateCategory = (category) => {
  if (!category || !category.toString().trim()) {
    return 'Please select a Category.'
  }
  return ''
}

// Validation helper for Parent Category
export const validateParentCategory = (parentCategoryId) => {
  if (!parentCategoryId || !parentCategoryId.toString().trim()) {
    return 'Please select a Parent Category.'
  }
  return ''
}

// Validation helper for Subcategory
export const validateSubCategory = (subCategoryId) => {
  if (!subCategoryId || !subCategoryId.toString().trim()) {
    return 'Please select a Subcategory.'
  }
  return ''
}

const INITIAL_RATING_OPTIONS = ['1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5']

const RETURN_POLICY_OPTIONS = [
  '3 Days',
  '5 Days',
  '7 Days',
  '10 Days',
  '15 Days',
  '30 Days',
  'No Return',
  'Non-Returnable',
]

export const normalizeInitialRating = (val) => {
  if (val === '' || val === null || val === undefined) return ''
  const num = Number(val)
  if (!Number.isFinite(num)) return ''
  const matched = INITIAL_RATING_OPTIONS.find(opt => Number(opt) === num)
  return matched || ''
}

// Validation helper for Initial Rating
export const validateInitialRating = (rating) => {
  if (rating === '' || rating === null || rating === undefined) {
    return 'Initial Rating is required.'
  }
  const num = Number(rating)
  if (!Number.isFinite(num) || !INITIAL_RATING_OPTIONS.some(opt => Number(opt) === num)) {
    return 'Please select a valid Initial Rating between 1 and 5.'
  }
  return ''
}

const extractRefId = (val) => {
  if (!val) return ''
  if (typeof val === 'object') return String(val._id || val.id || '')
  return String(val)
}

const extractTaxonomyList = (res, primaryKey) => {
  if (Array.isArray(res)) return res
  const candidates = [
    res?.[primaryKey],
    res?.data?.[primaryKey],
    res?.message?.[primaryKey],
    res?.subcategories,
    res?.subCategories,
    res?.parentCategories,
    res?.data?.subcategories,
    res?.data?.subCategories,
    res?.data?.parentCategories,
    res?.data?.items,
    res?.data?.results,
    res?.data?.data,
    res?.data,
    res?.message?.data?.[primaryKey],
    res?.message?.data?.items,
    res?.message?.data,
    res?.message?.items,
    res?.message
  ]
  return candidates.find(Array.isArray) || []
}

// Validation helper for Tags
export const validateTags = (tag) => {
  if (!tag || !tag.toString().trim()) {
    return ''
  }
  const trimmed = tag.toString().trim()
  if (trimmed.length > 150) {
    return 'Tags cannot exceed 150 characters.'
  }
  if (!/^[a-zA-Z0-9\s,.\-]+$/.test(trimmed)) {
    return 'Tags can only contain letters, numbers, spaces, and commas.'
  }
  if (trimmed.endsWith(',')) {
    return 'Please remove trailing comma in tags.'
  }
  return ''
}

// Helpers for rich text Product Description (DOMPurify HTML sanitization, text extraction & normalization)
export const stripRichTextHtml = (html) => stripHtmlToText(html)

export const normalizeRichTextForSave = (html) => sanitizeProductDescriptionHtml(html)

export const sanitizeDescriptionHtml = (html) => sanitizeProductDescriptionHtml(html)

// Validation helper for Description
export const validateDescription = (desc) => {
  const plainText = stripRichTextHtml(desc)
  if (!plainText) {
    return ''
  }
  if (plainText.length > 5000) {
    return 'Description cannot exceed 5000 characters.'
  }
  if (plainText.length < 5) {
    return 'Description must be at least 5 characters long if provided.'
  }
  if (!/[a-zA-Z0-9]/.test(plainText)) {
    return 'Description must contain descriptive words.'
  }
  return ''
}

// Helper to normalize and unify category names across singular/plural variations (e.g. "Electronic Items" vs "Electronics Items", "Fashion" vs "Fashions", "Furnitures" vs "Furniture")
export const normalizeCategoryName = (name) => {
  if (!name) return ''
  const trimmed = name.toString().trim()
  const lower = trimmed.toLowerCase().replace(/\s+/g, ' ')

  if (lower === 'electronic items' || lower === 'electronics items' || lower === 'electronic item' || lower === 'electronics item') {
    return 'Electronics Items'
  }
  if (lower === 'fashion' || lower === 'fashions') {
    return 'Fashion'
  }
  if (lower === 'furniture' || lower === 'furnitures') {
    return 'Furniture'
  }
  if (lower === 'mobile' || lower === 'mobiles') {
    return 'Mobiles'
  }
  return trimmed
}

export const getCanonicalCategoryKey = (catName) => {
  if (!catName) return ''
  let cleaned = catName.toString().trim().toLowerCase().replace(/\s+/g, ' ')

  if (cleaned === 'electronic items' || cleaned === 'electronics items' || cleaned === 'electronic item' || cleaned === 'electronics item') {
    return 'electronics items'
  }
  if (cleaned === 'fashion' || cleaned === 'fashions') {
    return 'fashion'
  }
  if (cleaned === 'furniture' || cleaned === 'furnitures') {
    return 'furniture'
  }
  if (cleaned === 'mobile' || cleaned === 'mobiles') {
    return 'mobiles'
  }
  if (cleaned.endsWith('s') && !cleaned.endsWith('ss') && cleaned.length > 4) {
    return cleaned.slice(0, -1)
  }
  return cleaned
}

const getProductPricingSummary = (product) => {
  const actualRaw = product?.price ?? product?.actualPrice ?? product?.mrp ?? product?.regularPrice ?? ''
  const actualNum = actualRaw !== '' && actualRaw !== null && actualRaw !== undefined ? Number(actualRaw) : Number.NaN
  const hasActual = Number.isFinite(actualNum) && actualNum >= 0

  const discPriceRaw = product?.discountPrice ?? product?.discountedPrice ?? product?.sellingPrice ?? null
  const discPriceNum = discPriceRaw !== '' && discPriceRaw !== null && discPriceRaw !== undefined ? Number(discPriceRaw) : Number.NaN
  const discPctRaw = product?.discountPercent ?? product?.discount ?? null
  const discPctNum = discPctRaw !== '' && discPctRaw !== null && discPctRaw !== undefined ? Number(discPctRaw) : Number.NaN

  let discountPercent = 0
  let discountPrice = hasActual ? actualNum : Number.NaN

  if (hasActual && Number.isFinite(discPriceNum) && discPriceNum >= 0 && discPriceNum <= actualNum) {
    discountPrice = discPriceNum
    discountPercent = Number.isFinite(discPctNum) && discPctNum >= 0
      ? Math.round(discPctNum)
      : (actualNum > 0 ? Math.round(((actualNum - discPriceNum) / actualNum) * 100) : 0)
  } else if (hasActual && Number.isFinite(discPctNum) && discPctNum > 0) {
    discountPercent = Math.round(discPctNum)
    discountPrice = Math.round(actualNum * (1 - discountPercent / 100))
  }

  return {
    hasActual,
    actualPrice: hasActual ? actualNum : null,
    discountPercent,
    discountPrice: Number.isFinite(discountPrice) ? discountPrice : null
  }
}

const getProductTimestamp = (product) => {
  const rawDate = product?.createdAt || product?.updatedAt || product?.joinedOn
  if (rawDate) {
    const parsed = new Date(rawDate).getTime()
    if (!Number.isNaN(parsed)) return parsed
  }
  const oid = String(product?._id || product?.id || '')
  if (/^[0-9a-fA-F]{24}$/.test(oid)) {
    return parseInt(oid.slice(0, 8), 16) * 1000
  }
  return 0
}

function ProductManagement() {
  const [productsList, setProductsList] = useState([])
  const [summary, setSummary] = useState(null)
  const [unfilteredProductStats, setUnfilteredProductStats] = useState(null)
  const [totalCategoryCount, setTotalCategoryCount] = useState(null)
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState(null)
  const [paginationData, setPaginationData] = useState({
    currentPage: 1,
    totalPages: 0,
    totalProducts: 0,
    limit: 10
  })
  const productsRequestRef = useRef(0)
  const productStatsRequestRef = useRef(0)
  const productViewRequestRef = useRef(0)
  const parentFetchSeqRef = useRef(0)
  const subFetchSeqRef = useRef(0)
  const productEditRequestRef = useRef(0)
  const variantDirtyRef = useRef(false)
  const [subcategoriesById, setSubcategoriesById] = useState({})
  const subcategoriesByIdRef = useRef({})

  const resolveProductSubCategoryName = useCallback((product, extraMap = {}) => {
    if (!product || typeof product !== 'object') return ''
    const objCandidates = [product.subCategoryId, product.subcategoryId, product.subCategory, product.subcategory]
    for (const candidate of objCandidates) {
      if (candidate && typeof candidate === 'object') {
        const nestedName = String(
          candidate.name || candidate.subcategoryName || candidate.title || candidate.categoryName || ''
        ).trim()
        if (nestedName) return nestedName
      }
    }
    const directName = String(
      product.subCategoryName || product.subcategoryName || product.subcatName || ''
    ).trim()
    if (directName) return directName

    for (const candidate of objCandidates) {
      const refId = extractRefId(candidate)
      if (refId) {
        const mapped = extraMap[refId] || subcategoriesById[refId] || subcategoriesByIdRef.current[refId]
        if (mapped) return mapped
      }
      if (typeof candidate === 'string') {
        const trimmed = candidate.trim()
        if (trimmed && !isMongoObjectId(trimmed)) {
          return trimmed
        }
      }
    }
    return ''
  }, [subcategoriesById])

  // Helper to get backend base URL for relative image paths
  // Helper to get backend base URL for relative image paths
  const getBackendBaseUrl = () => {
    const apiBase = import.meta.env.VITE_API_BASE_URL || 'https://e-commerce-backend-1-we80.onrender.com/api'
    return apiBase.replace(/\/api\/?$/, '')
  }

  // Helper to detect decommissioned/ephemeral/dead URLs that throw 404 in browser console
  const isDeadOrInaccessibleUrl = (url) => {
    if (!url || typeof url !== 'string') return true
    const s = url.trim().toLowerCase()
    if (!s || s === 'undefined' || s === 'null' || s === '[object object]' || s === 'n/a') return true
    if (s.includes('via.placeholder.com')) return true
    
    // Decommissioned Render backend instance (100% returns no-server / 404):
    if (s.includes('ws02.onrender.com')) return true
    
    // Local dev URLs:
    if (s.includes('localhost:') || s.includes('127.0.0.1:')) return true
    
    // Render ephemeral local disk uploads that do not exist:
    if ((s.includes('onrender.com/uploads/') || s.startsWith('/uploads/') || s.startsWith('uploads/')) &&
        !s.includes('aces3.ai') && !s.includes('s3') && !s.includes('cloudinary')) {
      return true
    }
    
    return false
  }

  // Smart contextual fallback image generator based on product name / category
  const getProductFallbackImage = (item) => {
    const name = (item?.productName || item?.name || '').toLowerCase()
    const cat = (item?.category || item?.categoryId?.name || '').toLowerCase()

    if (name.includes('chair') || cat.includes('furniture') || name.includes('sofa') || name.includes('table') || name.includes('bed') || name.includes('wood')) {
      return 'https://images.unsplash.com/photo-1592078615290-033ee584e267?auto=format&fit=crop&q=80&w=350&h=350' // Modern wooden chair
    }
    if (name.includes('t-shirt') || name.includes('tshirt') || name.includes('mens tshirt') || name.includes('shirt') || name.includes('top') || name.includes('polo')) {
      return 'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&q=80&w=350&h=350' // Classic black t-shirt
    }
    if (name.includes('jhan') || name.includes('player') || name.includes('audio') || name.includes('music') || name.includes('speaker') || name.includes('sound')) {
      return 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&q=80&w=350&h=350' // Audio player / music
    }
    if (name.includes('dress') || name.includes('gown') || name.includes('kurti') || name.includes('saree') || name.includes('skirt')) {
      return 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&q=80&w=350&h=350' // Summer dress
    }
    if (name.includes('laptop') || name.includes('macbook') || name.includes('computer') || name.includes('dell') || name.includes('thinkpad')) {
      return 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&q=80&w=350&h=350' // Laptop
    }
    if (name.includes('phone') || name.includes('iphone') || name.includes('mobile') || name.includes('samsung') || name.includes('apple') || name.includes('smartphone')) {
      return 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&q=80&w=350&h=350' // Smartphone
    }
    if (name.includes('watch') || cat.includes('watch')) {
      return 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&q=80&w=350&h=350' // Watch
    }
    if (name.includes('shoe') || name.includes('sneaker') || cat.includes('footwear') || name.includes('boot')) {
      return 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&q=80&w=350&h=350' // Sneaker
    }
    if (name.includes('camera') || name.includes('dslr') || name.includes('sony') || name.includes('nikon') || name.includes('canon')) {
      return 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&q=80&w=350&h=350' // Camera
    }
    if (name.includes('headphone') || name.includes('earphone') || name.includes('airpod')) {
      return 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&q=80&w=350&h=350' // Headphones
    }
    if (name.includes('lamp') || name.includes('light') || name.includes('lighting')) {
      return 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&q=80&w=350&h=350' // Lamp
    }
    if (name.includes('jewel') || name.includes('necklace') || name.includes('ring') || name.includes('gold')) {
      return 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&q=80&w=350&h=350' // Necklace
    }
    if (name.includes('bag') || name.includes('leather') || name.includes('backpack') || name.includes('handbag')) {
      return 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&q=80&w=350&h=350' // Leather bag
    }
    if (cat.includes('cloth') || cat.includes('fashion')) {
      return 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=350&h=350'
    }
    if (cat.includes('electronics')) {
      return 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&q=80&w=350&h=350'
    }
    return 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&q=80&w=350&h=350'
  }

  // Helper to convert relative image paths like /uploads/... to full URL with safety checks
  const getFullImageUrl = (imgUrl, contextItem = null) => {
    if (!imgUrl || typeof imgUrl !== 'string') {
      return contextItem ? getProductFallbackImage(contextItem) : ''
    }
    const clean = imgUrl.trim()
    if (isDeadOrInaccessibleUrl(clean)) {
      return contextItem ? getProductFallbackImage(contextItem) : ''
    }
    if (clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:') || clean.startsWith('blob:')) {
      return clean
    }
    const backendBase = getBackendBaseUrl()
    const cleanPath = clean.startsWith('/') ? clean : `/${clean}`
    return `${backendBase}${cleanPath}`
  }

  // Get complete gallery with distinct corresponding images for each thumbnail & slide
  const getContextualProductGallery = (product) => {
    if (!product) return ['https://via.placeholder.com/350']
    const smartFallback = getProductFallbackImage(product)

    let rawList = []
    if (Array.isArray(product?.images) && product.images.length > 0) {
      rawList = product.images
    } else if (product?.image) {
      rawList = [product.image]
    }

    const cleanList = rawList
      .map(img => (typeof img === 'string' ? img : (img?.url || '')))
      .filter(img => typeof img === 'string' && img.trim().length > 0 && !isDeadOrInaccessibleUrl(img))
      .map(img => getFullImageUrl(img, product))
      .filter(Boolean)

    // If product has valid image(s), return them
    if (cleanList.length > 0) {
      return cleanList
    }

    return smartFallback ? [smartFallback] : ['https://via.placeholder.com/350']
  }

  // Format single product response object
  const formatProductItem = (product, index = 0, currentPage = 1, pageLimit = 10) => {
    if (!product || typeof product !== 'object') return null

    const joinedOnValue = product.joinedOn || product.createdAt
    const rawStockVal = product.stock ?? product.quantity ?? product.stockQuantity ?? product.countInStock
    const stockNum = rawStockVal !== undefined && rawStockVal !== null && rawStockVal !== '' ? Number(rawStockVal) : Number.NaN
    let status = String(product.status || '').toLowerCase().replace(/_/g, '-')
    if (!status) {
      status = product.isActive === false ? 'inactive' : (!Number.isNaN(stockNum) && stockNum === 0 ? 'out-of-stock' : 'active')
    } else if (status === 'active' && !Number.isNaN(stockNum) && stockNum === 0) {
      status = 'out-of-stock'
    }

    const categoryObj = typeof product.categoryId === 'object' && product.categoryId !== null
      ? product.categoryId
      : (typeof product.category === 'object' && product.category !== null ? product.category : null)
    const resolvedCatId = categoryObj?._id || categoryObj?.id || (typeof product.categoryId === 'string' ? product.categoryId : '')
    const resolvedParentCategoryId = extractRefId(product.parentCategoryId || product.parentCategory)
    const resolvedParentCategoryName =
      (typeof product.parentCategoryId === 'object' && product.parentCategoryId !== null ? product.parentCategoryId.name || product.parentCategoryId.categoryName : '') ||
      (typeof product.parentCategory === 'object' && product.parentCategory !== null ? product.parentCategory.name || product.parentCategory.categoryName : '') ||
      product.parentCategoryName ||
      ''
    const resolvedSubCategoryId = extractRefId(product.subCategoryId || product.subcategoryId || product.subCategory || product.subcategory)
    const resolvedSubCategoryName =
      (typeof product.subCategoryId === 'object' && product.subCategoryId !== null ? product.subCategoryId.name || product.subCategoryId.subcategoryName || product.subCategoryId.title : '') ||
      (typeof product.subcategoryId === 'object' && product.subcategoryId !== null ? product.subcategoryId.name || product.subcategoryId.subcategoryName || product.subcategoryId.title : '') ||
      (typeof product.subCategory === 'object' && product.subCategory !== null ? product.subCategory.name || product.subCategory.subcategoryName || product.subCategory.title : '') ||
      (typeof product.subcategory === 'object' && product.subcategory !== null ? product.subcategory.name || product.subcategory.subcategoryName || product.subcategory.title : '') ||
      product.subCategoryName ||
      product.subcategoryName ||
      product.subcatName ||
      (resolvedSubCategoryId ? subcategoriesByIdRef.current[resolvedSubCategoryId] : '') ||
      (typeof product.subCategory === 'string' && !isMongoObjectId(product.subCategory.trim()) ? product.subCategory.trim() : '') ||
      (typeof product.subcategory === 'string' && !isMongoObjectId(product.subcategory.trim()) ? product.subcategory.trim() : '') ||
      ''
    const categoryName =
      categoryObj?.name ||
      categoryObj?.categoryName ||
      (typeof product.category === 'string' ? product.category : '') ||
      product.categoryName ||
      ''
    const vendorObj = typeof product.vendorId === 'object' && product.vendorId !== null
      ? product.vendorId
      : (typeof product.vendor === 'object' && product.vendor !== null ? product.vendor : null)
    const vendorName =
      vendorObj?.storeName ||
      vendorObj?.shopName ||
      vendorObj?.fullName ||
      vendorObj?.name ||
      product.vendorName ||
      (typeof product.vendor === 'string' ? product.vendor : '') ||
      ''
    const productTitle = product.productName || product.name || product.title || ''
    const brandName = product.brandName || product.brand || ''
    const productImages = Array.isArray(product.images) ? product.images : []
    const firstImage = productImages[0]
    const imageFromArr = typeof firstImage === 'string'
      ? firstImage
      : (typeof firstImage?.url === 'string' ? firstImage.url : '')
    const directImage = imageFromArr || (typeof product.image === 'string' ? product.image : '') || (typeof product.imageUrl === 'string' ? product.imageUrl : '') || (typeof product.thumbnail === 'string' ? product.thumbnail : '')
    const fallbackImage = getProductFallbackImage({
      productName: productTitle,
      category: categoryName
    })

    return {
      ...product,
      id: product._id || product.id,
      _id: product._id || product.id,
      serialNumber: (currentPage - 1) * pageLimit + index + 1,
      name: productTitle,
      productName: productTitle,
      brand: brandName,
      brandName,
      price: product.basePrice ?? product.price ?? product.actualPrice ?? product.mrp ?? product.regularPrice ?? '',
      basePrice: product.basePrice ?? product.price ?? '',
      discountPrice: product.discountPrice ?? product.discountedPrice ?? product.sellingPrice ?? null,
      discountPercent: product.discountPercent ?? product.discount ?? null,
      stock: rawStockVal ?? '',
      createdAt: product.createdAt || product.updatedAt || null,
      sku: product.sku || product.productSku || product.code || '',
      color: product.color || product.colour || '',
      category: categoryName,
      categoryName,
      categoryRefId: resolvedCatId,
      parentCategoryId: resolvedParentCategoryId,
      parentCategoryName: resolvedParentCategoryName,
      subCategoryId: resolvedSubCategoryId,
      subCategoryName: resolvedSubCategoryName,
      vendor: vendorName,
      vendorName,
      status,
      apiStatus: product.status,
      approvalStatus: String(product.approvalStatus || product.adminApprovalStatus || '').trim().toUpperCase(),
      tag: Array.isArray(product.tags) ? product.tags.join(', ') : (product.tag || ''),
      returnPolicy: product.returnPolicy || '',
      deliveryTime: product.deliveryTime || product.estimatedDelivery || '',
      initialRating: normalizeInitialRating(product.initialRating) !== '' ? Number(normalizeInitialRating(product.initialRating)) : (product.initialRating ?? null),
      desc: product.description || product.desc || product.details || '',
      image: directImage || fallbackImage,
      images: productImages.length > 0 ? productImages : (directImage ? [directImage] : [fallbackImage]),
      joinedOn: joinedOnValue
        ? new Date(joinedOnValue).toLocaleDateString('en-US', { day: '2-digit', month: 'long', year: 'numeric' })
        : '',
      sales: product.sales ?? product.totalSales ?? 0,
      hasVariants: Boolean(product.hasVariants ?? product.hasSizeVariants ?? product.hasColorVariants ?? product.variantConfig?.enableSize ?? product.variantConfig?.enableColor ?? (Array.isArray(product.variants) && product.variants.length > 0)),
      enableSize: Boolean(product.hasSizeVariants ?? product.enableSize ?? product.variantConfig?.enableSize ?? (Array.isArray(product.sizes) && product.sizes.length > 0)),
      enableColor: Boolean(product.hasColorVariants ?? product.enableColor ?? product.variantConfig?.enableColor ?? (Array.isArray(product.colors) && product.colors.length > 0)),
      hasSizeVariants: Boolean(product.hasSizeVariants ?? product.enableSize ?? product.variantConfig?.enableSize ?? (Array.isArray(product.sizes) && product.sizes.length > 0)),
      hasColorVariants: Boolean(product.hasColorVariants ?? product.enableColor ?? product.variantConfig?.enableColor ?? (Array.isArray(product.colors) && product.colors.length > 0)),
      sizes: Array.isArray(product.sizes) ? product.sizes : [],
      sizeOptions: Array.isArray(product.sizeOptions) ? product.sizeOptions : [],
      colors: Array.isArray(product.colors) ? product.colors : [],
      colorOptions: Array.isArray(product.colorOptions) ? product.colorOptions : [],
      variants: Array.isArray(product.variants) ? product.variants : [],
      variantConfig: product.variantConfig || null,
      checked: false
    }
  }

  // Backend categories live state
  const [backendCategories, setBackendCategories] = useState([])
  const [parentCategories, setParentCategories] = useState([])
  const [subcategories, setSubcategories] = useState([])
  const [parentCategoriesLoading, setParentCategoriesLoading] = useState(false)
  const [subcategoriesLoading, setSubcategoriesLoading] = useState(false)
  const [taxonomyError, setTaxonomyError] = useState('')

  const fetchParentCategoriesForMain = useCallback(async (mainCategoryId) => {
    const seq = ++parentFetchSeqRef.current
    if (!mainCategoryId || !/^[0-9a-fA-F]{24}$/.test(String(mainCategoryId))) {
      setParentCategories([])
      setSubcategories([])
      setParentCategoriesLoading(false)
      return []
    }

    setParentCategoriesLoading(true)
    setTaxonomyError('')
    try {
      const res = await getSuperAdminParentCategories(mainCategoryId, { page: 1, limit: 200 })
      if (seq !== parentFetchSeqRef.current) return []
      const list = extractTaxonomyList(res, 'parentCategories')
        .filter(item => item && item.isDeleted !== true && (item._id || item.id))
      setParentCategories(list)
      return list
    } catch (err) {
      if (seq !== parentFetchSeqRef.current) return []
      console.warn('Could not fetch parent categories for main category:', err)
      setParentCategories([])
      setTaxonomyError(err?.response?.data?.message || err?.message || 'Failed to load parent categories.')
      return []
    } finally {
      if (seq === parentFetchSeqRef.current) {
        setParentCategoriesLoading(false)
      }
    }
  }, [])

  const fetchSubcategoriesForParent = useCallback(async (parentCategoryId, mainCategoryId = '') => {
    const seq = ++subFetchSeqRef.current
    if (!parentCategoryId || !/^[0-9a-fA-F]{24}$/.test(String(parentCategoryId))) {
      setSubcategories([])
      setSubcategoriesLoading(false)
      return []
    }

    setSubcategoriesLoading(true)
    setTaxonomyError('')
    try {
      let list = []
      try {
        const res = await getSuperAdminParentCategorySubcategories(parentCategoryId, { page: 1, limit: 200 })
        list = extractTaxonomyList(res, 'subcategories')
      } catch (err) {
        if (err?.response?.status === 404 && mainCategoryId && /^[0-9a-fA-F]{24}$/.test(String(mainCategoryId))) {
          const fallbackRes = await getSuperAdminMainCategorySubcategories(mainCategoryId, { page: 1, limit: 200 })
          list = extractTaxonomyList(fallbackRes, 'subcategories')
        } else {
          throw err
        }
      }

      if (seq !== subFetchSeqRef.current) return []

      const filtered = list.filter(item => {
        if (!item || item.isDeleted === true || !(item._id || item.id)) return false
        const itemParentId = extractRefId(item.parentCategoryId || item.parentCategory)
        return !itemParentId || itemParentId === String(parentCategoryId)
      })
      setSubcategories(filtered)
      return filtered
    } catch (err) {
      if (seq !== subFetchSeqRef.current) return []
      console.warn('Could not fetch subcategories for parent category:', err)
      setSubcategories([])
      setTaxonomyError(err?.response?.data?.message || err?.message || 'Failed to load subcategories.')
      return []
    } finally {
      if (seq === subFetchSeqRef.current) {
        setSubcategoriesLoading(false)
      }
    }
  }, [])

  // Fetch all categories from backend API
  const fetchCategories = async () => {
    try {
      const res = await getAllCategories({ page: 1, limit: 1000 })
      let cats = []
      let categoriesFound = false
      if (res?.message && typeof res.message === 'object') {
        if (Array.isArray(res.message.categories)) {
          cats = res.message.categories
          categoriesFound = true
        } else if (Array.isArray(res.message.data)) {
          cats = res.message.data
          categoriesFound = true
        } else if (Array.isArray(res.message)) {
          cats = res.message
          categoriesFound = true
        }
      }
      if (res?.data && typeof res.data === 'object') {
        if (Array.isArray(res.data.categories)) {
          cats = res.data.categories
          categoriesFound = true
        } else if (Array.isArray(res.data.data)) {
          cats = res.data.data
          categoriesFound = true
        } else if (Array.isArray(res.data)) {
          cats = res.data
          categoriesFound = true
        }
      }
      if (Array.isArray(res?.categories)) {
        cats = res.categories
        categoriesFound = true
      }

      if (!categoriesFound) {
        throw new Error('The Categories API returned an unexpected response.')
      }
      setBackendCategories(cats)
      const pagination = res?.data?.pagination || res?.message?.pagination || res?.pagination
      const rawTotal = pagination?.totalCategories
      const total = Number(rawTotal)
      if (rawTotal !== null && rawTotal !== undefined && rawTotal !== '' && Number.isFinite(total) && total >= 0) {
        setTotalCategoryCount(total)
      } else {
        setTotalCategoryCount(pagination ? null : cats.length)
      }
    } catch (err) {
      console.warn('Could not fetch backend categories for ProductManagement:', err)
      setTotalCategoryCount(null)
    }
  }

  const fetchAllSubcategoriesLookup = useCallback(async () => {
    try {
      const firstRes = await getSuperAdminSubcategories({ page: 1, limit: 100 })
      const firstList = extractTaxonomyList(firstRes, 'subcategories')
      const pagination = firstRes?.pagination || firstRes?.data?.pagination || firstRes?.message?.pagination
      const totalPages = Math.max(1, Number(pagination?.totalPages ?? pagination?.pages) || 1)
      let allSubs = [...firstList]
      if (totalPages > 1) {
        const rest = await Promise.allSettled(
          Array.from({ length: Math.min(totalPages, 25) - 1 }, (_, i) =>
            getSuperAdminSubcategories({ page: i + 2, limit: Number(pagination?.limit) || 100 })
          )
        )
        rest.forEach((r) => {
          if (r.status === 'fulfilled') {
            allSubs.push(...extractTaxonomyList(r.value, 'subcategories'))
          }
        })
      }
      const nextMap = {}
      allSubs.forEach((sc) => {
        if (!sc || typeof sc !== 'object') return
        const scId = extractRefId(sc)
        const scName = String(sc.name || sc.subcategoryName || sc.title || '').trim()
        if (scId && scName) nextMap[scId] = scName
      })
      subcategoriesByIdRef.current = nextMap
      setSubcategoriesById(nextMap)
    } catch (err) {
      console.warn('Could not load global subcategories lookup for ProductManagement:', err)
    }
  }, [])

  // Initial fetch on mount
  useEffect(() => {
    fetchCategories()
    fetchAllSubcategoriesLookup()

    const handleCatsUpdated = () => {
      fetchCategories()
      fetchAllSubcategoriesLookup()
    }
    window.addEventListener('zyvora_categories_updated', handleCatsUpdated)
    return () => {
      window.removeEventListener('zyvora_categories_updated', handleCatsUpdated)
    }
  }, [fetchAllSubcategoriesLookup])



  // Navigation and overlay states
  const [isAdding, setIsAdding] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [deletingProductId, setDeletingProductId] = useState(null)
  const [rejectingProduct, setRejectingProduct] = useState(null)
  const [rejectionError, setRejectionError] = useState('')
  const [approvalLoadingId, setApprovalLoadingId] = useState(null)
  const [viewedProduct, setViewedProduct] = useState(null) // customer in details profile view
  const [activeSlideIndex, setActiveSlideIndex] = useState(0) // image slider index
  const [isLightboxOpen, setIsLightboxOpen] = useState(false) // full-screen enlarged image modal
  const [zoomLevel, setZoomLevel] = useState(1) // lightbox zoom level
  const [productDetailsLoading, setProductDetailsLoading] = useState(false)
  const [productDetailsError, setProductDetailsError] = useState(null)
  const [statusUpdatingId, setStatusUpdatingId] = useState(null)
  const [approvalUpdatingId, setApprovalUpdatingId] = useState(null)
  const [rejectionTarget, setRejectionTarget] = useState(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [toastMessage, setToastMessage] = useState(null)

  // Customer Reviews & Ratings state for View Details page
  const [productReviews, setProductReviews] = useState([])
  const [reviewFilterRating, setReviewFilterRating] = useState('all')
  const [reviewSortBy, setReviewSortBy] = useState('recent')
  const [isAddingReview, setIsAddingReview] = useState(false)
  const [newReviewForm, setNewReviewForm] = useState({
    userName: '',
    rating: 5,
    title: '',
    comment: '',
    verified: true,
  })
  const [reviewFormError, setReviewFormError] = useState('')
  const [helpfulVotedSet, setHelpfulVotedSet] = useState(new Set())

  // Keyboard navigation for full-screen lightbox
  useEffect(() => {
    if (!isLightboxOpen) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsLightboxOpen(false)
        setZoomLevel(1)
      } else if (e.key === 'ArrowLeft') {
        setActiveSlideIndex(prev => (prev === 0 ? 2 : prev - 1))
      } else if (e.key === 'ArrowRight') {
        setActiveSlideIndex(prev => (prev >= 2 ? 0 : prev + 1))
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isLightboxOpen])

  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type })
    setTimeout(() => {
      setToastMessage(prev => (prev?.text === text ? null : prev))
    }, 4000)
  }

  const handleProductApproval = async (product, action, reason = '') => {
    const productId = product._id || product.id
    if (!productId) return
    setApprovalUpdatingId(productId)
    try {
      const actionRequest = {
        approved: approveProduct,
        rejected: rejectProduct
      }[action]
      if (!actionRequest) throw new Error('Unsupported product review status.')
      const result = action === 'rejected'
        ? await actionRequest(productId, reason)
        : await actionRequest(productId)
      const approvalStatus = action.toUpperCase()
      setProductsList(prev => prev.map(item =>
        String(item._id || item.id) === String(productId) ? { ...item, approvalStatus } : item
      ))
      showToast(result?.message || `Product ${action} successfully.`, 'success')
      await fetchProducts()
      await fetchUnfilteredProductStats()
      return true
    } catch (err) {
      console.error(`Failed to set product review status to ${action}:`, err)
      showToast(err?.response?.data?.message || err?.message || `Failed to set product status to ${action}.`, 'error')
      return false
    } finally {
      setApprovalUpdatingId(null)
    }
  }

  const handleRejectSubmit = async (event) => {
    event.preventDefault()
    const reason = rejectionReason.trim()
    if (!reason || !rejectionTarget) return

    const rejected = await handleProductApproval(rejectionTarget, 'rejected', reason)
    if (rejected) {
      setRejectionTarget(null)
      setRejectionReason('')
    }
  }

  const renderToast = () => {
    if (!toastMessage) return null
    return (
      <div className={`product-toast-banner ${toastMessage.type}`}>
        {toastMessage.type === 'success' ? (
          <CheckCircle2 style={{ width: '18px', height: '18px', flexShrink: 0 }} />
        ) : (
          <AlertCircle style={{ width: '18px', height: '18px', flexShrink: 0 }} />
        )}
        <span>{toastMessage.text}</span>
        <button
          type="button"
          onClick={() => setToastMessage(null)}
          style={{
            background: 'none',
            border: 'none',
            color: 'inherit',
            cursor: 'pointer',
            padding: 0,
            marginLeft: '8px',
            display: 'flex',
            alignItems: 'center'
          }}
          aria-label="Close notification"
        >
          <X style={{ width: '14px', height: '14px' }} />
        </button>
      </div>
    )
  }

  const handleApproveProduct = async (product) => {
    const productId = product?._id
    if (!productId) {
      showToast('Product ID is unavailable.', 'error')
      return
    }

    try {
      requireSuperAdminSession()
      setApprovalLoadingId(productId)
      await approveProduct(productId)
      showToast('Product approved successfully.', 'success')
      await fetchProducts(currentPage)
      await fetchUnfilteredProductStats()
    } catch (err) {
      console.error('Failed to approve product:', err)
      showToast(err?.response?.data?.message || err?.message || 'Failed to approve product.', 'error')
    } finally {
      setApprovalLoadingId(null)
    }
  }

  const handleRejectProduct = async () => {
    const reason = rejectionReason.trim()
    if (!reason) {
      setRejectionError('Rejection reason is required.')
      return
    }

    const productId = rejectingProduct?._id
    if (!productId) {
      setRejectionError('Product ID is unavailable.')
      return
    }

    try {
      requireSuperAdminSession()
      setApprovalLoadingId(productId)
      await rejectProduct(productId, reason)
      setRejectingProduct(null)
      setRejectionReason('')
      setRejectionError('')
      showToast('Product rejected successfully.', 'success')
      await fetchProducts(currentPage)
      await fetchUnfilteredProductStats()
    } catch (err) {
      console.error('Failed to reject product:', err)
      setRejectionError(err?.response?.data?.message || err?.message || 'Failed to reject product.')
    } finally {
      setApprovalLoadingId(null)
    }
  }

  // Fetch Single Product By ID (/api/superadmin/products/:id)
  const handleViewProduct = async (product) => {
    const viewReqId = ++productViewRequestRef.current
    setViewedProduct(product)
    setActiveSlideIndex(0)
    setProductDetailsError(null)

    const productId = product._id || product.id
    // Initialize reviews immediately for the product
    const initialReviews = getStoredProductReviews(productId, product)
    setProductReviews(initialReviews)
    setReviewFilterRating('all')
    setReviewSortBy('recent')
    setIsAddingReview(false)
    setReviewFormError('')

    if (!productId) {
      setProductDetailsError('Product ID is unavailable.')
      return
    }

    try {
      requireSuperAdminSession()
      setProductDetailsLoading(true)
      const [prodResult, variantsResult] = await Promise.allSettled([
        getProductById(productId),
        isMongoObjectId(String(productId)) ? getProductVariants(productId) : Promise.resolve(null),
      ])
      if (viewReqId !== productViewRequestRef.current) return
      if (prodResult.status === 'rejected') {
        throw prodResult.reason
      }
      const res = prodResult.value
      const container = res?.data || res
      const productObj = container?.product || res?.product || container
      const variantsContainer = variantsResult.status === 'fulfilled'
        ? (variantsResult.value?.data || variantsResult.value)
        : null

      const data = productObj && typeof productObj === 'object'
        ? {
            ...productObj,
            sizes: variantsContainer?.sizes ?? container?.sizes ?? productObj?.sizes ?? [],
            colors: variantsContainer?.colors ?? container?.colors ?? productObj?.colors ?? [],
            variants: variantsContainer?.variants ?? container?.variants ?? productObj?.variants ?? [],
          }
        : null

      if (data && typeof data === 'object') {
        const rawId = data._id || data.id || product.id
        const rawName = data.productName || data.name || data.title || product.name
        const rawBrand = data.brandName || data.brand || product.brand
        const rawDesc = data.description || data.desc || product.desc
        const rawPrice = data.basePrice !== undefined ? data.basePrice : (data.price !== undefined ? data.price : product.price)
        const rawDiscountPrice = data.discountPrice !== undefined ? data.discountPrice : product.discountPrice
        const rawStock = data.stockQuantity !== undefined ? Number(data.stockQuantity) : (data.stock !== undefined ? Number(data.stock) : (data.quantity !== undefined ? Number(data.quantity) : product.stock))
        const rawSku = data.sku || product.sku
        const rawColor = data.color || product.color
        const rawStatus = (data.status || product.status || 'active').toString().toLowerCase() === 'active'
          ? (Number(rawStock) === 0 ? 'out-of-stock' : 'active')
          : (data.status?.toLowerCase().replace(/_/g, '-') || product.status)

        const rawCategory = normalizeCategoryName(
          data.categoryId?.name ||
          data.categoryId?.categoryName ||
          data.category?.name ||
          (typeof data.category === 'string' ? data.category : '') ||
          data.categoryName ||
          product.category ||
          ''
        )
        const rawCategorySlug = data.categoryId?.slug || ''
        const rawParentCategoryId = extractRefId(data.parentCategoryId || data.parentCategory) || product.parentCategoryId || ''
        const rawParentCategoryName =
          (typeof data.parentCategoryId === 'object' && data.parentCategoryId !== null ? data.parentCategoryId.name || data.parentCategoryId.categoryName : '') ||
          (typeof data.parentCategory === 'object' && data.parentCategory !== null ? data.parentCategory.name || data.parentCategory.categoryName : '') ||
          data.parentCategoryName ||
          product.parentCategoryName ||
          ''
        const rawSubCategoryId = extractRefId(data.subCategoryId || data.subcategoryId || data.subCategory || data.subcategory) || product.subCategoryId || ''
        const rawSubCategoryName = resolveProductSubCategoryName(data) || product.subCategoryName || ''

        const rawVendorName =
          data.vendorId?.storeName ||
          data.vendorId?.shopName ||
          data.vendorId?.fullName ||
          data.vendorId?.name ||
          data.vendor?.storeName ||
          data.vendor?.name ||
          (typeof data.vendor === 'string' ? data.vendor : product.vendor)
        const rawVendorEmail = data.vendorId?.email || ''
        const rawVendorPhone = data.vendorId?.mobile || data.vendorId?.phone || ''

        const smartFallback = getProductFallbackImage({ productName: rawName, category: rawCategory })
        const rawImagesList = Array.isArray(data.images) && data.images.length > 0
          ? data.images
          : (data.image ? [data.image] : (product.images || [smartFallback]))

        const formattedImages = rawImagesList.map(img => getFullImageUrl(typeof img === 'string' ? img : img?.url)).filter(Boolean)
        const imagesList = formattedImages.length > 0 ? formattedImages : [smartFallback]

        // Load fresh reviews matching backend data
        const freshReviews = getStoredProductReviews(rawId, { ...data, ...product, category: rawCategory, productName: rawName })
        setProductReviews(freshReviews)

        setViewedProduct(prev => ({
          ...(prev || product),
          id: rawId,
          _id: rawId,
          name: rawName,
          productName: rawName,
          brand: rawBrand,
          brandName: rawBrand,
          desc: rawDesc,
          description: rawDesc,
          price: rawPrice,
          discountPrice: rawDiscountPrice,
          stock: rawStock,
          sales: data.sales ?? data.totalSales ?? product.sales ?? 0,
          sku: rawSku,
          color: rawColor,
          status: rawStatus,
          category: rawCategory,
          categoryName: rawCategory,
          categorySlug: rawCategorySlug,
          parentCategoryId: rawParentCategoryId,
          parentCategoryName: rawParentCategoryName,
          subCategoryId: rawSubCategoryId,
          subCategoryName: rawSubCategoryName,
          subCategoryIdObj: typeof data.subCategoryId === 'object' ? data.subCategoryId : undefined,
          vendor: rawVendorName,
          vendorEmail: rawVendorEmail,
          vendorPhone: rawVendorPhone,
          vendorId: data.vendorId,
          categoryId: data.categoryId,
          deliveryTime: data.deliveryTime || data.estimatedDelivery || product.deliveryTime || '',
          returnPolicy: data.returnPolicy || product.returnPolicy || '',
          initialRating: data.initialRating ?? prev?.initialRating ?? product.initialRating ?? null,
          images: imagesList,
          image: imagesList[0] || product.image,
          hasVariants: Boolean(data.hasVariants ?? data.hasSizeVariants ?? data.hasColorVariants ?? data.variantConfig?.enableSize ?? data.variantConfig?.enableColor ?? (Array.isArray(data.variants) && data.variants.length > 0) ?? product.hasVariants),
          enableSize: Boolean(data.hasSizeVariants ?? data.enableSize ?? data.variantConfig?.enableSize ?? (Array.isArray(data.sizes) && data.sizes.length > 0) ?? product.enableSize),
          enableColor: Boolean(data.hasColorVariants ?? data.enableColor ?? data.variantConfig?.enableColor ?? (Array.isArray(data.colors) && data.colors.length > 0) ?? product.enableColor),
          hasSizeVariants: Boolean(data.hasSizeVariants ?? data.enableSize ?? data.variantConfig?.enableSize ?? (Array.isArray(data.sizes) && data.sizes.length > 0)),
          hasColorVariants: Boolean(data.hasColorVariants ?? data.enableColor ?? data.variantConfig?.enableColor ?? (Array.isArray(data.colors) && data.colors.length > 0)),
          sizes: Array.isArray(data.sizes) ? data.sizes : (product.sizes || []),
          sizeOptions: Array.isArray(data.sizeOptions) ? data.sizeOptions : (product.sizeOptions || []),
          colors: Array.isArray(data.colors) ? data.colors : (product.colors || []),
          colorOptions: Array.isArray(data.colorOptions) ? data.colorOptions : (product.colorOptions || []),
          variants: Array.isArray(data.variants) ? data.variants : (product.variants || []),
          variantConfig: data.variantConfig || product.variantConfig || null,
        }))
      }
    } catch (err) {
      if (viewReqId !== productViewRequestRef.current) return
      console.error('Failed to fetch product by ID:', err)
      setProductDetailsError(err?.response?.data?.message || err?.message || 'Failed to fetch product details')
    } finally {
      if (viewReqId === productViewRequestRef.current) {
        setProductDetailsLoading(false)
      }
    }
  }

  // Filter lists
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [approvalFilter, setApprovalFilter] = useState('all')
  const [sortBy, setSortBy] = useState('newest')
  const [datePreset, setDatePreset] = useState('all')
  const [dateStart, setDateStart] = useState('')
  const [dateEnd, setDateEnd] = useState('')
  const [showDatePopover, setShowDatePopover] = useState(false)
  const dateRangeRef = useRef(null)
  const [sharingProduct, setSharingProduct] = useState(null)
  const [shareCopied, setShareCopied] = useState(false)
  const [statusFilter, setStatusFilter] = useState(() => {
    try {
      const initial = sessionStorage.getItem('products_initial_filter')
      if (initial) {
        sessionStorage.removeItem('products_initial_filter')
        return initial
      }
    } catch { }
    return 'all'
  })

  // Synchronize initial filter from sessionStorage when navigating from Dashboard
  useEffect(() => {
    try {
      const initial = sessionStorage.getItem('products_initial_filter')
      if (initial) {
        sessionStorage.removeItem('products_initial_filter')
        setStatusFilter(initial)
        setCurrentPage(1)
      }
    } catch { }
  }, [])

  useEffect(() => {
    const handleOutsideDateClick = (e) => {
      if (dateRangeRef.current && !dateRangeRef.current.contains(e.target)) {
        setShowDatePopover(false)
      }
    }
    if (showDatePopover) {
      document.addEventListener('mousedown', handleOutsideDateClick)
    }
    return () => document.removeEventListener('mousedown', handleOutsideDateClick)
  }, [showDatePopover])

  const handleProductDatePreset = (preset) => {
    setDatePreset(preset)
    const now = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
    if (preset === 'all') {
      setDateStart('')
      setDateEnd('')
    } else if (preset === 'today') {
      setDateStart(todayStr)
      setDateEnd(todayStr)
    } else if (preset === 'last7') {
      const d7 = new Date()
      d7.setDate(d7.getDate() - 6)
      setDateStart(`${d7.getFullYear()}-${pad(d7.getMonth() + 1)}-${pad(d7.getDate())}`)
      setDateEnd(todayStr)
    } else if (preset === 'thisMonth') {
      setDateStart(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`)
      setDateEnd(todayStr)
    }
    setCurrentPage(1)
  }

  const getProductDateRangeLabel = () => {
    if (datePreset === 'today') return 'Today'
    if (datePreset === 'last7') return 'Last 7 Days'
    if (datePreset === 'thisMonth') return 'This Month'
    if (dateStart && dateEnd) return `${dateStart} - ${dateEnd}`
    if (dateStart) return `From ${dateStart}`
    if (dateEnd) return `Until ${dateEnd}`
    return 'Date Range'
  }

  const isDateRangeActive = Boolean(dateStart || dateEnd || datePreset !== 'all')

  const getShareUrl = (product) => {
    const pid = product?._id || product?.id || ''
    return `${window.location.origin}/product/${encodeURIComponent(String(pid))}`
  }

  const handleOpenShare = (product) => {
    setShareCopied(false)
    setSharingProduct(product)
  }

  const handleCopyShareLink = async (product) => {
    const url = getShareUrl(product)
    try {
      await navigator.clipboard.writeText(url)
      setShareCopied(true)
      showToast('Product link copied to clipboard!', 'success')
      setTimeout(() => setShareCopied(false), 2000)
    } catch {
      showToast('Could not copy link automatically. Copy from the input box.', 'error')
    }
  }

  const handleNativeShare = async (product) => {
    const url = getShareUrl(product)
    const pricing = getProductPricingSummary(product)
    const priceLabel = pricing.discountPrice !== null ? `₹${pricing.discountPrice.toLocaleString('en-IN')}` : ''
    if (navigator.share) {
      try {
        await navigator.share({
          title: product.productName || 'Product',
          text: `${product.productName || 'Check out this product'}${priceLabel ? ` - ${priceLabel}` : ''}`,
          url
        })
      } catch {
        // User dismissed share sheet
      }
    } else {
      handleCopyShareLink(product)
    }
  }

  // Keep the dashboard cache aligned with the API's unfiltered summary.
  useEffect(() => {
    if (!summary) return
    try {
      localStorage.setItem('product_counts_summary', JSON.stringify({
        total: summary.totalProducts,
        active: summary.activeProducts,
        inactive: summary.inactiveProducts,
        outOfStock: summary.outOfStockProducts
      }))
    } catch {}
  }, [summary])

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  const fetchProducts = useCallback(async (requestedPage = currentPage) => {
    const requestId = ++productsRequestRef.current
    try {
      setLoading(true)
      setFetchError(null)
      requireSuperAdminSession()
      const res = await getAllProducts({
        page: requestedPage,
        limit: itemsPerPage,
        search: searchQuery,
        ...(categoryFilter !== 'all' ? { categoryId: categoryFilter } : {}),
        ...(statusFilter !== 'all'
          ? { status: statusFilter === 'out-of-stock' ? 'OUT_OF_STOCK' : statusFilter.toUpperCase() }
          : {}),
        ...(approvalFilter !== 'all' ? { approvalStatus: approvalFilter } : {}),
        ...(sortBy && sortBy !== 'newest' ? { sortBy } : {}),
        ...(dateStart ? { startDate: dateStart } : {}),
        ...(dateEnd ? { endDate: dateEnd } : {})
      })

      const { products: productsData, pagination, summary } = extractProductsResponse(res)
      if (!Array.isArray(productsData)) {
        throw new Error('The Products API returned an unexpected response.')
      }

      if (requestId !== productsRequestRef.current) return

      const responsePage = Number(pagination.currentPage)
      const responseLimit = Number(pagination.limit)
      const currentPageValue = Number.isFinite(responsePage) && responsePage > 0
        ? responsePage
        : requestedPage
      const pageLimitValue = Number.isFinite(responseLimit) && responseLimit > 0
        ? responseLimit
        : itemsPerPage
      setSummary(
        summary && typeof summary === 'object' && !Array.isArray(summary)
          ? summary
          : null
      )
      setProductsList(
        productsData
          .map((item, index) => formatProductItem(item, index, currentPageValue, pageLimitValue))
          .filter(Boolean)
      )
      setPaginationData({
        currentPage: currentPageValue,
        totalPages: Number(pagination.totalPages) || Math.ceil((Number(pagination.totalProducts || pagination.total) || productsData.length) / pageLimitValue) || 1,
        totalProducts: Number(pagination.totalProducts ?? pagination.total) || productsData.length,
        limit: pageLimitValue
      })
    } catch (err) {
      if (requestId !== productsRequestRef.current) return
      console.error('Failed to fetch products:', err)
      const errorMsg = err?.response?.data?.message || err?.message || 'Failed to fetch products.'
      setFetchError(errorMsg)
      setProductsList([])
      setPaginationData({
        currentPage: requestedPage,
        totalPages: 0,
        totalProducts: 0,
        limit: itemsPerPage
      })
    } finally {
      if (requestId === productsRequestRef.current) setLoading(false)
    }
  }, [approvalFilter, categoryFilter, currentPage, dateEnd, dateStart, itemsPerPage, searchQuery, sortBy, statusFilter])

  const fetchUnfilteredProductStats = useCallback(async () => {
    const requestId = ++productStatsRequestRef.current
    try {
      requireSuperAdminSession()
      const limit = 100
      const firstResponse = await getAllProducts({ page: 1, limit })
      const { products: firstProducts, pagination: firstPagination } = extractProductsResponse(firstResponse)
      if (!Array.isArray(firstProducts) || !firstPagination || typeof firstPagination !== 'object') {
        throw new Error('The Products API returned an unexpected response for unfiltered statistics.')
      }
      const rawTotal = firstPagination.totalProducts ?? firstPagination.total ?? firstProducts.length
      const totalProducts = Number(rawTotal)
      const totalPages = Number(firstPagination.totalPages ?? 1)
      if (!Number.isFinite(totalProducts) || totalProducts < 0 || !Number.isFinite(totalPages) || totalPages < 0) {
        throw new Error('The Products API did not return valid unfiltered pagination totals.')
      }

      const allProducts = [...firstProducts]
      for (let page = 2; page <= totalPages; page += 1) {
        const response = await getAllProducts({ page, limit })
        const { products } = extractProductsResponse(response)
        if (!Array.isArray(products)) {
          throw new Error(`The Products API returned an unexpected response for page ${page}.`)
        }
        allProducts.push(...products)
      }

      if (requestId !== productStatsRequestRef.current) return

      const counts = allProducts.reduce((result, product) => {
        const status = String(product?.status || '').trim().toUpperCase()
        if (status === 'ACTIVE') result.activeProducts += 1
        else if (status === 'INACTIVE') result.inactiveProducts += 1
        else if (status === 'OUT_OF_STOCK') result.outOfStockProducts += 1
        return result
      }, {
        activeProducts: 0,
        inactiveProducts: 0,
        outOfStockProducts: 0
      })
      setUnfilteredProductStats({ totalProducts, ...counts })
    } catch (err) {
      if (requestId !== productStatsRequestRef.current) return
      console.error('Failed to fetch unfiltered product statistics:', err)
      setUnfilteredProductStats(null)
    }
  }, [])

  useEffect(() => {
    fetchProducts()
  }, [fetchProducts])

  useEffect(() => {
    fetchUnfilteredProductStats()
  }, [fetchUnfilteredProductStats])

  const categoryFilterOptions = useMemo(() => {
    const seen = new Set()
    return backendCategories
      .map(category => ({
        id: category._id || category.id,
        name: category.name || category.categoryName
      }))
      .filter(category => {
        const key = String(category.id || '')
        if (!key || seen.has(key) || !category.name) return false
        seen.add(key)
        return true
      })
  }, [backendCategories])
  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, categoryFilter, statusFilter, approvalFilter])

  // Form input states
  const [formData, setFormData] = useState({
    name: '',
    brand: '',
    color: '',
    price: '',
    discountPercent: '',
    stock: '',
    sku: '',
    category: '',
    categoryId: '',
    parentCategoryId: '',
    subCategoryId: '',
    desc: '',
    tag: '',
    returnPolicy: '',
    initialRating: '',
    deliveryTime: 'Delivery within 3–5 business days',
    weightKg: '0.5',
    lengthCm: '20',
    breadthCm: '15',
    heightCm: '10',
    isActive: true,
    imagePreviews: [],
    imageFiles: []
  })

  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const [variantState, setVariantState] = useState(createEmptyVariantState)
  const [customSizeInput, setCustomSizeInput] = useState('')
  const [variantError, setVariantError] = useState('')
  const [variantRowErrors, setVariantRowErrors] = useState({})
  const [variantsSyncing, setVariantsSyncing] = useState(false)
  const [variantActionKey, setVariantActionKey] = useState('')
  const [colorActionId, setColorActionId] = useState('')
  const [colorImageErrors, setColorImageErrors] = useState({})
  const [colorPreviewModal, setColorPreviewModal] = useState(null)
  const [colorDragInfo, setColorDragInfo] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({
    image: '',
    name: '',
    brand: '',
    color: '',
    sku: '',
    price: '',
    discountPercent: '',
    stock: '',
    category: '',
    parentCategoryId: '',
    subCategoryId: '',
    tag: '',
    returnPolicy: '',
    initialRating: '',
    desc: ''
  })

  const fileInputRef = useRef(null)

  const variantRows = useMemo(
    () => buildVariantRows(variantState, formData.price, formData.stock, formData.sku),
    [variantState, formData.price, formData.stock, formData.sku]
  )

  const updateVariantState = (updater) => {
    variantDirtyRef.current = true
    setVariantState(updater)
    if (variantError) setVariantError('')
  }

  const handleToggleEnableSize = (checked) => {
    updateVariantState(prev => ({ ...prev, enableSize: checked }))
    setVariantRowErrors({})
  }

  const handleToggleEnableColor = (checked) => {
    updateVariantState(prev => ({
      ...prev,
      enableColor: checked,
      colors: checked && prev.colors.length === 0 ? [createEmptyColorItem()] : prev.colors,
    }))
    setVariantRowErrors({})
  }

  const handleToggleSizeOption = (sizeName) => {
    updateVariantState(prev => {
      const exists = prev.selectedSizes.some(s => s.name === sizeName)
      const selectedSizes = exists
        ? prev.selectedSizes.filter(s => s.name !== sizeName)
        : [...prev.selectedSizes, { name: sizeName, additionalPrice: '0' }]
      return { ...prev, selectedSizes }
    })
  }

  const handleAddCustomSize = () => {
    const clean = customSizeInput.trim()
    if (!clean) return
    updateVariantState(prev => {
      const existingAvail = prev.availableSizes.find(s => s.toLowerCase() === clean.toLowerCase())
      const canonical = existingAvail || clean
      const availableSizes = existingAvail ? prev.availableSizes : [...prev.availableSizes, canonical]
      const alreadySelected = prev.selectedSizes.some(s => s.name.toLowerCase() === canonical.toLowerCase())
      const selectedSizes = alreadySelected
        ? prev.selectedSizes
        : [...prev.selectedSizes, { name: canonical, additionalPrice: '0' }]
      return { ...prev, availableSizes, selectedSizes }
    })
    setCustomSizeInput('')
  }

  const handleSizeAdditionalPriceChange = (sizeName, value) => {
    updateVariantState(prev => ({
      ...prev,
      selectedSizes: prev.selectedSizes.map(s =>
        s.name === sizeName ? { ...s, additionalPrice: value } : s
      ),
    }))
  }

  const handleAddColorVariant = () => {
    updateVariantState(prev => ({
      ...prev,
      colors: [...prev.colors, createEmptyColorItem()],
    }))
  }

  const handleRemoveColorVariant = (colorId) => {
    updateVariantState(prev => ({
      ...prev,
      colors: prev.colors.filter(c => c.id !== colorId),
    }))
    setColorImageErrors(prev => {
      if (!prev[colorId]) return prev
      const next = { ...prev }
      delete next[colorId]
      return next
    })
  }

  const handleColorVariantFieldChange = (colorId, field, value) => {
    updateVariantState(prev => ({
      ...prev,
      colors: prev.colors.map(c => (c.id === colorId ? { ...c, [field]: value } : c)),
    }))
  }

  const handleColorImagesUpload = (colorId, event) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (files.length === 0) return

    const validFiles = []
    const rejectedErrors = []
    files.forEach(file => {
      const err = validateColorImageFile(file)
      if (err) {
        rejectedErrors.push(err)
      } else {
        validFiles.push(file)
      }
    })

    if (rejectedErrors.length > 0) {
      const errorText = rejectedErrors[0]
      setColorImageErrors(prev => ({ ...prev, [colorId]: errorText }))
      showToast(errorText, 'error')
    } else {
      setColorImageErrors(prev => {
        if (!prev[colorId]) return prev
        const next = { ...prev }
        delete next[colorId]
        return next
      })
    }

    if (validFiles.length === 0) return

    Promise.all(
      validFiles.map(
        (file) =>
          new Promise((resolve) => {
            const reader = new FileReader()
            reader.onloadend = () => resolve(reader.result ? { dataUrl: reader.result, file } : null)
            reader.onerror = () => resolve(null)
            reader.readAsDataURL(file)
          })
      )
    ).then((loadedItems) => {
      const ready = loadedItems.filter(Boolean)
      if (ready.length === 0) return
      updateVariantState(prev => ({
        ...prev,
        colors: prev.colors.map(c => {
          if (c.id !== colorId) return c
          const nextFileMap = { ...(c.fileByPreview || {}) }
          const newUrls = []
          ready.forEach(({ dataUrl, file }) => {
            newUrls.push(dataUrl)
            nextFileMap[dataUrl] = file
          })
          return {
            ...c,
            images: [...(c.images || []), ...newUrls],
            fileByPreview: nextFileMap,
          }
        }),
      }))
    })
  }

  const handleRemoveColorImage = (colorId, imgIndex) => {
    updateVariantState(prev => ({
      ...prev,
      colors: prev.colors.map(c => {
        if (c.id !== colorId) return c
        const targetImg = c.images?.[imgIndex]
        const nextFileMap = { ...(c.fileByPreview || {}) }
        if (targetImg && nextFileMap[targetImg]) {
          delete nextFileMap[targetImg]
        }
        return {
          ...c,
          images: (c.images || []).filter((_, i) => i !== imgIndex),
          fileByPreview: nextFileMap,
        }
      }),
    }))
    setColorImageErrors(prev => {
      if (!prev[colorId]) return prev
      const next = { ...prev }
      delete next[colorId]
      return next
    })
  }

  const handleMoveColorImage = (colorId, fromIndex, toIndex) => {
    if (fromIndex === toIndex || toIndex < 0) return
    updateVariantState(prev => ({
      ...prev,
      colors: prev.colors.map(c => {
        if (c.id !== colorId) return c
        const list = [...(c.images || [])]
        if (fromIndex < 0 || fromIndex >= list.length || toIndex >= list.length) return c
        const [moved] = list.splice(fromIndex, 1)
        list.splice(toIndex, 0, moved)
        return { ...c, images: list }
      }),
    }))
  }

  const handleOpenColorPreview = (colorName, colorCode, images, index = 0) => {
    const cleanImages = (Array.isArray(images) ? images : []).map(img => getFullImageUrl(img) || img).filter(Boolean)
    if (cleanImages.length === 0) return
    setColorPreviewModal({
      colorName: colorName || 'Color Gallery',
      colorCode: normalizeHexColor(colorCode),
      images: cleanImages,
      index: Math.max(0, Math.min(index, cleanImages.length - 1)),
      zoom: 1,
    })
  }

  const handleVariantRowFieldChange = (rowKey, field, value) => {
    updateVariantState(prev => {
      const existing = prev.variantMap[rowKey] || {}
      const nextEntry = {
        ...existing,
        [field]: value,
        ...(field === 'finalPrice' ? { priceOverridden: value !== '' } : {}),
      }
      return {
        ...prev,
        variantMap: {
          ...prev.variantMap,
          [rowKey]: nextEntry,
        },
      }
    })
    setVariantRowErrors(prev => {
      if (!prev[rowKey]?.[field]) return prev
      return {
        ...prev,
        [rowKey]: { ...prev[rowKey], [field]: '' },
      }
    })
  }

  const handleResetVariantPriceToAuto = (rowKey) => {
    updateVariantState(prev => {
      const existing = prev.variantMap[rowKey]
      if (!existing) return prev
      const { priceOverridden: _ignored, finalPrice: _ignoredPrice, ...rest } = existing
      return {
        ...prev,
        variantMap: {
          ...prev.variantMap,
          [rowKey]: rest,
        },
      }
    })
  }

  const resolveVariantColorImages = async (colors = []) => {
    const resolved = []
    for (const col of colors) {
      const finalUrls = []
      const failedIndexes = []
      const sourceImages = Array.isArray(col.images) ? col.images : []
      for (let i = 0; i < sourceImages.length; i += 1) {
        const img = sourceImages[i]
        const pendingFile = col.fileByPreview?.[img]
        if (pendingFile || (typeof img === 'string' && img.startsWith('data:'))) {
          try {
            const s3Res = await uploadFileToS3(pendingFile || img, 'products')
            if (s3Res?.url) {
              finalUrls.push(s3Res.url)
              continue
            }
          } catch (s3Err) {
            console.warn('S3 color variant image upload warning:', s3Err?.message)
          }
          failedIndexes.push(i + 1)
          continue
        }
        if (typeof img === 'string' && img.trim()) {
          finalUrls.push(img.trim())
        }
      }
      if (failedIndexes.length > 0) {
        const colorLabel = String(col.name || '').trim() || 'selected color'
        throw new Error(`Failed to upload image #${failedIndexes.join(', #')} for color "${colorLabel}". Please check connection and retry.`)
      }
      resolved.push({
        ...col,
        images: finalUrls,
      })
    }
    return resolved
  }

  // Sync live variants, sizes, and colors via GET /api/superadmin/products/:id/variants
  const syncEditingVariantsFromApi = async (prodId, { showSuccessToast = false } = {}) => {
    if (!isMongoObjectId(String(prodId || ''))) return null
    try {
      setVariantsSyncing(true)
      const res = await getProductVariants(prodId)
      const vData = res?.data || res || {}
      const mergedSource = {
        ...(editingProduct || {}),
        basePrice: formData.price || editingProduct?.basePrice || editingProduct?.price,
        price: formData.price || editingProduct?.price,
        sizes: Array.isArray(vData.sizes) ? vData.sizes : (vData.product?.sizes || []),
        colors: Array.isArray(vData.colors) ? vData.colors : (vData.product?.colors || []),
        variants: Array.isArray(vData.variants) ? vData.variants : (vData.product?.variants || []),
        hasSizeVariants: vData.hasSizeVariants ?? vData.product?.hasSizeVariants,
        hasColorVariants: vData.hasColorVariants ?? vData.product?.hasColorVariants,
      }
      const hydrated = extractVariantStateFromProduct(mergedSource, null, (img) => getFullImageUrl(img) || img)
      variantDirtyRef.current = false
      setVariantState(hydrated)
      setVariantError('')
      setVariantRowErrors({})

      const syncedTotalStock = vData.totalStock ?? vData.stockQuantity ?? vData.stock ?? vData.product?.stockQuantity ?? vData.product?.stock
      if (syncedTotalStock !== undefined && syncedTotalStock !== null && Number.isFinite(Number(syncedTotalStock))) {
        setFormData(prev => ({ ...prev, stock: String(syncedTotalStock) }))
      }
      if (showSuccessToast) {
        showToast('Variants synced from server.', 'success')
      }
      return vData
    } catch (err) {
      console.warn('Could not sync variants from API:', err)
      if (showSuccessToast) {
        showToast(err?.response?.data?.message || err?.message || 'Failed to sync variants.', 'error')
      }
      return null
    } finally {
      setVariantsSyncing(false)
    }
  }

  // Add / Update Product Color (POST /colors or PUT /colors/:colorId)
  const handleSaveColorApi = async (col) => {
    const prodId = editingProduct?._id || editingProduct?.id
    if (!isMongoObjectId(String(prodId || ''))) return

    const cleanName = String(col.name || '').trim()
    if (!cleanName) {
      setVariantError('Color name is required before saving.')
      showToast('Color name is required before saving.', 'error')
      return
    }
    const hexCode = normalizeHexColor(col.code)
    const addPrice = Number(col.additionalPrice) || 0
    if (addPrice < 0) {
      setVariantError('Color additional price must be 0 or greater.')
      showToast('Color additional price must be 0 or greater.', 'error')
      return
    }

    const mongoColorId = isMongoObjectId(String(col._id || col.id || '')) ? String(col._id || col.id) : ''
    try {
      requireSuperAdminSession()
      setColorActionId(col.id)

      const orderedUrls = []
      const pendingFallbackFiles = []
      for (const img of (col.images || [])) {
        const pendingFile = col.fileByPreview?.[img]
        if (pendingFile || (typeof img === 'string' && img.startsWith('data:'))) {
          try {
            const s3Res = await uploadFileToS3(pendingFile || img, 'products')
            if (s3Res?.url) {
              orderedUrls.push(s3Res.url)
              continue
            }
          } catch (s3Err) {
            console.warn('S3 color image upload warning:', s3Err?.message)
          }
          if (pendingFile) {
            pendingFallbackFiles.push(pendingFile)
          }
          continue
        }
        if (typeof img === 'string' && img.trim()) {
          orderedUrls.push(img.trim())
        }
      }

      const fd = new FormData()
      fd.append('colorName', cleanName)
      fd.append('colorCode', hexCode)
      fd.append('additionalPrice', String(addPrice))
      fd.append('images', JSON.stringify(orderedUrls))
      fd.append('imageUrls', JSON.stringify(orderedUrls))
      fd.append('image', orderedUrls[0] || '')

      pendingFallbackFiles.forEach((file) => {
        fd.append('images', file)
      })

      const res = mongoColorId
        ? await updateProductColor(prodId, mongoColorId, fd)
        : await addProductColor(prodId, fd)

      showToast(res?.message || (mongoColorId ? 'Color and gallery updated successfully.' : 'Color and gallery added successfully.'), 'success')
      await syncEditingVariantsFromApi(prodId)
      await fetchProducts(currentPage)
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to save product color.'
      setVariantError(msg)
      showToast(msg, 'error')
    } finally {
      setColorActionId('')
    }
  }

  // Delete / Deactivate Product Color (DELETE /api/superadmin/products/:id/colors/:colorId)
  const handleDeleteColorApi = async (col) => {
    const prodId = editingProduct?._id || editingProduct?.id
    const mongoColorId = isMongoObjectId(String(col._id || col.id || '')) ? String(col._id || col.id) : ''

    if (!isMongoObjectId(String(prodId || '')) || !mongoColorId) {
      handleRemoveColorVariant(col.id)
      return
    }

    try {
      requireSuperAdminSession()
      setColorActionId(col.id)
      const res = await deleteProductColor(prodId, mongoColorId)
      showToast(res?.message || 'Color deactivated/removed successfully.', 'success')
      await syncEditingVariantsFromApi(prodId)
      await fetchProducts(currentPage)
      await fetchUnfilteredProductStats()
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to delete product color.'
      setVariantError(msg)
      showToast(msg, 'error')
    } finally {
      setColorActionId('')
    }
  }

  // Add Single Variant (POST /api/superadmin/products/:id/variants)
  const handleAddSingleVariantApi = async (row) => {
    const prodId = editingProduct?._id || editingProduct?.id
    if (!isMongoObjectId(String(prodId || ''))) return

    if (variantState.enableSize && !isMongoObjectId(String(row.sizeId || ''))) {
      const msg = 'This size does not have a backend ID yet. Click "Update Product" first to register new sizes.'
      setVariantError(msg)
      showToast(msg, 'error')
      return
    }
    if (variantState.enableColor && !isMongoObjectId(String(row.colorMongoId || ''))) {
      const msg = 'Save the color card first (or click "Update Product") before adding this variant.'
      setVariantError(msg)
      showToast(msg, 'error')
      return
    }

    const cleanSku = String(row.sku || '').trim()
    const stockQty = Number(row.stock)
    const finalPriceNum = Number(row.finalPrice)
    if (!cleanSku || cleanSku.length < 2) {
      showToast('Valid SKU is required.', 'error')
      return
    }
    if (!Number.isInteger(stockQty) || stockQty < 0) {
      showToast('Stock must be a whole number ≥ 0.', 'error')
      return
    }

    try {
      requireSuperAdminSession()
      setVariantActionKey(row.key)
      const payload = {
        ...(variantState.enableSize && row.sizeId ? { sizeId: row.sizeId } : {}),
        ...(variantState.enableColor && row.colorMongoId ? { colorId: row.colorMongoId } : {}),
        sku: cleanSku,
        stockQuantity: stockQty,
        ...(row.priceOverridden && Number.isFinite(finalPriceNum) && finalPriceNum > 0 ? { finalPrice: finalPriceNum } : {}),
      }
      const res = await addProductVariant(prodId, payload)
      showToast(res?.message || 'Variant added successfully.', 'success')
      await syncEditingVariantsFromApi(prodId)
      await fetchProducts(currentPage)
      await fetchUnfilteredProductStats()
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to add variant.'
      setVariantError(msg)
      showToast(msg, 'error')
    } finally {
      setVariantActionKey('')
    }
  }

  // Update Single Variant (PUT /api/superadmin/products/:id/variants/:variantId)
  const handleUpdateSingleVariantApi = async (row, nextActiveOverride = null) => {
    const prodId = editingProduct?._id || editingProduct?.id
    if (!isMongoObjectId(String(prodId || '')) || !isMongoObjectId(String(row.variantId || ''))) return

    const cleanSku = String(row.sku || '').trim()
    const stockQty = Number(row.stock)
    const finalPriceNum = Number(row.finalPrice)
    const nextIsActive = nextActiveOverride !== null ? Boolean(nextActiveOverride) : (row.isActive !== false)

    if (!cleanSku || cleanSku.length < 2) {
      showToast('Valid SKU is required.', 'error')
      return
    }
    if (!Number.isInteger(stockQty) || stockQty < 0) {
      showToast('Stock must be a whole number ≥ 0.', 'error')
      return
    }
    if (!Number.isFinite(finalPriceNum) || finalPriceNum <= 0) {
      showToast('Final price must be greater than ₹0.', 'error')
      return
    }

    try {
      requireSuperAdminSession()
      setVariantActionKey(row.key)
      const payload = {
        finalPrice: finalPriceNum,
        stockQuantity: stockQty,
        sku: cleanSku,
        isActive: nextIsActive,
      }
      const res = await updateProductVariant(prodId, row.variantId, payload)
      showToast(res?.message || 'Variant updated successfully.', 'success')
      await syncEditingVariantsFromApi(prodId)
      await fetchProducts(currentPage)
      await fetchUnfilteredProductStats()
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to update variant.'
      setVariantError(msg)
      showToast(msg, 'error')
    } finally {
      setVariantActionKey('')
    }
  }

  // Delete / Deactivate Single Variant (DELETE /api/superadmin/products/:id/variants/:variantId)
  const handleDeleteSingleVariantApi = async (row) => {
    const prodId = editingProduct?._id || editingProduct?.id
    if (!isMongoObjectId(String(prodId || '')) || !isMongoObjectId(String(row.variantId || ''))) return

    try {
      requireSuperAdminSession()
      setVariantActionKey(row.key)
      const res = await deleteProductVariant(prodId, row.variantId)
      showToast(res?.message || 'Variant removed/deactivated and stock synced.', 'success')
      await syncEditingVariantsFromApi(prodId)
      await fetchProducts(currentPage)
      await fetchUnfilteredProductStats()
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to delete variant.'
      setVariantError(msg)
      showToast(msg, 'error')
    } finally {
      setVariantActionKey('')
    }
  }

  // Dynamic category dropdown options derived from live backend categories, custom categories & products
  const categoriesList = useMemo(() => {
    const list = []
    const seen = new Map()

    const addCategory = (rawId, rawName) => {
      const raw = (rawName || '').trim()
      if (!raw || raw.toLowerCase() === 'general') return
      const key = getCanonicalCategoryKey(raw)
      if (!seen.has(key)) {
        const canonicalName = normalizeCategoryName(raw)
        const item = { id: rawId || canonicalName, name: canonicalName }
        seen.set(key, item)
        list.push(item)
      }
    }

    backendCategories.forEach(cat => {
      addCategory(cat._id || cat.id, cat.name || cat.categoryName)
    })

    const customCats = getStoredCustomCategories()
    customCats.forEach(cat => {
      addCategory(cat._id || cat.id, cat.name || cat.categoryName)
    })

    productsList.forEach(p => {
      addCategory(p.categoryId?._id || p.categoryId, p.category)
    })

    return list
  }, [backendCategories, productsList])

  const handleImageClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click()
    }
  }

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files)
    if (files.length > 0) {
      setFieldErrors(prev => ({ ...prev, image: '' }))
      setFormError('')
      setFormData(prev => ({
        ...prev,
        imageFiles: [...(prev.imageFiles || []), ...files]
      }))
      files.forEach(file => {
        const reader = new FileReader()
        reader.onloadend = () => {
          setFormData(prev => ({
            ...prev,
            imagePreviews: [...prev.imagePreviews, reader.result]
          }))
        }
        reader.readAsDataURL(file)
      })
    }
  }

  // Reset form inputs
  const handleResetForm = () => {
    parentFetchSeqRef.current += 1
    subFetchSeqRef.current += 1
    setParentCategories([])
    setSubcategories([])
    setParentCategoriesLoading(false)
    setSubcategoriesLoading(false)
    setTaxonomyError('')
    setFormData({
      name: '',
      brand: '',
      color: '',
      price: '',
      discountPercent: '',
      stock: '',
      sku: '',
      category: '',
      categoryId: '',
      parentCategoryId: '',
      subCategoryId: '',
      desc: '',
      tag: '',
      returnPolicy: '',
      initialRating: '',
      deliveryTime: 'Delivery within 3–5 business days',
      weightKg: '0.5',
      lengthCm: '20',
      breadthCm: '15',
      heightCm: '10',
      isActive: true,
      imagePreviews: [],
      imageFiles: []
    })
    setFormError('')
    variantDirtyRef.current = false
    setVariantState(createEmptyVariantState())
    setCustomSizeInput('')
    setVariantError('')
    setVariantRowErrors({})
    setColorImageErrors({})
    setColorPreviewModal(null)
    setFieldErrors({
      image: '',
      name: '',
      brand: '',
      color: '',
      sku: '',
      price: '',
      discountPercent: '',
      stock: '',
      category: '',
      parentCategoryId: '',
      subCategoryId: '',
      tag: '',
      returnPolicy: '',
      initialRating: '',
      desc: ''
    })
  }

  // Live input change and blur handlers with instant validation feedback
  const handleNameChange = (e) => {
    const val = e.target.value
    setFormData(prev => ({ ...prev, name: val }))
    if (fieldErrors.name) {
      setFieldErrors(prev => ({ ...prev, name: validateProductName(val) }))
    }
  }
  const handleNameBlur = () => {
    setFieldErrors(prev => ({ ...prev, name: validateProductName(formData.name) }))
  }

  const handleBrandChange = (e) => {
    const val = e.target.value
    setFormData(prev => ({ ...prev, brand: val }))
    if (fieldErrors.brand) {
      setFieldErrors(prev => ({ ...prev, brand: validateBrandName(val) }))
    }
  }
  const handleBrandBlur = () => {
    setFieldErrors(prev => ({ ...prev, brand: validateBrandName(formData.brand) }))
  }

  const handleSkuChange = (e) => {
    const val = e.target.value
    setFormData(prev => ({ ...prev, sku: val }))
    if (fieldErrors.sku) {
      setFieldErrors(prev => ({ ...prev, sku: validateSKU(val) }))
    }
  }
  const handleSkuBlur = () => {
    setFieldErrors(prev => ({ ...prev, sku: validateSKU(formData.sku) }))
  }

  const handleColorChange = (e) => {
    const val = e.target.value
    setFormData(prev => ({ ...prev, color: val }))
    if (fieldErrors.color) {
      setFieldErrors(prev => ({ ...prev, color: validateProductColor(val) }))
    }
  }
  const handleColorBlur = () => {
    setFieldErrors(prev => ({ ...prev, color: validateProductColor(formData.color) }))
  }

  const calculatedPricing = useMemo(
    () => calculateDiscountPricing(formData.price, formData.discountPercent),
    [formData.price, formData.discountPercent]
  )

  const handlePriceChange = (e) => {
    const val = e.target.value
    setFormData(prev => ({ ...prev, price: val }))
    const isNegative = val !== '' && Number(val) < 0
    if (isNegative || fieldErrors.price) {
      setFieldErrors(prev => ({ ...prev, price: validatePrice(val) }))
    }
  }
  const handlePriceBlur = () => {
    setFieldErrors(prev => ({ ...prev, price: validatePrice(formData.price) }))
  }

  const handleDiscountPercentChange = (e) => {
    const val = e.target.value
    setFormData(prev => ({ ...prev, discountPercent: val }))
    const numVal = Number(val)
    const isOutOfRange = val !== '' && (!Number.isFinite(numVal) || numVal < 0 || numVal > 100)
    if (isOutOfRange || fieldErrors.discountPercent) {
      setFieldErrors(prev => ({ ...prev, discountPercent: validateDiscountPercent(val) }))
    }
  }
  const handleDiscountPercentBlur = () => {
    setFieldErrors(prev => ({ ...prev, discountPercent: validateDiscountPercent(formData.discountPercent) }))
  }

  const handleStockChange = (e) => {
    const val = e.target.value
    setFormData(prev => ({ ...prev, stock: val }))
    if (fieldErrors.stock) {
      setFieldErrors(prev => ({ ...prev, stock: validateStock(val) }))
    }
  }
  const handleStockBlur = () => {
    setFieldErrors(prev => ({ ...prev, stock: validateStock(formData.stock) }))
  }

  const handleCategoryChange = (e) => {
    const selectedName = e.target.value
    const matched = categoriesList.find(c => (c.name || '').toLowerCase() === (selectedName || '').toLowerCase())
    const matchedBackend = backendCategories.find(c =>
      (c.name && c.name.toLowerCase() === (selectedName || '').toLowerCase()) ||
      (c.categoryName && c.categoryName.toLowerCase() === (selectedName || '').toLowerCase())
    )
    const effectiveCatId = (matchedBackend?._id || matchedBackend?.id || (matched?.id && typeof matched.id === 'string' && /^[0-9a-fA-F]{24}$/.test(matched.id) ? matched.id : ''))
    setFormData(prev => ({
      ...prev,
      category: selectedName,
      categoryId: effectiveCatId || '',
      parentCategoryId: '',
      subCategoryId: ''
    }))
    setSubcategories([])
    setFieldErrors(prev => ({
      ...prev,
      category: prev.category ? validateCategory(selectedName) : prev.category,
      parentCategoryId: '',
      subCategoryId: ''
    }))
    fetchParentCategoriesForMain(effectiveCatId || '')
  }
  const handleCategoryBlur = () => {
    setFieldErrors(prev => ({ ...prev, category: validateCategory(formData.category) }))
  }

  const handleParentCategoryChange = (e) => {
    const selectedParentId = e.target.value
    setFormData(prev => ({
      ...prev,
      parentCategoryId: selectedParentId,
      subCategoryId: ''
    }))
    setFieldErrors(prev => ({
      ...prev,
      parentCategoryId: prev.parentCategoryId ? validateParentCategory(selectedParentId) : '',
      subCategoryId: ''
    }))
    fetchSubcategoriesForParent(selectedParentId, formData.categoryId)
  }
  const handleParentCategoryBlur = () => {
    setFieldErrors(prev => ({ ...prev, parentCategoryId: validateParentCategory(formData.parentCategoryId) }))
  }

  const handleSubCategoryChange = (e) => {
    const selectedSubId = e.target.value
    setFormData(prev => ({
      ...prev,
      subCategoryId: selectedSubId
    }))
    if (fieldErrors.subCategoryId) {
      setFieldErrors(prev => ({ ...prev, subCategoryId: validateSubCategory(selectedSubId) }))
    }
  }
  const handleSubCategoryBlur = () => {
    setFieldErrors(prev => ({ ...prev, subCategoryId: validateSubCategory(formData.subCategoryId) }))
  }

  const handleTagChange = (e) => {
    const val = e.target.value
    setFormData(prev => ({ ...prev, tag: val }))
    if (fieldErrors.tag) {
      setFieldErrors(prev => ({ ...prev, tag: validateTags(val) }))
    }
  }
  const handleTagBlur = () => {
    setFieldErrors(prev => ({ ...prev, tag: validateTags(formData.tag) }))
  }

  const handleReturnPolicyChange = (e) => {
    const val = e.target.value
    setFormData(prev => ({ ...prev, returnPolicy: val }))
    if (fieldErrors.returnPolicy) {
      setFieldErrors(prev => ({ ...prev, returnPolicy: validateReturnPolicy(val) }))
    }
  }
  const handleReturnPolicyBlur = () => {
    setFieldErrors(prev => ({ ...prev, returnPolicy: validateReturnPolicy(formData.returnPolicy) }))
  }

  const handleInitialRatingChange = (e) => {
    const val = e.target.value
    setFormData(prev => ({ ...prev, initialRating: val }))
    if (fieldErrors.initialRating) {
      setFieldErrors(prev => ({ ...prev, initialRating: validateInitialRating(val) }))
    }
  }
  const handleInitialRatingBlur = () => {
    setFieldErrors(prev => ({ ...prev, initialRating: validateInitialRating(formData.initialRating) }))
  }

  const handleDeliveryTimeChange = (e) => {
    const val = e.target.value
    setFormData(prev => ({ ...prev, deliveryTime: val }))
  }

  const handleDescChange = (valOrEvent) => {
    const val = typeof valOrEvent === 'string' ? valOrEvent : (valOrEvent?.target?.value ?? '')
    setFormData(prev => ({ ...prev, desc: val }))
    if (fieldErrors.desc) {
      setFieldErrors(prev => ({ ...prev, desc: validateDescription(val) }))
    }
  }
  const handleDescBlur = (e) => {
    if (e?.currentTarget && e?.relatedTarget && e.currentTarget.contains(e.relatedTarget)) {
      return
    }
    setFieldErrors(prev => ({ ...prev, desc: validateDescription(formData.desc) }))
  }

  // Handle submit form (Add or Edit Product)
  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError('')

    const nameErr = validateProductName(formData.name)
    const brandErr = validateBrandName(formData.brand)
    const skuErr = validateSKU(formData.sku)
    const colorErr = validateProductColor(formData.color)
    const priceErr = validatePrice(formData.price)
    const discErr = validateDiscountPercent(formData.discountPercent)
    const stockErr = validateStock(formData.stock)
    const catErr = validateCategory(formData.category)
    const parentCatErr = validateParentCategory(formData.parentCategoryId)
    const subCatErr = validateSubCategory(formData.subCategoryId)
    const tagErr = validateTags(formData.tag)
    const returnErr = validateReturnPolicy(formData.returnPolicy)
    const initialRatingErr = validateInitialRating(formData.initialRating)
    const descErr = validateDescription(formData.desc)
    const imageErr = (!formData.imagePreviews || formData.imagePreviews.length === 0)
      ? 'Product image is required. Please upload at least one image.'
      : ''

    const newErrors = {
      image: imageErr,
      name: nameErr,
      brand: brandErr,
      sku: skuErr,
      color: colorErr,
      price: priceErr,
      discountPercent: discErr,
      stock: stockErr,
      category: catErr,
      parentCategoryId: parentCatErr,
      subCategoryId: subCatErr,
      tag: tagErr,
      returnPolicy: returnErr,
      initialRating: initialRatingErr,
      desc: descErr
    }

    setFieldErrors(newErrors)

    const firstErrorMessage = Object.values(newErrors).find(err => Boolean(err))
    if (firstErrorMessage) {
      setFormError(firstErrorMessage)
      showToast(firstErrorMessage, 'error')
      return
    }

    const normalizedDesc = normalizeRichTextForSave(formData.desc)

    const { error: varErr, rowErrors: varRowErrs } = validateVariantState(variantState, variantRows)
    if (varErr) {
      setVariantError(varErr)
      setVariantRowErrors(varRowErrs)
      setFormError(varErr)
      showToast(varErr, 'error')
      return
    }
    setVariantError('')
    setVariantRowErrors({})

    let nextStatus = 'inactive'
    if (formData.isActive) {
      nextStatus = parseInt(formData.stock) === 0 ? 'out-of-stock' : 'active'
    } else {
      nextStatus = 'inactive'
    }

    // Only save the exact uploaded images - never add fake or default placeholder images
    const imagesToSave = (formData.imagePreviews && formData.imagePreviews.length > 0)
      ? formData.imagePreviews
      : []
    const primaryImage = imagesToSave[0] || ''

    const computedDiscountPrice = calculatedPricing.discountedPrice !== null
      ? calculatedPricing.discountedPrice
      : Number(formData.price)

    try {
      setFormLoading(true)

      const resolvedColorOptions = variantState.enableColor
        ? await resolveVariantColorImages(variantState.colors)
        : []
      const variantPayload = buildVariantApiPayload(variantState, variantRows, resolvedColorOptions)
      const hadSavedVariants = Boolean(
        editingProduct?.hasVariants ||
        editingProduct?.enableSize ||
        editingProduct?.enableColor ||
        editingProduct?.variantConfig?.enableSize ||
        editingProduct?.variantConfig?.enableColor ||
        (Array.isArray(editingProduct?.variants) && editingProduct.variants.length > 0)
      )

      if (editingProduct) {
        const prodId = editingProduct._id || editingProduct.id
        let resolvedEditImages = imagesToSave
        if (formData.imageFiles && formData.imageFiles.length > 0) {
          const uploadedEditUrls = []
          for (const imgItem of imagesToSave) {
            if (typeof imgItem === 'string' && imgItem.startsWith('data:')) {
              try {
                const s3Res = await uploadFileToS3(imgItem, 'products')
                if (s3Res?.url) {
                  uploadedEditUrls.push(s3Res.url)
                  continue
                }
              } catch (s3Err) {
                console.warn('S3 edit product image upload warning:', s3Err?.message)
              }
            }
            uploadedEditUrls.push(imgItem)
          }
          resolvedEditImages = uploadedEditUrls
        }
        const resolvedEditPrimary = resolvedEditImages[0] || primaryImage

        const existingUrlImages = resolvedEditImages.filter(img => typeof img === 'string' && !img.startsWith('data:'))
        const editStatusStr = nextStatus === 'active' ? 'ACTIVE' : (nextStatus === 'out-of-stock' ? 'OUT_OF_STOCK' : 'INACTIVE')

        // Build multipart/form-data payload for PUT /api/superadmin/products/:id
        const editFd = new FormData()
        editFd.append('name', formData.name.trim())
        editFd.append('productName', formData.name.trim())
        editFd.append('title', formData.name.trim())
        editFd.append('price', String(Number(formData.price)))
        editFd.append('basePrice', String(Number(formData.price)))
        editFd.append('discountPrice', String(computedDiscountPrice))
        editFd.append('stock', String(Number(formData.stock) || 0))
        editFd.append('quantity', String(Number(formData.stock) || 0))
        editFd.append('countInStock', String(Number(formData.stock) || 0))
        editFd.append('status', editStatusStr)
        editFd.append('isActive', String(Boolean(formData.isActive)))
        editFd.append('initialRating', String(Number(formData.initialRating)))
        editFd.append('description', normalizedDesc)
        editFd.append('desc', normalizedDesc)

        if (formData.sku) {
          editFd.append('sku', formData.sku.trim())
        }
        if (formData.brand) {
          editFd.append('brand', formData.brand.trim())
          editFd.append('brandName', formData.brand.trim())
        }
        editFd.append('color', formData.color ? formData.color.trim() : '')
        if (formData.returnPolicy) {
          editFd.append('returnPolicy', formData.returnPolicy.trim())
        }
        if (formData.deliveryTime) {
          editFd.append('deliveryTime', formData.deliveryTime.trim())
        }
        if (formData.tag) {
          editFd.append('tag', formData.tag.trim())
          editFd.append('tags', JSON.stringify(formData.tag.split(',').map(t => t.trim()).filter(Boolean)))
        }
        let resolvedEditCategoryId = formData.categoryId && isMongoObjectId(String(formData.categoryId)) ? String(formData.categoryId) : ''
        if (!resolvedEditCategoryId && formData.category) {
          const matchBackendCat = backendCategories.find(c =>
            (c.name && c.name.toLowerCase() === formData.category.toLowerCase()) ||
            (c.categoryName && c.categoryName.toLowerCase() === formData.category.toLowerCase())
          )
          const rawCatId = matchBackendCat?._id || matchBackendCat?.id
          if (isMongoObjectId(String(rawCatId || ''))) {
            resolvedEditCategoryId = String(rawCatId)
          }
        }
        if (resolvedEditCategoryId) {
          editFd.append('categoryId', resolvedEditCategoryId)
          editFd.append('category', resolvedEditCategoryId)
        } else if (formData.category) {
          editFd.append('category', formData.category)
        }
        if (formData.parentCategoryId) {
          editFd.append('parentCategoryId', String(formData.parentCategoryId))
        }
        if (formData.subCategoryId) {
          editFd.append('subCategoryId', String(formData.subCategoryId))
        }
        if (formData.weightKg) {
          editFd.append('weightKg', String(Number(formData.weightKg) || 0.5))
        }
        editFd.append('dimensions[lengthCm]', String(Number(formData.lengthCm) || 20))
        editFd.append('dimensions[breadthCm]', String(Number(formData.breadthCm) || 15))
        editFd.append('dimensions[heightCm]', String(Number(formData.heightCm) || 10))
        if (formData.category) {
          editFd.append('categoryName', formData.category)
        }
        if (formData.imageFiles && formData.imageFiles.length > 0) {
          formData.imageFiles.forEach(file => {
            editFd.append('images', file)
          })
        }
        if (existingUrlImages.length > 0) {
          editFd.append('imageUrls', JSON.stringify(existingUrlImages))
          editFd.append('imageUrl', existingUrlImages[0])
        }

        // Always send variant flags and updated sizes, colors, and variants arrays
        editFd.append('hasVariants', String(variantPayload.hasVariants))
        editFd.append('hasSizeVariants', String(variantPayload.hasSizeVariants))
        editFd.append('hasColorVariants', String(variantPayload.hasColorVariants))
        editFd.append('enableSize', String(variantPayload.enableSize))
        editFd.append('enableColor', String(variantPayload.enableColor))
        editFd.append('sizes', JSON.stringify(variantPayload.sizes))
        editFd.append('sizeOptions', JSON.stringify(variantPayload.sizeOptions))
        editFd.append('colors', JSON.stringify(variantPayload.colors))
        editFd.append('colorOptions', JSON.stringify(variantPayload.colorOptions))
        editFd.append('variants', JSON.stringify(variantPayload.variants))
        if (variantPayload.hasVariants || hadSavedVariants) {
          editFd.append('variantConfig', JSON.stringify(variantPayload.variantConfig))
        }

        // Call PUT /api/superadmin/products/:id if it's a valid 24-character hex MongoDB ID
        const isValidMongoId = typeof prodId === 'string' && /^[0-9a-fA-F]{24}$/.test(prodId)
        if (isValidMongoId) {
          await updateProduct(prodId, editFd)
        }

        // Update local products state
        let targetUpdatedProduct = null
        const updatedProducts = productsList.map(p => {
          if (p.id === editingProduct.id || p._id === prodId) {
            const updatedProduct = {
              ...p,
              name: formData.name.trim(),
              productName: formData.name.trim(),
              brand: formData.brand.trim(),
              brandName: formData.brand.trim(),
              color: formData.color.trim() || 'N/A',
              price: formData.price,
              discountPrice: computedDiscountPrice,
              discountPercent: calculatedPricing.discountPercent ?? 0,
              stock: parseInt(formData.stock) || 0,
              sku: formData.sku.trim() || p.sku,
              category: formData.category,
              desc: normalizedDesc,
              description: normalizedDesc,
              tag: formData.tag.trim(),
              returnPolicy: formData.returnPolicy.trim() || '',
              deliveryTime: formData.deliveryTime ? formData.deliveryTime.trim() : (p.deliveryTime || ''),
              initialRating: Number(formData.initialRating),
              status: nextStatus,
              image: resolvedEditPrimary,
              images: resolvedEditImages,
              ...(variantPayload.hasVariants || hadSavedVariants ? variantPayload : {}),
            }
            targetUpdatedProduct = updatedProduct
            if (viewedProduct && (viewedProduct.id === editingProduct.id || viewedProduct._id === prodId)) {
              setViewedProduct(updatedProduct)
            }
            return updatedProduct
          }
          return p
        })
        setProductsList(updatedProducts)
        if (targetUpdatedProduct && (variantPayload.hasVariants || hadSavedVariants)) {
          const currentCustom = getStoredCustomProducts()
          const nextCustom = [
            targetUpdatedProduct,
            ...currentCustom.filter(cp => cp.id !== targetUpdatedProduct.id && cp._id !== targetUpdatedProduct._id)
          ]
          saveCustomProducts(nextCustom)
        }

        showToast('Product updated successfully.', 'success')
        await fetchProducts()
        await fetchUnfilteredProductStats()
      } else {
        // =========================================================================
        // ADD PRODUCT MODE: SAVE LIVE TO BACKEND MONGODB DATABASE
        // =========================================================================

        // 1. Direct high-speed upload of all product images to S3
        let uploadedS3Urls = []
        if (formData.imageFiles && formData.imageFiles.length > 0) {
          for (const file of formData.imageFiles) {
            try {
              const s3Res = await uploadFileToS3(file, 'products')
              if (s3Res?.url) {
                uploadedS3Urls.push(s3Res.url)
              }
            } catch (s3Err) {
              console.warn('S3 product image upload warning (will also attach file):', s3Err?.message)
            }
          }
        }

        const effectiveImages = uploadedS3Urls.length > 0 ? uploadedS3Urls : imagesToSave
        const effectivePrimaryImage = effectiveImages[0] || primaryImage

        // 2. Resolve valid MongoDB Category ObjectId
        let targetCategoryId = formData.categoryId && /^[0-9a-fA-F]{24}$/.test(formData.categoryId) ? formData.categoryId : ''
        if (!targetCategoryId) {
          const matchBackendCat = backendCategories.find(c =>
            (c.name && c.name.toLowerCase() === (formData.category || '').toLowerCase()) ||
            (c.categoryName && c.categoryName.toLowerCase() === (formData.category || '').toLowerCase())
          )
          if (matchBackendCat && (matchBackendCat._id || matchBackendCat.id)) {
            const rawCId = matchBackendCat._id || matchBackendCat.id
            if (/^[0-9a-fA-F]{24}$/.test(rawCId)) {
              targetCategoryId = rawCId
            }
          }
        }

        // If category is not in MongoDB yet, automatically create it in MongoDB so it gets a valid ObjectId!
        if (!targetCategoryId && formData.category && formData.category.trim()) {
          try {
            const newCatRes = await createCategory({
              name: formData.category.trim(),
              description: `${formData.category.trim()} products`,
              isActive: true,
              image: effectivePrimaryImage
            })
            const createdCatObj = newCatRes?.data || newCatRes?.category || newCatRes?.result || newCatRes
            if (createdCatObj?._id && /^[0-9a-fA-F]{24}$/.test(createdCatObj._id)) {
              targetCategoryId = createdCatObj._id
              setBackendCategories(prev => [createdCatObj, ...prev])
              await fetchCategories()
            }
          } catch (autoCatErr) {
            console.warn('Auto-create category in MongoDB warning:', autoCatErr?.message)
          }
        }

        const targetParentCategoryId = String(formData.parentCategoryId || '').trim()
        const targetSubCategoryId = String(formData.subCategoryId || '').trim()

        const createStatusStr = nextStatus === 'active' ? 'ACTIVE' : (nextStatus === 'out-of-stock' ? 'OUT_OF_STOCK' : 'INACTIVE')

        // 3. Build comprehensive Multipart FormData (no vendorId needed)
        const fd = new FormData()
        // Name
        fd.append('name', formData.name.trim())
        fd.append('productName', formData.name.trim())
        fd.append('title', formData.name.trim())
        // Brand
        fd.append('brand', formData.brand.trim())
        fd.append('brandName', formData.brand.trim())
        // Price, BasePrice & Calculated Discount Price
        fd.append('price', String(Number(formData.price)))
        fd.append('basePrice', String(Number(formData.price)))
        fd.append('discountPrice', String(computedDiscountPrice))
        // Stock
        fd.append('stock', String(formData.stock || 0))
        fd.append('quantity', String(formData.stock || 0))
        fd.append('countInStock', String(formData.stock || 0))
        fd.append('status', createStatusStr)
        fd.append('isActive', String(Boolean(formData.isActive)))
        // SKU
        if (formData.sku) {
          fd.append('sku', formData.sku.trim())
        }
        // Color
        if (formData.color) {
          fd.append('color', formData.color.trim())
        }
        // Return Policy, Initial Rating & Delivery
        if (formData.returnPolicy) {
          fd.append('returnPolicy', formData.returnPolicy.trim())
        }
        fd.append('initialRating', String(Number(formData.initialRating)))
        if (formData.deliveryTime) {
          fd.append('deliveryTime', formData.deliveryTime.trim())
        }
        // Description
        if (normalizedDesc) {
          fd.append('description', normalizedDesc)
          fd.append('desc', normalizedDesc)
        }
        if (formData.tag) {
          fd.append('tag', formData.tag.trim())
          fd.append('tags', JSON.stringify(formData.tag.split(',').map(t => t.trim()).filter(Boolean)))
        }
        // Category, Parent Category & Subcategory
        if (targetCategoryId) {
          fd.append('category', targetCategoryId)
          fd.append('categoryId', targetCategoryId)
        }
        if (targetParentCategoryId) {
          fd.append('parentCategoryId', targetParentCategoryId)
        }
        if (targetSubCategoryId) {
          fd.append('subCategoryId', targetSubCategoryId)
        }
        if (formData.weightKg) {
          fd.append('weightKg', String(Number(formData.weightKg) || 0.5))
        }
        const dimensionsPayload = {
          lengthCm: Number(formData.lengthCm) || 20,
          breadthCm: Number(formData.breadthCm) || 15,
          heightCm: Number(formData.heightCm) || 10,
        }
        fd.append('dimensions[lengthCm]', String(dimensionsPayload.lengthCm))
        fd.append('dimensions[breadthCm]', String(dimensionsPayload.breadthCm))
        fd.append('dimensions[heightCm]', String(dimensionsPayload.heightCm))
        if (formData.category) {
          fd.append('categoryName', formData.category.trim())
        }
        // Images (files + S3 URLs)
        if (formData.imageFiles && formData.imageFiles.length > 0) {
          formData.imageFiles.forEach(file => {
            fd.append('images', file)
          })
        }
        if (effectiveImages.length > 0) {
          const cleanUrlImages = effectiveImages.filter(u => typeof u === 'string' && !u.startsWith('data:') && !u.startsWith('blob:'))
          if (cleanUrlImages.length > 0) {
            fd.append('imageUrls', JSON.stringify(cleanUrlImages))
            fd.append('imageUrl', cleanUrlImages[0])
          }
        }
        fd.append('hasVariants', String(variantPayload.hasVariants))
        fd.append('hasSizeVariants', String(variantPayload.hasSizeVariants))
        fd.append('hasColorVariants', String(variantPayload.hasColorVariants))
        fd.append('enableSize', String(variantPayload.enableSize))
        fd.append('enableColor', String(variantPayload.enableColor))
        fd.append('sizes', JSON.stringify(variantPayload.sizes))
        fd.append('sizeOptions', JSON.stringify(variantPayload.sizeOptions))
        fd.append('colors', JSON.stringify(variantPayload.colors))
        fd.append('colorOptions', JSON.stringify(variantPayload.colorOptions))
        fd.append('variants', JSON.stringify(variantPayload.variants))
        if (variantPayload.hasVariants) {
          fd.append('variantConfig', JSON.stringify(variantPayload.variantConfig))
        }

        // 4. Build comprehensive JSON payload fallback
        const jsonPayload = {
          name: formData.name.trim(),
          productName: formData.name.trim(),
          title: formData.name.trim(),
          brand: formData.brand.trim(),
          brandName: formData.brand.trim(),
          price: Number(formData.price),
          basePrice: Number(formData.price),
          discountPrice: computedDiscountPrice,
          stock: Number(formData.stock) || 0,
          quantity: Number(formData.stock) || 0,
          countInStock: Number(formData.stock) || 0,
          sku: formData.sku.trim() || `SKU-${Date.now().toString().slice(-6)}`,
          color: formData.color ? formData.color.trim() : undefined,
          category: targetCategoryId || formData.category,
          categoryId: targetCategoryId || formData.category,
          ...(targetParentCategoryId ? { parentCategoryId: targetParentCategoryId } : {}),
          ...(targetSubCategoryId ? { subCategoryId: targetSubCategoryId } : {}),
          weightKg: Number(formData.weightKg) || 0.5,
          dimensions: {
            lengthCm: Number(formData.lengthCm) || 20,
            breadthCm: Number(formData.breadthCm) || 15,
            heightCm: Number(formData.heightCm) || 10,
          },
          categoryName: formData.category,
          description: normalizedDesc || undefined,
          desc: normalizedDesc || undefined,
          returnPolicy: formData.returnPolicy ? formData.returnPolicy.trim() : undefined,
          initialRating: Number(formData.initialRating),
          deliveryTime: formData.deliveryTime ? formData.deliveryTime.trim() : undefined,
          image: effectivePrimaryImage,
          images: effectiveImages,
          status: createStatusStr,
          isActive: formData.isActive,
          ...variantPayload,
        }

        // 5. Send to Backend Database API
        let createdRes = null
        try {
          createdRes = await createProduct(fd, jsonPayload)
        } catch (apiErr) {
          console.error('Backend createProduct error:', apiErr)
          const validationList = Array.isArray(apiErr?.response?.data?.data) ? apiErr.response.data.data : []
          const apiFieldUpdates = {}
          const validationMessages = []
          const fieldKeyMap = {
            categoryId: 'category',
            category: 'category',
            parentCategoryId: 'parentCategoryId',
            subCategoryId: 'subCategoryId',
            subcategoryId: 'subCategoryId',
            productName: 'name',
            name: 'name',
            brandName: 'brand',
            brand: 'brand',
            price: 'price',
            discountPrice: 'discountPercent',
            discountPercent: 'discountPercent',
            stock: 'stock',
            sku: 'sku',
            color: 'color',
            tag: 'tag',
            tags: 'tag',
            returnPolicy: 'returnPolicy',
            initialRating: 'initialRating',
            description: 'desc',
            desc: 'desc',
            image: 'image',
            images: 'image'
          }
          validationList.forEach(item => {
            if (item && item.message) {
              validationMessages.push(item.message)
              const mappedKey = fieldKeyMap[item.field]
              if (mappedKey && !apiFieldUpdates[mappedKey]) {
                apiFieldUpdates[mappedKey] = item.message
              }
            }
          })
          if (Object.keys(apiFieldUpdates).length > 0) {
            setFieldErrors(prev => ({ ...prev, ...apiFieldUpdates }))
          }
          const baseMsg = apiErr?.response?.data?.message || apiErr?.response?.data?.error || apiErr?.message || 'Failed to save product in database.'
          const errorMsg = validationMessages.length > 0
            ? `${baseMsg} ${validationMessages.join(' ')}`
            : baseMsg
          setFormError(errorMsg)
          showToast(errorMsg, 'error')
          setFormLoading(false)
          return
        }

        const createdContainer = createdRes?.data || createdRes?.result || createdRes
        const createdProductObj = createdContainer?.product || createdRes?.product || createdContainer
        const createdData = createdProductObj && typeof createdProductObj === 'object'
          ? {
              ...createdProductObj,
              ...(Array.isArray(createdContainer?.sizes) ? { sizes: createdContainer.sizes } : {}),
              ...(Array.isArray(createdContainer?.colors) ? { colors: createdContainer.colors } : {}),
              ...(Array.isArray(createdContainer?.variants) ? { variants: createdContainer.variants } : {}),
            }
          : createdContainer

        // Ensure newly added Super Admin active products are active & approved so they are visible on the Customer Panel
        const createdProdId = createdData?._id || createdData?.id
        if (isMongoObjectId(String(createdProdId || '')) && formData.isActive) {
          const returnedStatus = String(createdData?.status || '').trim().toUpperCase()
          if (createdData?.isActive === false || returnedStatus === 'INACTIVE') {
            try {
              await updateProductStatus(createdProdId, createStatusStr)
              createdData.status = createStatusStr
              createdData.isActive = true
            } catch (statusSyncErr) {
              console.warn('Auto-activate newly created product warning:', statusSyncErr?.message)
            }
          }
          const returnedApproval = String(createdData?.approvalStatus || createdData?.adminApprovalStatus || '').trim().toUpperCase()
          if (!returnedApproval || returnedApproval === 'PENDING') {
            try {
              await approveProduct(createdProdId)
              createdData.approvalStatus = 'APPROVED'
            } catch (approveSyncErr) {
              console.warn('Auto-approve newly created product warning:', approveSyncErr?.message)
            }
          }
        }

        let createdNewProduct = formatProductItem(createdData, 0)

        if (createdNewProduct) {
          createdNewProduct = {
            ...createdNewProduct,
            sku: formData.sku.trim() || (createdNewProduct.sku && createdNewProduct.sku !== 'N/A' ? createdNewProduct.sku : `SKU-${Date.now().toString().slice(-6)}`),
            brand: formData.brand.trim() || createdNewProduct.brand,
            brandName: formData.brand.trim() || createdNewProduct.brandName,
            color: formData.color.trim() || createdNewProduct.color,
            returnPolicy: formData.returnPolicy.trim() || createdNewProduct.returnPolicy,
            deliveryTime: formData.deliveryTime.trim() || createdNewProduct.deliveryTime,
            initialRating: createdNewProduct.initialRating ?? Number(formData.initialRating),
            desc: normalizedDesc || createdNewProduct.desc,
            description: normalizedDesc || createdNewProduct.description,
            image: effectivePrimaryImage || createdNewProduct.image,
            images: effectiveImages.length > 0 ? effectiveImages : createdNewProduct.images,
            ...(variantPayload.hasVariants ? variantPayload : {}),
          }
        } else {
          const generatedId = createdData?._id || createdData?.id || `prod-custom-${Date.now()}`
          createdNewProduct = {
            id: generatedId,
            _id: generatedId,
            name: formData.name.trim(),
            productName: formData.name.trim(),
            vendor: 'Super Admin',
            category: formData.category || (targetCategoryId ? `Category ${targetCategoryId}` : 'General'),
            status: nextStatus,
            price: formData.price,
            discountPrice: computedDiscountPrice,
            discountPercent: calculatedPricing.discountPercent ?? 0,
            stock: parseInt(formData.stock) || 0,
            sku: formData.sku.trim() || `SKU-${Date.now().toString().slice(-6)}`,
            brand: formData.brand.trim(),
            brandName: formData.brand.trim(),
            color: formData.color.trim() || 'N/A',
            tag: formData.tag.trim() || `${formData.category}, ${formData.brand}`,
            returnPolicy: formData.returnPolicy.trim() || '7 Days Replacement',
            deliveryTime: formData.deliveryTime ? formData.deliveryTime.trim() : 'Delivery within 3–5 business days',
            initialRating: Number(formData.initialRating),
            desc: normalizedDesc || '',
            description: normalizedDesc || '',
            image: effectivePrimaryImage,
            images: effectiveImages,
            ...(variantPayload.hasVariants ? variantPayload : {}),
            joinedOn: new Date().toLocaleDateString('en-US', {
              day: '2-digit',
              month: 'long',
              year: 'numeric'
            }),
            sales: 0,
            checked: false,
            rawData: createdData
          }
        }

        // Persist to custom products storage
        const currentCustom = getStoredCustomProducts()
        const updatedCustom = [createdNewProduct, ...currentCustom.filter(p => p.id !== createdNewProduct.id && p._id !== createdNewProduct._id)]
        saveCustomProducts(updatedCustom)

        setProductsList(prev => [createdNewProduct, ...prev.filter(p => p.id !== createdNewProduct.id && p._id !== createdNewProduct._id)])
        setPaginationData(prev => ({
          ...prev,
          totalProducts: (prev.totalProducts || productsList.length) + 1
        }))
        showToast('Product created and saved to database successfully.', 'success')

        // Live refresh from MongoDB
        try {
          await fetchProducts()
          await fetchUnfilteredProductStats()
        } catch { }
      }

      handleResetForm()
      setEditingProduct(null)
      setIsAdding(false)
    } catch (err) {
      console.error('Product submit error:', err)
      setFormError(err?.response?.data?.message || err?.message || 'Failed to save product.')
    } finally {
      setFormLoading(false)
    }
  }

  // Open Edit Mode
  const handleOpenEdit = async (product) => {
    const editReqId = ++productEditRequestRef.current
    variantDirtyRef.current = false
    setEditingProduct(product)
    const stored = getStoredCustomProducts()
    const customMatch = stored.find(cp => (cp._id && String(cp._id) === String(product._id || product.id)) || (cp.id && String(cp.id) === String(product.id || product._id)))

    const effectiveSku = (product.sku && product.sku !== 'N/A' && product.sku !== 'NA')
      ? product.sku
      : ((customMatch?.sku && customMatch.sku !== 'N/A' && customMatch.sku !== 'NA')
        ? customMatch.sku
        : ((product.productSku && product.productSku !== 'N/A' && product.productSku !== 'NA')
          ? product.productSku
          : ((product.code && product.code !== 'N/A' && product.code !== 'NA') ? product.code : '')))

    const fallbackSku = `${(product.brandName || product.brand || product.productName || product.name || 'SKU').replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase()}-${String(product._id || product.id || Date.now()).slice(-4).toUpperCase()}`

    const matchedBackendCat = backendCategories.find(c =>
      (c.name && c.name.toLowerCase() === (product.category || '').toLowerCase()) ||
      (c.categoryName && c.categoryName.toLowerCase() === (product.category || '').toLowerCase())
    )
    let resolvedCatId = extractRefId(product.categoryId || product.categoryRefId) || (matchedBackendCat?._id || matchedBackendCat?.id || '')
    let resolvedParentId = extractRefId(product.parentCategoryId || product.parentCategory)
    let resolvedSubId = extractRefId(product.subCategoryId || product.subcategoryId || product.subCategory || product.subcategory)
    const resolvedInitialRating = normalizeInitialRating(product.initialRating ?? product.rawData?.initialRating ?? customMatch?.initialRating)

    const editActualNum = Number(product.price)
    const editDiscPriceRaw = product.discountPrice
    const editDiscPriceNum = editDiscPriceRaw !== null && editDiscPriceRaw !== undefined && editDiscPriceRaw !== '' ? Number(editDiscPriceRaw) : Number.NaN
    const editExplicitPctRaw = product.discountPercent ?? product.discount
    const editExplicitPctNum = editExplicitPctRaw !== null && editExplicitPctRaw !== undefined && editExplicitPctRaw !== '' ? Number(editExplicitPctRaw) : Number.NaN
    let initialDiscountPercent = ''
    if (Number.isFinite(editExplicitPctNum) && editExplicitPctNum >= 0 && editExplicitPctNum <= 100) {
      const roundedPct = Math.round(editExplicitPctNum * 100) / 100
      initialDiscountPercent = roundedPct > 0 ? String(roundedPct) : ''
    } else if (Number.isFinite(editActualNum) && editActualNum > 0 && Number.isFinite(editDiscPriceNum) && editDiscPriceNum >= 0 && editDiscPriceNum <= editActualNum) {
      const computedPct = Math.round(((editActualNum - editDiscPriceNum) / editActualNum) * 10000) / 100
      initialDiscountPercent = computedPct > 0 ? String(computedPct) : ''
    }

    setFormData({
      name: product.productName || product.name || '',
      brand: product.brandName || product.brand || '',
      color: product.color && product.color !== 'N/A' ? product.color : '',
      price: product.price || '',
      discountPercent: initialDiscountPercent,
      stock: product.stock !== undefined ? product.stock.toString() : '',
      sku: effectiveSku || fallbackSku,
      category: product.category || '',
      categoryId: resolvedCatId,
      parentCategoryId: resolvedParentId,
      subCategoryId: resolvedSubId,
      desc: sanitizeProductDescriptionHtml(product.description || product.desc || ''),
      tag: product.tag || '',
      returnPolicy: product.returnPolicy || '',
      initialRating: resolvedInitialRating,
      deliveryTime: product.deliveryTime || product.estimatedDelivery || 'Delivery within 3–5 business days',
      weightKg: product.weightKg ?? '0.5',
      lengthCm: product.dimensions?.lengthCm ?? '20',
      breadthCm: product.dimensions?.breadthCm ?? '15',
      heightCm: product.dimensions?.heightCm ?? '10',
      isActive: product.status === 'active' || product.status === 'out-of-stock',
      imagePreviews: (Array.isArray(product.images) && product.images.length > 0 ? product.images : (product.image ? [product.image] : [])).map(img => getFullImageUrl(img) || img),
      imageFiles: []
    })
    setFormError('')
    setTaxonomyError('')
    setVariantState(extractVariantStateFromProduct(product, customMatch, (img) => getFullImageUrl(img) || img))
    setCustomSizeInput('')
    setVariantError('')
    setVariantRowErrors({})
    setColorImageErrors({})
    setColorPreviewModal(null)
    setFieldErrors({
      image: '',
      name: '',
      brand: '',
      color: '',
      sku: '',
      price: '',
      discountPercent: '',
      stock: '',
      category: '',
      parentCategoryId: '',
      subCategoryId: '',
      tag: '',
      returnPolicy: '',
      initialRating: '',
      desc: ''
    })
    setIsAdding(true)

    const prodId = product._id || product.id
    if (typeof prodId === 'string' && /^[0-9a-fA-F]{24}$/.test(prodId)) {
      setVariantsSyncing(true)
      try {
        const [prodRes, variantsRes] = await Promise.allSettled([getProductById(prodId), getProductVariants(prodId)])
        if (editReqId !== productEditRequestRef.current) return
        const res = prodRes.status === 'fulfilled' ? prodRes.value : null
        const container = res?.data || res || {}
        const productObj = container?.product || res?.product || container || {}
        const vData = variantsRes.status === 'fulfilled' ? (variantsRes.value?.data || variantsRes.value || {}) : {}

        resolvedCatId = extractRefId(productObj.categoryId || productObj.category) || resolvedCatId
        resolvedParentId = extractRefId(productObj.parentCategoryId || productObj.parentCategory) || resolvedParentId
        resolvedSubId = extractRefId(productObj.subCategoryId || productObj.subcategoryId || productObj.subCategory || productObj.subcategory) || resolvedSubId
        const detailCatName = productObj.categoryId?.name || productObj.categoryId?.categoryName || productObj.categoryName || product.category || ''
        const detailInitialRating = normalizeInitialRating(productObj.initialRating)

        const mergedData = {
          ...productObj,
          sizes: (Array.isArray(container?.sizes) && container.sizes.length > 0)
            ? container.sizes
            : (Array.isArray(vData?.sizes) && vData.sizes.length > 0 ? vData.sizes : (productObj?.sizes || [])),
          colors: (Array.isArray(container?.colors) && container.colors.length > 0)
            ? container.colors
            : (Array.isArray(vData?.colors) && vData.colors.length > 0 ? vData.colors : (productObj?.colors || [])),
          variants: (Array.isArray(container?.variants) && container.variants.length > 0)
            ? container.variants
            : (Array.isArray(vData?.variants) && vData.variants.length > 0 ? vData.variants : (productObj?.variants || [])),
          hasSizeVariants: container?.hasSizeVariants ?? productObj?.hasSizeVariants ?? vData?.hasSizeVariants,
          hasColorVariants: container?.hasColorVariants ?? productObj?.hasColorVariants ?? vData?.hasColorVariants,
        }

        if (!variantDirtyRef.current && mergedData && typeof mergedData === 'object') {
          const hydrated = extractVariantStateFromProduct(mergedData, null, (img) => getFullImageUrl(img) || img)
          if (hydrated.enableSize || hydrated.enableColor || mergedData.variants.length > 0) {
            setVariantState(hydrated)
          }
        }

        const freshBasePrice = mergedData.basePrice ?? mergedData.price
        const freshStock = mergedData.stockQuantity ?? mergedData.stock
        const freshDesc = sanitizeProductDescriptionHtml(mergedData.description || mergedData.desc || '')
        setFormData(prev => ({
          ...prev,
          category: detailCatName || prev.category,
          categoryId: resolvedCatId || prev.categoryId,
          parentCategoryId: resolvedParentId || prev.parentCategoryId,
          subCategoryId: resolvedSubId || prev.subCategoryId,
          initialRating: detailInitialRating || prev.initialRating,
          ...(freshDesc ? { desc: freshDesc } : {}),
          ...(freshBasePrice !== undefined && freshBasePrice !== null ? { price: String(freshBasePrice) } : {}),
          ...(freshStock !== undefined && freshStock !== null ? { stock: String(freshStock) } : {}),
        }))
      } catch (err) {
        console.warn('Could not fetch product details for edit:', err)
      } finally {
        if (editReqId === productEditRequestRef.current) {
          setVariantsSyncing(false)
        }
      }
    }

    if (resolvedCatId) {
      await fetchParentCategoriesForMain(resolvedCatId)
    } else {
      setParentCategories([])
    }
    if (resolvedParentId) {
      await fetchSubcategoriesForParent(resolvedParentId, resolvedCatId)
    } else {
      setSubcategories([])
    }
  }


  // Delete loading state
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [selectedProductIds, setSelectedProductIds] = useState(new Set())
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false)

  // Confirm delete product (DELETE /api/superadmin/products/:id)
  const handleDeleteConfirm = async () => {
    if (!deletingProductId) return
    try {
      requireSuperAdminSession()
      setDeleteLoading(true)
      await deleteProduct(deletingProductId)
      const storedCustom = getStoredCustomProducts()
      saveCustomProducts(storedCustom.filter(p => p.id !== deletingProductId && p._id !== deletingProductId))

      if (viewedProduct && (viewedProduct.id === deletingProductId || viewedProduct._id === deletingProductId)) {
        setViewedProduct(null)
      }
      setSelectedProductIds(prev => {
        const next = new Set(prev)
        next.delete(String(deletingProductId))
        return next
      })
      setPaginationData(prev => ({
        ...prev,
        totalProducts: Math.max(0, prev.totalProducts - 1)
      }))
      setDeletingProductId(null)
      showToast('Product deleted successfully.', 'success')
      await fetchProducts(currentPage)
      await fetchUnfilteredProductStats()
    } catch (err) {
      console.error('Delete product error:', err)
      showToast(err?.response?.data?.message || err?.message || 'Failed to delete product.', 'error')
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleBulkDeleteProducts = async () => {
    const ids = Array.from(selectedProductIds)
    if (!ids.length) return
    setBulkDeleteLoading(true)
    let successCount = 0
    let failCount = 0
    try {
      requireSuperAdminSession()
      const deletedSet = new Set()
      for (const id of ids) {
        try {
          await deleteProduct(id)
          successCount++
          deletedSet.add(String(id))
          if (viewedProduct && (String(viewedProduct.id) === String(id) || String(viewedProduct._id) === String(id))) {
            setViewedProduct(null)
          }
        } catch {
          failCount++
        }
      }
      if (successCount > 0) {
        const storedCustom = getStoredCustomProducts()
        saveCustomProducts(storedCustom.filter(p => !deletedSet.has(String(p.id)) && !deletedSet.has(String(p._id))))
        setSelectedProductIds(new Set())
        showToast(`${successCount} product${successCount === 1 ? '' : 's'} deleted successfully.`, 'success')
        await fetchProducts(currentPage)
        await fetchUnfilteredProductStats()
      }
      if (failCount > 0) {
        showToast(`${failCount} product${failCount === 1 ? '' : 's'} could not be deleted.`, 'error')
      }
    } finally {
      setBulkDeleteLoading(false)
    }
  }

  // Toggle / Update Product Status (PATCH /api/superadmin/products/:id/status)
  const handleToggleProductStatus = async (product) => {
    const productId = product._id
    if (!productId) return

    // If currently active, switch to INACTIVE. If inactive/out-of-stock, switch to ACTIVE.
    const isCurrentlyActive = (product.status || '').toLowerCase() === 'active'
    const targetStatus = isCurrentlyActive ? 'INACTIVE' : 'ACTIVE'

    // Prevent activating products with 0 stock
    if (targetStatus === 'ACTIVE' && product.stock !== undefined && product.stock !== null && product.stock !== '' && Number(product.stock) === 0) {
      showToast('Product with zero stock cannot be activated.', 'error')
      return
    }

    try {
      requireSuperAdminSession()
      setStatusUpdatingId(productId)
      const res = await updateProductStatus(productId, targetStatus)
      showToast(res?.message || `Product status updated to ${targetStatus} successfully.`, 'success')
      await fetchProducts(currentPage)
      await fetchUnfilteredProductStats()
    } catch (err) {
      console.error('Failed to update product status:', err)
      const errorMsg = err?.response?.data?.message || err?.message || 'Failed to update product status.'
      showToast(errorMsg, 'error')
    } finally {
      setStatusUpdatingId(null)
    }
  }

  const totalItems = Number(paginationData.totalProducts) || 0
  const totalPages = Number(paginationData.totalPages) || 0
  const pageLimit = Number(paginationData.limit) || itemsPerPage
  const displayedPage = Number(paginationData.currentPage) || currentPage
  const startIndex = (displayedPage - 1) * pageLimit
  // Filter & sort products list
  const filteredProducts = useMemo(() => {
    const filtered = productsList.filter((product) => {
      const matchesSearch =
        (product.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (product.productName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (product.vendor || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (product.sku || '').toLowerCase().includes(searchQuery.toLowerCase())
      const selectedCatOpt = categoryFilter !== 'all'
        ? categoryFilterOptions.find(opt => String(opt.id) === String(categoryFilter))
        : null
      const matchesCategory =
        categoryFilter === 'all'
          ? true
          : (
              String(product.categoryRefId || product.categoryId?._id || product.categoryId || '') === String(categoryFilter) ||
              getCanonicalCategoryKey(product.category) === getCanonicalCategoryKey(selectedCatOpt?.name || categoryFilter)
            )
      const matchesStatus =
        statusFilter === 'all' ? true : (product.status || '').trim().toLowerCase() === statusFilter.trim().toLowerCase()
      const rawApproval = String(product.approvalStatus || product.adminApprovalStatus || '').trim().toLowerCase()
      const approval = ['pending', 'approved', 'rejected'].includes(rawApproval)
        ? rawApproval
        : (['pending', 'approved', 'rejected'].includes(String(product.status || '').trim().toLowerCase()) ? String(product.status).trim().toLowerCase() : '')
      const matchesApproval = approvalFilter === 'all' || approval === approvalFilter

      let matchesDate = true
      if (isDateRangeActive) {
        const ts = getProductTimestamp(product)
        if (!ts) {
          matchesDate = false
        } else {
          if (dateStart) {
            const startMs = new Date(`${dateStart}T00:00:00`).getTime()
            if (!Number.isNaN(startMs) && ts < startMs) matchesDate = false
          }
          if (dateEnd) {
            const endMs = new Date(`${dateEnd}T23:59:59.999`).getTime()
            if (!Number.isNaN(endMs) && ts > endMs) matchesDate = false
          }
        }
      }

      return matchesSearch && matchesCategory && matchesStatus && matchesApproval && matchesDate
    })

    const sorted = [...filtered]
    sorted.sort((a, b) => {
      if (sortBy === 'oldest') {
        return getProductTimestamp(a) - getProductTimestamp(b)
      }
      if (sortBy === 'price_asc') {
        const pa = getProductPricingSummary(a).discountPrice ?? 0
        const pb = getProductPricingSummary(b).discountPrice ?? 0
        return pa - pb
      }
      if (sortBy === 'price_desc') {
        const pa = getProductPricingSummary(a).discountPrice ?? 0
        const pb = getProductPricingSummary(b).discountPrice ?? 0
        return pb - pa
      }
      if (sortBy === 'discount_desc') {
        return getProductPricingSummary(b).discountPercent - getProductPricingSummary(a).discountPercent
      }
      if (sortBy === 'stock_asc') {
        return (Number(a.stock) || 0) - (Number(b.stock) || 0)
      }
      if (sortBy === 'name_asc') {
        return (a.productName || '').localeCompare(b.productName || '')
      }
      return getProductTimestamp(b) - getProductTimestamp(a)
    })
    return sorted
  }, [productsList, searchQuery, categoryFilter, categoryFilterOptions, statusFilter, approvalFilter, isDateRangeActive, dateStart, dateEnd, sortBy])

  // Pagination index slicing
  const paginatedProducts = filteredProducts

  // Reviews stats calculations (memoized)
  const reviewsStats = useMemo(() => {
    const totalReviews = productReviews.length
    if (totalReviews === 0) {
      return {
        averageRating: '0.0',
        totalReviews: 0,
        breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        breakdownPercentages: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        recommendPercent: 0,
      }
    }

    const sumRating = productReviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0)
    const averageRating = (sumRating / totalReviews).toFixed(1)

    const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
    let positiveCount = 0

    productReviews.forEach((r) => {
      const star = Math.max(1, Math.min(5, Math.round(Number(r.rating) || 5)))
      breakdown[star] = (breakdown[star] || 0) + 1
      if (star >= 4) positiveCount++
    })

    const breakdownPercentages = {
      5: Math.round((breakdown[5] / totalReviews) * 100),
      4: Math.round((breakdown[4] / totalReviews) * 100),
      3: Math.round((breakdown[3] / totalReviews) * 100),
      2: Math.round((breakdown[2] / totalReviews) * 100),
      1: Math.round((breakdown[1] / totalReviews) * 100),
    }

    const recommendPercent = Math.round((positiveCount / totalReviews) * 100)

    return {
      averageRating,
      totalReviews,
      breakdown,
      breakdownPercentages,
      recommendPercent,
    }
  }, [productReviews])

  // Filtered and sorted reviews
  const filteredAndSortedReviews = useMemo(() => {
    let list = [...productReviews]

    if (reviewFilterRating !== 'all') {
      const targetStar = Number(reviewFilterRating)
      list = list.filter((r) => Math.round(Number(r.rating) || 0) === targetStar)
    }

    if (reviewSortBy === 'highest') {
      list.sort((a, b) => b.rating - a.rating)
    } else if (reviewSortBy === 'lowest') {
      list.sort((a, b) => a.rating - b.rating)
    } else if (reviewSortBy === 'helpful') {
      list.sort((a, b) => (b.helpfulVotes || 0) - (a.helpfulVotes || 0))
    } else {
      // 'recent' - Newest / user added reviews appear first at the top
      list.sort((a, b) => {
        const aIsUser = a.userCreated || a.date === 'Today' || (typeof a.id === 'string' && a.id.length > 8)
        const bIsUser = b.userCreated || b.date === 'Today' || (typeof b.id === 'string' && b.id.length > 8)
        if (aIsUser && !bIsUser) return -1
        if (!aIsUser && bIsUser) return 1
        if (aIsUser && bIsUser) {
          const aTime = Number((a.id || '').replace(/\D/g, '')) || 0
          const bTime = Number((b.id || '').replace(/\D/g, '')) || 0
          return bTime - aTime
        }
        const aNum = Number((a.id || '').replace(/\D/g, '')) || 0
        const bNum = Number((b.id || '').replace(/\D/g, '')) || 0
        return aNum - bNum
      })
    }

    return list
  }, [productReviews, reviewFilterRating, reviewSortBy])

  // Review interaction handlers
  const handleHelpfulVote = (reviewId) => {
    if (helpfulVotedSet.has(reviewId)) {
      setHelpfulVotedSet(prev => {
        const next = new Set(prev)
        next.delete(reviewId)
        return next
      })
      setProductReviews(prev => {
        const updated = prev.map(r => r.id === reviewId ? { ...r, helpfulVotes: Math.max(0, (r.helpfulVotes || 1) - 1) } : r)
        const prodId = viewedProduct?._id || viewedProduct?.id
        saveStoredProductReviews(prodId, updated)
        return updated
      })
    } else {
      setHelpfulVotedSet(prev => new Set(prev).add(reviewId))
      setProductReviews(prev => {
        const updated = prev.map(r => r.id === reviewId ? { ...r, helpfulVotes: (r.helpfulVotes || 0) + 1 } : r)
        const prodId = viewedProduct?._id || viewedProduct?.id
        saveStoredProductReviews(prodId, updated)
        return updated
      })
      showToast('Thank you for voting this review helpful!', 'success')
    }
  }

  const handleDeleteReview = (reviewId) => {
    if (window.confirm('Are you sure you want to delete this customer review?')) {
      setProductReviews(prev => {
        const updated = prev.filter(r => r.id !== reviewId)
        const prodId = viewedProduct?._id || viewedProduct?.id
        saveStoredProductReviews(prodId, updated)
        return updated
      })
      showToast('Review deleted successfully.', 'success')
    }
  }

  const handleAddReviewSubmit = (e) => {
    e.preventDefault()
    if (!newReviewForm.userName.trim()) {
      setReviewFormError('Please enter reviewer name.')
      return
    }
    if (!newReviewForm.title.trim()) {
      setReviewFormError('Please enter a review headline.')
      return
    }
    if (!newReviewForm.comment.trim()) {
      setReviewFormError('Please write your review feedback.')
      return
    }

    const colorPalettes = ['#8e24aa', '#0284c7', '#059669', '#d97706', '#dc2626', '#4f46e5', '#db2777']
    const randomColor = colorPalettes[Math.floor(Math.random() * colorPalettes.length)]

    const newReview = {
      id: `rev_${Date.now()}`,
      userName: newReviewForm.userName.trim(),
      userAvatarColor: randomColor,
      rating: Number(newReviewForm.rating) || 5,
      title: newReviewForm.title.trim(),
      comment: newReviewForm.comment.trim(),
      date: 'Today',
      variant: viewedProduct?.color ? `Color: ${viewedProduct.color} • Verified Purchase` : 'Verified Purchase',
      helpfulVotes: 0,
      verified: newReviewForm.verified,
      userCreated: true,
    }

    setProductReviews(prev => {
      const updated = [newReview, ...prev]
      const prodId = viewedProduct?._id || viewedProduct?.id
      saveStoredProductReviews(prodId, updated)
      return updated
    })

    setNewReviewForm({
      userName: '',
      rating: 5,
      title: '',
      comment: '',
      verified: true,
    })
    setIsAddingReview(false)
    setReviewFormError('')
    showToast('Customer review added successfully!', 'success')
  }

  // Memoized dynamic feedback highlights for viewed product category
  const categoryHighlights = useMemo(() => {
    return getCategoryFeedbackHighlights(viewedProduct)
  }, [viewedProduct])

  // Reset/sync reviews to match the product's exact category defaults
  const handleResetToCategoryReviews = () => {
    if (!viewedProduct) return
    const defaults = getDefaultReviewsForProduct(viewedProduct)
    setProductReviews(defaults)
    const prodId = viewedProduct?._id || viewedProduct?.id
    saveStoredProductReviews(prodId, defaults)
    showToast(`Reviews refreshed to match ${viewedProduct.category || 'product'} specifications!`, 'success')
  }

  // 1. Render Product Profile View Details

  if (viewedProduct) {
    // Generate variant image slides based on product gallery
    const sliderImages = getContextualProductGallery(viewedProduct)

    const handlePrevSlide = (e) => {
      if (e) e.stopPropagation()
      setActiveSlideIndex(prev => (prev === 0 ? sliderImages.length - 1 : prev - 1))
    }

    const handleNextSlide = (e) => {
      if (e) e.stopPropagation()
      setActiveSlideIndex(prev => (prev === sliderImages.length - 1 ? 0 : prev + 1))
    }

    // Split tags list
    const tagPills = viewedProduct.tag
      ? viewedProduct.tag.split(',').map(t => t.trim())
      : ['Product', 'New']

    return (
      <div className="product-profile-view" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {renderToast()}
        {/* Header section with back chevron button */}
        <div className="form-workspace-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              className="back-circle-btn"
              aria-label="Back to Products list"
              onClick={() => {
                setViewedProduct(null)
                setActiveSlideIndex(0)
                setProductDetailsError(null)
              }}
            >
              <ArrowLeft style={{ width: '18px', height: '18px' }} />
            </button>
            <h2>View Product</h2>
          </div>
          {productDetailsLoading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--primary-color, #8b5cf6)', fontWeight: '600' }}>
              <RotateCw style={{ width: '15px', height: '15px', animation: 'spin 1s linear infinite' }} />
              <span>Fetching live product details...</span>
            </div>
          )}
        </div>

        {productDetailsError && (
          <div style={{ backgroundColor: '#fff3e0', color: '#e65100', padding: '10px 14px', borderRadius: '8px', fontSize: '13px', border: '1px solid #ffe0b2' }}>
            {productDetailsError}
          </div>
        )}

        {/* Double-column profile grid */}
        <div className="form-split-layout">

          {/* Left Column (Image Slider and Details table) */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>

            {/* Image Slider Container with Full-screen click */}
            <div
              className="product-slider-container"
              style={{ position: 'relative', cursor: 'zoom-in' }}
              onClick={() => {
                setIsLightboxOpen(true)
                setZoomLevel(1)
              }}
              title="Click to open full-screen enlarged view"
            >
              {sliderImages.length > 1 && (
                <button
                  type="button"
                  className="slider-nav-btn prev"
                  onClick={handlePrevSlide}
                  title="Previous Image"
                >
                  <ChevronLeft style={{ width: '16px', height: '16px' }} />
                </button>
              )}

              <img
                src={sliderImages[activeSlideIndex] || getProductFallbackImage(viewedProduct)}
                alt={`Product view ${activeSlideIndex + 1}`}
                className="slider-main-img"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src = getProductFallbackImage(viewedProduct);
                }}
              />

              {/* Full Screen Hint Button */}
              <button
                type="button"
                className="slider-fullscreen-btn"
                onClick={(e) => {
                  e.stopPropagation()
                  setIsLightboxOpen(true)
                  setZoomLevel(1)
                }}
                title="Open in Full Screen (Enlarge)"
              >
                <Maximize2 style={{ width: '14px', height: '14px' }} />
                <span>Enlarge</span>
              </button>

              {sliderImages.length > 1 && (
                <button
                  type="button"
                  className="slider-nav-btn next"
                  onClick={handleNextSlide}
                  title="Next Image"
                >
                  <ChevronRight style={{ width: '16px', height: '16px' }} />
                </button>
              )}

              {sliderImages.length > 1 && (
                <div style={{
                  position: 'absolute',
                  bottom: '12px',
                  right: '16px',
                  backgroundColor: 'rgba(0, 0, 0, 0.65)',
                  color: '#ffffff',
                  fontSize: '11px',
                  fontWeight: '600',
                  padding: '3px 8px',
                  borderRadius: '12px',
                  backdropFilter: 'blur(4px)',
                  letterSpacing: '0.5px'
                }}>
                  {activeSlideIndex + 1} / {sliderImages.length}
                </div>
              )}
            </div>

            {/* Thumbnails Row (rendered only when product has multiple images) */}
            {sliderImages.length > 1 && (
              <div className="product-thumbnails-row">
                {sliderImages.map((img, idx) => (
                  <img
                    key={idx}
                    src={img}
                    alt={`Product thumbnail angle ${idx + 1}`}
                    className={`product-thumbnail-item ${idx === activeSlideIndex ? 'active' : ''}`}
                    onClick={() => setActiveSlideIndex(idx)}
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = getProductFallbackImage(viewedProduct);
                    }}
                    title={`View image ${idx + 1}`}
                  />
                ))}
              </div>
            )}

            {/* Full-Screen Enlarged Lightbox Modal */}
            {isLightboxOpen && (
              <div
                className="product-lightbox-overlay"
                onClick={() => {
                  setIsLightboxOpen(false)
                  setZoomLevel(1)
                }}
              >
                <div
                  className="product-lightbox-content"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Lightbox Header Bar */}
                  <div className="product-lightbox-header">
                    <div className="product-lightbox-title-info">
                      <h4>{viewedProduct.name || viewedProduct.productName}</h4>
                      <span>Image {activeSlideIndex + 1} of {sliderImages.length}</span>
                    </div>

                    <div className="product-lightbox-actions">
                      <button
                        type="button"
                        className="lightbox-action-btn"
                        onClick={() => setZoomLevel(prev => (prev >= 2.5 ? 1 : prev + 0.5))}
                        title={zoomLevel > 1 ? "Reset Zoom" : "Zoom In"}
                      >
                        {zoomLevel > 1 ? (
                          <ZoomOut style={{ width: '18px', height: '18px' }} />
                        ) : (
                          <ZoomIn style={{ width: '18px', height: '18px' }} />
                        )}
                        <span style={{ fontSize: '12px', marginLeft: '4px' }}>{Math.round(zoomLevel * 100)}%</span>
                      </button>

                      <button
                        type="button"
                        className="lightbox-action-btn close-btn"
                        onClick={() => {
                          setIsLightboxOpen(false)
                          setZoomLevel(1)
                        }}
                        title="Close Full Screen View"
                      >
                        <X style={{ width: '20px', height: '20px' }} />
                      </button>
                    </div>
                  </div>

                  {/* Lightbox Stage Area */}
                  <div className="product-lightbox-stage">
                    {sliderImages.length > 1 && (
                      <button
                        type="button"
                        className="lightbox-nav-btn prev"
                        onClick={handlePrevSlide}
                        title="Previous Image (Left Arrow)"
                      >
                        <ChevronLeft style={{ width: '28px', height: '28px' }} />
                      </button>
                    )}

                    <div className="product-lightbox-image-box">
                      <img
                        src={sliderImages[activeSlideIndex] || getProductFallbackImage(viewedProduct)}
                        alt={`Full screen product view ${activeSlideIndex + 1}`}
                        className="product-lightbox-image"
                        style={{
                          transform: `scale(${zoomLevel})`,
                          cursor: zoomLevel > 1 ? 'zoom-out' : 'zoom-in'
                        }}
                        onClick={() => setZoomLevel(prev => (prev === 1 ? 1.8 : 1))}
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = getProductFallbackImage(viewedProduct);
                        }}
                      />
                    </div>

                    {sliderImages.length > 1 && (
                      <button
                        type="button"
                        className="lightbox-nav-btn next"
                        onClick={handleNextSlide}
                        title="Next Image (Right Arrow)"
                      >
                        <ChevronRight style={{ width: '28px', height: '28px' }} />
                      </button>
                    )}
                  </div>

                  {/* Lightbox Bottom Thumbnails Row */}
                  {sliderImages.length > 1 && (
                    <div className="product-lightbox-bottom-thumbnails">
                      {sliderImages.map((img, idx) => (
                        <div
                          key={idx}
                          className={`lightbox-thumbnail-box ${idx === activeSlideIndex ? 'active' : ''}`}
                          onClick={() => {
                            setActiveSlideIndex(idx)
                            setZoomLevel(1)
                          }}
                        >
                          <img
                            src={img}
                            alt={`Thumbnail angle ${idx + 1}`}
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.src = getProductFallbackImage(viewedProduct);
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Product Details properties card */}
            <div className="product-props-card">
              <div className="product-props-card-title">Product Details</div>
              <div className="product-props-list">
                <div className="product-prop-row">
                  <span className="product-prop-left">
                    <Layers style={{ width: '15px', height: '15px' }} />
                    Category
                  </span>
                  <span className="product-prop-value">{viewedProduct.categoryId?.name || viewedProduct.category}</span>
                </div>
                <div className="product-prop-row">
                  <span className="product-prop-left">
                    <LayoutGrid style={{ width: '15px', height: '15px' }} />
                    Sub-Category
                  </span>
                  <span className="product-prop-value">{resolveProductSubCategoryName(viewedProduct) || 'N/A'}</span>
                </div>
                <div className="product-prop-row">
                  <span className="product-prop-left">
                    <Tag style={{ width: '15px', height: '15px' }} />
                    Brand
                  </span>
                  <span className="product-prop-value">{viewedProduct.brandName || viewedProduct.brand || 'N/A'}</span>
                </div>
                <div className="product-prop-row">
                  <span className="product-prop-left">
                    <Package style={{ width: '15px', height: '15px' }} />
                    SKU
                  </span>
                  <span className="product-prop-value">
                    {viewedProduct.sku && viewedProduct.sku !== 'N/A' && viewedProduct.sku !== 'NA'
                      ? viewedProduct.sku
                      : `${(viewedProduct.brandName || viewedProduct.brand || viewedProduct.productName || 'SKU').replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase()}-${String(viewedProduct._id || viewedProduct.id || '101').slice(-4).toUpperCase()}`}
                  </span>
                </div>
                <div className="product-prop-row">
                  <span className="product-prop-left">
                    <Palette style={{ width: '15px', height: '15px' }} />
                    Color
                  </span>
                  <span className="product-prop-value">{viewedProduct.color || 'N/A'}</span>
                </div>
                <div className="product-prop-row">
                  <span className="product-prop-left">
                    <Truck style={{ width: '15px', height: '15px', color: 'var(--primary-color, #8b5cf6)' }} />
                    Expected Delivery
                  </span>
                  <span className="product-prop-value" style={{ color: 'var(--primary-dark, #6d28d9)', fontWeight: '700' }}>
                    {viewedProduct.deliveryTime || 'Delivery within 3–5 business days'}
                  </span>
                </div>
                <div className="product-prop-row">
                  <span className="product-prop-left">
                    <Calendar style={{ width: '15px', height: '15px' }} />
                    Added on
                  </span>
                  <span className="product-prop-value">{viewedProduct.joinedOn || '20 April 2026'}</span>
                </div>
              </div>
            </div>

          </div>

          {/* Right Column (Info text, stock metrics, and Additional Information) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>

            {/* Header info name, badge, and price */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
                <h1 style={{ fontSize: '24px', fontWeight: '800', color: '#000000', margin: 0, fontFamily: 'var(--admin-font)' }}>{viewedProduct.productName || viewedProduct.name}</h1>
                <button
                  type="button"
                  className={`vendor-badge ${viewedProduct.status} clickable`}
                  onClick={() => handleToggleProductStatus(viewedProduct)}
                  disabled={statusUpdatingId === (viewedProduct._id || viewedProduct.id)}
                  title={`Click to ${viewedProduct.status === 'active' ? 'Deactivate' : 'Activate'} Product`}
                  style={{
                    padding: '6px 18px',
                    fontSize: '12px',
                    fontWeight: '600',
                    borderRadius: '6px',
                    backgroundColor: viewedProduct.status === 'active' ? '#2e7d32' : viewedProduct.status === 'out-of-stock' ? '#d32f2f' : '#8e24aa',
                    color: '#ffffff',
                    textTransform: 'capitalize',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {statusUpdatingId === (viewedProduct._id || viewedProduct.id) && (
                    <RotateCw style={{ width: '12px', height: '12px', animation: 'spin 1s linear infinite' }} />
                  )}
                  <span>{viewedProduct.status === 'out-of-stock' ? 'Out Of Stock' : viewedProduct.status}</span>
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}>
                <div style={{ fontSize: '22px', fontWeight: '800', color: 'var(--primary-color, #8b5cf6)', fontFamily: 'var(--admin-font)' }}>
                  ₹ {parseInt(viewedProduct.discountPrice !== null && viewedProduct.discountPrice !== undefined ? viewedProduct.discountPrice : viewedProduct.price).toLocaleString()}
                </div>
                {viewedProduct.discountPrice !== null && viewedProduct.discountPrice !== undefined && Number(viewedProduct.discountPrice) < Number(viewedProduct.price) && (
                  <div style={{ fontSize: '15px', color: '#90a4ae', textDecoration: 'line-through', fontWeight: '500' }}>
                    ₹ {parseInt(viewedProduct.price).toLocaleString()}
                  </div>
                )}
              </div>

              {/* Quick Customer Rating Snippet */}
              <div
                onClick={() => {
                  const el = document.getElementById('product-reviews-section')
                  if (el) el.scrollIntoView({ behavior: 'smooth' })
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                  padding: '5px 12px',
                  borderRadius: '6px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  width: 'fit-content',
                  transition: 'background-color 0.15s, border-color 0.15s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#f1f5f9'
                  e.currentTarget.style.borderColor = '#cbd5e1'
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#f8fafc'
                  e.currentTarget.style.borderColor = '#e2e8f0'
                }}
                title="Click to view Customer Reviews & Ratings"
              >
                {renderStarRating(Number(reviewsStats.averageRating), 15)}
                <span style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a', fontFamily: 'var(--admin-font)' }}>
                  {reviewsStats.averageRating}
                </span>
                <span style={{ fontSize: '12px', color: '#64748b', fontFamily: 'var(--admin-font)' }}>
                  ({reviewsStats.totalReviews} {reviewsStats.totalReviews === 1 ? 'review' : 'reviews'})
                </span>
                <span style={{ fontSize: '11px', color: 'var(--primary-color, #8b5cf6)', fontWeight: '700', marginLeft: '4px', fontFamily: 'var(--admin-font)' }}>
                  • View Feedback ↓
                </span>
              </div>

              {/* Expected Delivery Information Card / Banner */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '14px',
                  padding: '12px 16px',
                  borderRadius: '10px',
                  backgroundColor: 'var(--primary-soft, #ede9fe)',
                  border: '1px solid var(--primary-light, #d8c2ff)',
                  marginTop: '4px'
                }}
              >
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '8px',
                    backgroundColor: '#ffffff',
                    border: '1px solid var(--primary-light, #d8c2ff)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--primary-color, #8b5cf6)',
                    flexShrink: 0
                  }}
                >
                  <Truck style={{ width: '20px', height: '20px' }} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '14px', fontWeight: '800', color: 'var(--primary-dark, #6d28d9)', fontFamily: 'var(--admin-font)' }}>
                      {viewedProduct.deliveryTime || 'Delivery within 3–5 business days'}
                    </span>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        color: 'var(--primary-dark, #6d28d9)',
                        backgroundColor: '#ffffff',
                        border: '1px solid var(--primary-light, #d8c2ff)',
                        padding: '2px 8px',
                        borderRadius: '12px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <Clock style={{ width: '10px', height: '10px' }} /> Fast Delivery
                    </span>
                  </div>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', fontFamily: 'var(--admin-font)' }}>
                    Doorstep delivery with real-time courier tracking & live updates.
                  </span>
                </div>
              </div>

              {/* Description */}
              <div style={{ marginTop: '8px' }}>
                <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-dark)', display: 'block', marginBottom: '6px', fontFamily: 'var(--admin-font)' }}>Description</span>
                {(() => {
                  const rawDesc = viewedProduct.description || viewedProduct.desc || ''
                  if (!stripRichTextHtml(rawDesc)) {
                    return <p className="product-rich-description product-rich-description-empty">No description provided.</p>
                  }
                  const cleanHtml = sanitizeDescriptionHtml(rawDesc)
                  if (/<[a-z][\s\S]*>/i.test(cleanHtml)) {
                    return (
                      <div
                        className="product-rich-description"
                        dangerouslySetInnerHTML={{ __html: cleanHtml }}
                      />
                    )
                  }
                  return <p className="product-rich-description" style={{ whiteSpace: 'pre-wrap' }}>{rawDesc}</p>
                })()}
              </div>
            </div>

            {/* Twin Stock / Sales cards */}
            <div style={{ display: 'flex', gap: '16px', width: '100%' }}>
              <div className="prod-stats-card">
                <span className="prod-stats-value">{viewedProduct.stock}</span>
                <span className="prod-stats-label">Stock</span>
              </div>
              <div className="prod-stats-card">
                <span className="prod-stats-value">{viewedProduct.sales ?? 0}</span>
                <span className="prod-stats-label">Sales</span>
              </div>
            </div>

            {/* Additional Information Card */}
            <div className="form-section-card" style={{ margin: 0, padding: '24px', backgroundColor: '#ffffff', border: '1px solid var(--border-light)', boxShadow: '0 10px 30px rgba(0, 0, 0, 0.06)', transition: 'transform 0.2s, box-shadow 0.2s' }} onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 12px 35px rgba(0, 0, 0, 0.1)'; }} onMouseLeave={(e) => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 10px 30px rgba(0, 0, 0, 0.06)'; }}>
              <div className="additional-info-title" style={{ fontSize: '14px', marginBottom: '16px', paddingBottom: '8px', borderBottom: '1px solid #eee', fontWeight: '700', color: '#000000', fontFamily: 'var(--admin-font)' }}>
                Additional Information
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', display: 'block', marginBottom: '8px', fontFamily: 'var(--admin-font)' }}>Tag</span>
                  <div className="tags-container" style={{ margin: 0 }}>
                    {tagPills.map((pill, idx) => (
                      <span key={idx} className="tag-pill-badge">{pill}</span>
                    ))}
                  </div>
                </div>

                <div>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', display: 'block', marginBottom: '4px', fontFamily: 'var(--admin-font)' }}>Return Policy</span>
                  <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-dark)', fontFamily: 'var(--admin-font)' }}>{viewedProduct.returnPolicy || '7 Days Replacement'}</span>
                </div>

                <div>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', display: 'block', marginBottom: '4px', fontFamily: 'var(--admin-font)' }}>Expected Delivery Time</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Truck style={{ width: '14px', height: '14px', color: 'var(--primary-color, #8b5cf6)' }} />
                    <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--primary-dark, #6d28d9)', fontFamily: 'var(--admin-font)' }}>
                      {viewedProduct.deliveryTime || 'Delivery within 3–5 business days'}
                    </span>
                  </div>
                </div>

                <div>
                  <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', display: 'block', marginBottom: '4px', fontFamily: 'var(--admin-font)' }}>Availability</span>
                  <span className={`avail-status-tag ${viewedProduct.stock > 0 ? 'in-stock' : 'out-of-stock'}`} style={{ fontFamily: 'var(--admin-font)' }}>
                    {viewedProduct.stock > 0 ? 'In Stock' : 'Out of Stock'}
                  </span>
                </div>

                {/* Vendor Details */}
                {(viewedProduct.vendor || viewedProduct.vendorEmail || viewedProduct.vendorPhone) && (
                  <div style={{ borderTop: '1px solid #f1f3f4', paddingTop: '12px' }}>
                    <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', display: 'block', marginBottom: '6px', fontFamily: 'var(--admin-font)' }}>Vendor Details</span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-dark)', fontFamily: 'var(--admin-font)' }}>
                        {viewedProduct.vendor}
                      </span>
                      {viewedProduct.vendorEmail && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#607d8b' }}>
                          <Mail style={{ width: '13px', height: '13px' }} />
                          <span>{viewedProduct.vendorEmail}</span>
                        </div>
                      )}
                      {viewedProduct.vendorPhone && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#607d8b' }}>
                          <Phone style={{ width: '13px', height: '13px' }} />
                          <span>{viewedProduct.vendorPhone}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {Array.isArray(viewedProduct.variants) && viewedProduct.variants.length > 0 && (
              <div className="form-section-card variant-view-card">
                <div className="additional-info-title variant-view-header" style={{ fontSize: '14px', marginBottom: '12px', paddingBottom: '8px', borderBottom: '1px solid #eee', fontWeight: '700', color: '#000000', fontFamily: 'var(--admin-font)' }}>
                  <span>Product Variants ({viewedProduct.variants.length})</span>
                  <button
                    type="button"
                    className="variant-secondary-btn"
                    onClick={() => {
                      const target = viewedProduct
                      setViewedProduct(null)
                      handleOpenEdit(target)
                    }}
                  >
                    <Edit style={{ width: '13px', height: '13px' }} />
                    <span>Manage Variants</span>
                  </button>
                </div>
                <div className="variant-table-scroll">
                  <table className="variant-pricing-table">
                    <thead>
                      <tr>
                        <th>Variant</th>
                        <th>SKU</th>
                        <th>Price (₹)</th>
                        <th>Stock</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewedProduct.variants.map((v, idx) => {
                        const populatedSize = v?.sizeId && typeof v.sizeId === 'object' ? v.sizeId : null
                        const populatedColor = v?.colorId && typeof v.colorId === 'object' ? v.colorId : null
                        const sizeLabel = populatedSize?.size || populatedSize?.name || v.size || v.sizeName || ''
                        const colorLabel = populatedColor?.colorName || populatedColor?.name || v.colorName || v.color || ''
                        const colorHex = populatedColor?.colorCode || populatedColor?.code || v.colorCode || ''
                        const colorGallery = collectColorImageList(populatedColor, (u) => getFullImageUrl(u) || u).length > 0
                          ? collectColorImageList(populatedColor, (u) => getFullImageUrl(u) || u)
                          : collectColorImageList(v, (u) => getFullImageUrl(u) || u)
                        const stockVal = v.stockQuantity ?? v.stock ?? 0
                        const priceVal = v.finalPrice ?? v.price ?? 0
                        const isActiveVar = v.isActive !== false
                        return (
                          <tr key={v._id || v.sku || idx} className={!isActiveVar ? 'variant-row-inactive' : ''}>
                            <td>
                              <div className="variant-label-cell">
                                {sizeLabel && <span className="variant-size-tag">{sizeLabel}</span>}
                                {colorLabel && (
                                  <span className="variant-color-tag">
                                    {colorHex && (
                                      <span className="variant-color-dot" style={{ backgroundColor: colorHex }} />
                                    )}
                                    <span>{colorLabel}</span>
                                  </span>
                                )}
                                {colorGallery.length > 0 && (
                                  <button
                                    type="button"
                                    className="variant-view-gallery-pill"
                                    onClick={() => handleOpenColorPreview(colorLabel, colorHex, colorGallery, 0)}
                                    title={`Preview ${colorGallery.length} image(s) for ${colorLabel || 'color'}`}
                                  >
                                    <img src={colorGallery[0]} alt={colorLabel || 'Color'} />
                                    <span>{colorGallery.length} img{colorGallery.length === 1 ? '' : 's'}</span>
                                  </button>
                                )}
                              </div>
                            </td>
                            <td><code className="variant-sku-code">{v.sku || '—'}</code></td>
                            <td>₹{Number(priceVal).toLocaleString()}</td>
                            <td>{stockVal}</td>
                            <td>
                              <span className={`variant-status-badge ${isActiveVar ? 'active' : 'inactive'}`}>
                                {isActiveVar ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {Array.isArray(viewedProduct.colors) && viewedProduct.colors.some(c => collectColorImageList(c, (u) => getFullImageUrl(u) || u).length > 0) && (
                  <div className="variant-view-colors-galleries">
                    <div className="variant-view-colors-title">Color-Specific Image Galleries</div>
                    <div className="variant-view-colors-grid">
                      {viewedProduct.colors.map((c, cIdx) => {
                        const cImgs = collectColorImageList(c, (u) => getFullImageUrl(u) || u)
                        if (cImgs.length === 0) return null
                        const cName = c.colorName || c.name || `Color ${cIdx + 1}`
                        const cHex = c.colorCode || c.code || '#000000'
                        return (
                          <div key={c._id || c.id || cIdx} className="variant-view-color-group">
                            <div className="variant-view-color-label">
                              <span className="variant-color-dot" style={{ backgroundColor: normalizeHexColor(cHex) }} />
                              <span>{cName}</span>
                              <span className="variant-count-badge">{cImgs.length}</span>
                            </div>
                            <div className="variant-view-color-thumbs">
                              {cImgs.map((imgUrl, iIdx) => (
                                <button
                                  key={`${cName}-${iIdx}`}
                                  type="button"
                                  className="variant-view-thumb-btn"
                                  onClick={() => handleOpenColorPreview(cName, cHex, cImgs, iIdx)}
                                  title={`Preview ${cName} image ${iIdx + 1}`}
                                >
                                  <img src={imgUrl} alt={`${cName} ${iIdx + 1}`} />
                                </button>
                              ))}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

          </div>

        </div>

        {/* ========================================================================= */}
        {/* DEDICATED CUSTOMER REVIEWS & RATINGS SECTION */}
        {/* ========================================================================= */}
        <div id="product-reviews-section" className="product-reviews-section-card">
          {/* Header */}
          <div className="reviews-section-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div className="reviews-header-icon-box">
                <Star style={{ width: '22px', height: '22px', color: 'var(--primary-color, #8b5cf6)', fill: 'var(--primary-color, #8b5cf6)' }} />
              </div>
              <div>
                <h3 className="reviews-section-title">Customer Reviews & Ratings</h3>
                <p className="reviews-section-subtitle">
                  Verified customer feedback, ratings breakdown, and product satisfaction metrics
                </p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                className="btn-add-review-trigger"
                style={{ background: '#f8fafc', color: '#475569', border: '1px solid #cbd5e1' }}
                onClick={handleResetToCategoryReviews}
                title="Reset reviews to match product's exact category"
              >
                <RotateCw style={{ width: '15px', height: '15px' }} />
                <span>Reset Defaults</span>
              </button>
              <button
                type="button"
                className="btn-add-review-trigger"
                onClick={() => {
                  setIsAddingReview(prev => !prev)
                  setReviewFormError('')
                }}
              >
                <Plus style={{ width: '16px', height: '16px' }} />
                <span>{isAddingReview ? 'Close Form' : 'Write a Review'}</span>
              </button>
            </div>
          </div>

          {/* Inline Add Review Form */}
          {isAddingReview && (
            <div className="add-review-box-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
                  Add Customer Review for {viewedProduct.productName || viewedProduct.name}
                </h4>
                <button
                  type="button"
                  onClick={() => setIsAddingReview(false)}
                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}
                >
                  <X style={{ width: '18px', height: '18px' }} />
                </button>
              </div>

              {reviewFormError && (
                <div style={{ backgroundColor: '#fee2e2', color: '#b91c1c', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: '600' }}>
                  {reviewFormError}
                </div>
              )}

              <form onSubmit={handleAddReviewSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                      Customer / Reviewer Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Ramesh Patel"
                      value={newReviewForm.userName}
                      onChange={(e) => setNewReviewForm({ ...newReviewForm, userName: e.target.value })}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                      Star Rating *
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                      {[1, 2, 3, 4, 5].map((starVal) => (
                        <button
                          type="button"
                          key={starVal}
                          onClick={() => setNewReviewForm({ ...newReviewForm, rating: starVal })}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            cursor: 'pointer',
                            padding: '2px',
                            display: 'flex',
                            alignItems: 'center',
                          }}
                          title={`${starVal} Star${starVal > 1 ? 's' : ''}`}
                        >
                          <Star
                            style={{
                              width: '24px',
                              height: '24px',
                              fill: starVal <= newReviewForm.rating ? '#f59e0b' : 'none',
                              color: starVal <= newReviewForm.rating ? '#f59e0b' : '#cbd5e1',
                            }}
                          />
                        </button>
                      ))}
                      <span style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a', marginLeft: '6px' }}>
                        {newReviewForm.rating} / 5 Stars
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                    Review Headline / Title *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Great build quality, highly recommended!"
                    value={newReviewForm.title}
                    onChange={(e) => setNewReviewForm({ ...newReviewForm, title: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                    Detailed Feedback *
                  </label>
                  <textarea
                    rows="3"
                    placeholder="Write honest customer experience with this product..."
                    value={newReviewForm.comment}
                    onChange={(e) => setNewReviewForm({ ...newReviewForm, comment: e.target.value })}
                    style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', resize: 'vertical' }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    id="verified_buyer_chk"
                    checked={newReviewForm.verified}
                    onChange={(e) => setNewReviewForm({ ...newReviewForm, verified: e.target.checked })}
                    style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                  />
                  <label htmlFor="verified_buyer_chk" style={{ fontSize: '12px', fontWeight: '600', color: '#334155', cursor: 'pointer' }}>
                    Mark as Verified Purchase
                  </label>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => setIsAddingReview(false)}
                    style={{ padding: '8px 16px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', fontSize: '13px', fontWeight: '600', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    style={{ padding: '8px 18px', borderRadius: '6px', border: 'none', background: 'var(--primary-color, #8b5cf6)', color: '#ffffff', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
                  >
                    Submit Review
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Reviews Overview Grid: 3 Cards */}
          <div className="reviews-overview-grid">
            {/* Card 1: Score & Recommendation */}
            <div className="review-stat-card score-box">
              <div className="overall-score-number">{reviewsStats.averageRating}</div>
              <div className="stars-row-lg">
                {renderStarRating(Number(reviewsStats.averageRating), 22)}
              </div>
              <div className="score-subtext">
                Based on {reviewsStats.totalReviews} verified {reviewsStats.totalReviews === 1 ? 'rating' : 'ratings'}
              </div>
              <div className="recommendation-pill">
                <Sparkles style={{ width: '14px', height: '14px' }} />
                <span>{reviewsStats.recommendPercent}% of customers recommend</span>
              </div>
            </div>

            {/* Card 2: Rating Breakdown Bars */}
            <div className="review-stat-card">
              <div className="breakdown-title">Rating Breakdown</div>
              <div className="rating-bars-list">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = reviewsStats.breakdown[star] || 0
                  const pct = reviewsStats.breakdownPercentages[star] || 0
                  const isActive = reviewFilterRating === star

                  return (
                    <div
                      key={star}
                      className={`rating-bar-row ${isActive ? 'active-filter' : ''}`}
                      onClick={() => setReviewFilterRating(prev => (prev === star ? 'all' : star))}
                      title={`Click to filter ${star} star reviews (${count})`}
                    >
                      <div className="star-level-label">
                        <span>{star}</span>
                        <Star style={{ width: '13px', height: '13px', fill: '#f59e0b', color: '#f59e0b' }} />
                      </div>
                      <div className="rating-track">
                        <div
                          className="rating-fill"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: star >= 4 ? 'var(--primary-color, #8b5cf6)' : star === 3 ? '#f59e0b' : '#ef4444',
                          }}
                        />
                      </div>
                      <div className="star-count-label">
                        {count} ({pct}%)
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Card 3: Key Feedback Highlights */}
            <div className="review-stat-card">
              <div className="breakdown-title">Feedback Highlights</div>
              <div className="highlights-list">
                {categoryHighlights.map((hl, hIdx) => (
                  <div key={hIdx} className="highlight-item">
                    <span className="highlight-pill success">{hl.percent}%</span>
                    <div>
                      <span className="highlight-name">{hl.name}</span>
                      <span className="highlight-desc">{hl.desc}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Filter & Sort Bar */}
          <div className="reviews-filter-bar">
            <div className="reviews-filter-tabs">
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Filter style={{ width: '13px', height: '13px' }} /> Filter:
              </span>
              {['all', 5, 4, 3, 2, 1].map((fVal) => (
                <button
                  key={fVal}
                  type="button"
                  className={`filter-tab-pill ${reviewFilterRating === fVal ? 'active' : ''}`}
                  onClick={() => setReviewFilterRating(fVal)}
                >
                  {fVal === 'all' ? `All (${reviewsStats.totalReviews})` : `${fVal} Stars (${reviewsStats.breakdown[fVal] || 0})`}
                </button>
              ))}
            </div>

            <div className="reviews-sort-container">
              <span className="sort-label">Sort by:</span>
              <select
                className="reviews-sort-select"
                value={reviewSortBy}
                onChange={(e) => setReviewSortBy(e.target.value)}
              >
                <option value="recent">Most Recent</option>
                <option value="highest">Highest Rating</option>
                <option value="lowest">Lowest Rating</option>
                <option value="helpful">Most Helpful</option>
              </select>
            </div>
          </div>

          {/* Reviews Feed List */}
          <div className="reviews-feed-container">
            {filteredAndSortedReviews.length === 0 ? (
              <div className="no-reviews-box">
                <MessageSquare style={{ width: '36px', height: '36px', color: '#94a3b8', marginBottom: '10px' }} />
                <p style={{ margin: '0 0 4px 0', fontSize: '15px', fontWeight: '700', color: '#334155' }}>
                  No reviews match the selected filter
                </p>
                <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
                  Try clearing the star filter or be the first to submit a review!
                </p>
                {reviewFilterRating !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setReviewFilterRating('all')}
                    style={{ marginTop: '14px', padding: '6px 14px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', cursor: 'pointer', fontSize: '12px', fontWeight: '600' }}
                  >
                    Show All Reviews
                  </button>
                )}
              </div>
            ) : (
              filteredAndSortedReviews.map((rev) => {
                const initials = rev.userName
                  ? rev.userName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()
                  : 'U'
                const isVoted = helpfulVotedSet.has(rev.id)

                return (
                  <div key={rev.id} className="review-card-item">
                    <div className="review-user-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div
                          className="reviewer-avatar"
                          style={{
                            backgroundColor: rev.userAvatarColor ? `${rev.userAvatarColor}18` : '#f1f5f9',
                            color: rev.userAvatarColor || '#8e24aa',
                            border: `1.5px solid ${rev.userAvatarColor || '#8e24aa'}40`,
                          }}
                        >
                          {initials}
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span className="reviewer-name">{rev.userName}</span>
                            {rev.verified && (
                              <span className="verified-buyer-badge">
                                <CheckCircle2 style={{ width: '12px', height: '12px' }} /> Verified Buyer
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '3px' }}>
                            <div className="stars-row-sm">
                              {renderStarRating(rev.rating, 13)}
                            </div>
                            <span className="review-date-text">• {rev.date}</span>
                            {rev.variant && (
                              <span className="review-variant-text">• {rev.variant}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="btn-delete-review"
                        title="Delete this review"
                        onClick={() => handleDeleteReview(rev.id)}
                      >
                        <Trash2 style={{ width: '15px', height: '15px' }} />
                      </button>
                    </div>

                    <h5 className="review-title-text">{rev.title}</h5>
                    <p className="review-comment-text">{rev.comment}</p>

                    <div className="review-card-footer">
                      <button
                        type="button"
                        className={`btn-helpful-vote ${isVoted ? 'voted' : ''}`}
                        onClick={() => handleHelpfulVote(rev.id)}
                      >
                        <ThumbsUp style={{ width: '13px', height: '13px' }} />
                        <span>Helpful ({rev.helpfulVotes || 0})</span>
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>
    )
  }


  // 2. Render Add / Edit Form View
  if (isAdding) {
    return (
      <div className="admin-form-panel product-form-panel">
        {renderToast()}
        <div className="form-workspace-header">
          <button
            className="back-circle-btn"
            aria-label="Back to Products list"
            onClick={() => {
              setIsAdding(false)
              setEditingProduct(null)
              handleResetForm()
            }}
          >
            <ArrowLeft style={{ width: '18px', height: '18px' }} />
          </button>
          <h2>{editingProduct ? 'Edit Product' : 'Add New Product'}</h2>
        </div>

        {/* Form Error Banner */}
        {formError && (
          <div className="product-form-error-banner">
            <AlertCircle style={{ width: '18px', height: '18px', flexShrink: 0 }} />
            <span><strong>Error:</strong> {formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          {/* Uploader Image container - Full Width at Top */}
          <div className="form-section-card product-upload-card">
            <span className="image-upload-label" style={{ marginBottom: '12px', display: 'block', fontWeight: '600' }}>
              Upload Product Images <span style={{ color: '#e53935' }}>*</span>
            </span>
            <input
              type="file"
              ref={fileInputRef}
              style={{ display: 'none' }}
              multiple
              accept="image/*"
              onChange={handleImageChange}
            />

            <div
              className={`dropzone-area clickable product-dropzone ${fieldErrors.image ? 'input-error' : ''}`}
              onClick={handleImageClick}
              style={{
                border: fieldErrors.image ? '2px dashed #e53935' : '2px dashed #90caf9',
                backgroundColor: fieldErrors.image ? '#fff5f5' : '#f5faff',
              }}
            >
              <Upload style={{ width: '28px', height: '28px', color: fieldErrors.image ? '#e53935' : '#1976d2', marginBottom: '8px' }} />
              <div style={{ fontSize: '14px', fontWeight: '600', color: fieldErrors.image ? '#e53935' : '#1976d2' }}>Click to Upload Product Images</div>
              <div style={{ fontSize: '12px', color: fieldErrors.image ? '#e53935' : '#90a4ae', marginTop: '4px' }}>PNG, JPG, JPEG up to 5MB (Compulsory)</div>
            </div>

            {fieldErrors.image && (
              <span className="field-validation-error" style={{ marginTop: '8px' }}>
                <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                {fieldErrors.image}
              </span>
            )}

            {/* Uploaded Images Preview list */}
            {formData.imagePreviews.length > 0 && (
              <div className="product-image-preview-grid">
                {formData.imagePreviews.map((preview, index) => (
                  <div key={index} className="product-image-preview-item">
                    <img
                      src={getFullImageUrl(preview) || preview}
                      alt={`upload-${index}`}
                      onError={(e) => {
                        e.target.src = getProductFallbackImage({ productName: formData.name, category: formData.category }) || 'https://via.placeholder.com/150'
                      }}
                    />
                    <button
                      type="button"
                      className="product-image-remove-btn"
                      aria-label={`Remove image ${index + 1}`}
                      onClick={() => {
                        setFormData(prev => {
                          const updatedPreviews = prev.imagePreviews.filter((_, i) => i !== index)
                          const updatedFiles = prev.imageFiles ? prev.imageFiles.filter((_, i) => i !== index) : []
                          if (updatedPreviews.length === 0) {
                            setFieldErrors(fe => ({ ...fe, image: 'Product image is required. Please upload at least one image.' }))
                          }
                          return {
                            ...prev,
                            imagePreviews: updatedPreviews,
                            imageFiles: updatedFiles
                          }
                        })
                      }}
                    >
                      <X style={{ width: '12px', height: '12px' }} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Form Two Column inputs layout */}
          <div className="form-grid-2col product-form-grid">

            {/* Product Name */}
            <div className="form-field-item">
              <label htmlFor="product-name">Product Name <span style={{ color: '#ef4444' }}>*</span></label>
              <input
                id="product-name"
                type="text"
                placeholder="Enter Product Name (e.g. iPhone 15)"
                value={formData.name}
                onChange={handleNameChange}
                onBlur={handleNameBlur}
                className={fieldErrors.name ? 'input-error' : ''}
              />
              {fieldErrors.name && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {fieldErrors.name}
                </span>
              )}
            </div>

            {/* Brand */}
            <div className="form-field-item">
              <label htmlFor="product-brand">Brand Name <span style={{ color: '#ef4444' }}>*</span></label>
              <input
                id="product-brand"
                type="text"
                placeholder="Enter Brand Name (e.g. Apple)"
                value={formData.brand}
                onChange={handleBrandChange}
                onBlur={handleBrandBlur}
                className={fieldErrors.brand ? 'input-error' : ''}
              />
              {fieldErrors.brand && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {fieldErrors.brand}
                </span>
              )}
            </div>

            {/* SKU */}
            <div className="form-field-item">
              <label htmlFor="product-sku">SKU (Stock Keeping Unit) <span style={{ color: '#ef4444' }}>*</span></label>
              <input
                id="product-sku"
                type="text"
                placeholder="e.g. IPH15-128"
                value={formData.sku}
                onChange={handleSkuChange}
                onBlur={handleSkuBlur}
                className={fieldErrors.sku ? 'input-error' : ''}
              />
              {fieldErrors.sku && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {fieldErrors.sku}
                </span>
              )}
            </div>

            {/* Color */}
            <div className="form-field-item">
              <label htmlFor="product-color">Color</label>
              <input
                id="product-color"
                type="text"
                placeholder="e.g. Black, Silver, Blue"
                value={formData.color}
                onChange={handleColorChange}
                onBlur={handleColorBlur}
                className={fieldErrors.color ? 'input-error' : ''}
              />
              {fieldErrors.color && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {fieldErrors.color}
                </span>
              )}
            </div>

            {/* Actual Price */}
            <div className="form-field-item">
              <label htmlFor="product-price">Actual Price (₹) <span style={{ color: '#ef4444' }}>*</span></label>
              <input
                id="product-price"
                type="number"
                min="0"
                step="any"
                placeholder="Enter Actual Price in INR"
                value={formData.price}
                onChange={handlePriceChange}
                onBlur={handlePriceBlur}
                className={fieldErrors.price ? 'input-error' : ''}
              />
              {fieldErrors.price && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {fieldErrors.price}
                </span>
              )}
            </div>

            {/* Discount Percentage & Auto-Calculated Discounted Price */}
            <div className="form-field-item product-discount-field">
              <label htmlFor="product-discount-percent">Discount Percentage (%)</label>
              <input
                id="product-discount-percent"
                type="number"
                min="0"
                max="100"
                step="any"
                placeholder="Enter Discount Percentage (0 - 100)"
                value={formData.discountPercent}
                onChange={handleDiscountPercentChange}
                onBlur={handleDiscountPercentBlur}
                className={fieldErrors.discountPercent ? 'input-error' : ''}
              />
              <div className="calculated-discount-price-box" aria-live="polite">
                <div className="calculated-discount-price-row">
                  <label htmlFor="product-calculated-discount-price" className="calculated-discount-label">
                    Discounted Price (INR)
                  </label>
                  <input
                    id="product-calculated-discount-price"
                    type="text"
                    readOnly
                    tabIndex={-1}
                    value={calculatedPricing.discountedPrice !== null ? formatInrPrice(calculatedPricing.discountedPrice) : '—'}
                    className="calculated-discount-readonly-input"
                  />
                </div>
                {calculatedPricing.hasValidPrice && calculatedPricing.discountAmount !== null && calculatedPricing.discountPercent > 0 && (
                  <span className="calculated-discount-breakdown">
                    Discount Amount: {formatInrPrice(calculatedPricing.discountAmount)} ({calculatedPricing.discountPercent}% OFF)
                  </span>
                )}
              </div>
              {fieldErrors.discountPercent && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {fieldErrors.discountPercent}
                </span>
              )}
            </div>

            {/* Stock */}
            <div className="form-field-item">
              <label htmlFor="product-stock">Stock Quantity <span style={{ color: '#ef4444' }}>*</span></label>
              <input
                id="product-stock"
                type="number"
                min="0"
                step="1"
                placeholder="Enter Available Stock"
                value={formData.stock}
                onChange={handleStockChange}
                onBlur={handleStockBlur}
                className={fieldErrors.stock ? 'input-error' : ''}
              />
              {fieldErrors.stock && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {fieldErrors.stock}
                </span>
              )}
            </div>

            {/* Category Dropdown */}
            <div className="form-field-item">
              <label htmlFor="product-category">Category <span style={{ color: '#ef4444' }}>*</span></label>
              <select
                id="product-category"
                value={formData.category}
                onChange={handleCategoryChange}
                onBlur={handleCategoryBlur}
                className={fieldErrors.category ? 'input-error' : ''}
              >
                <option value="">Select Category</option>
                {categoriesList.map(c => (
                  <option key={c.id || c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
              {fieldErrors.category && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {fieldErrors.category}
                </span>
              )}
            </div>

            {/* Parent Category Dropdown */}
            <div className="form-field-item">
              <label htmlFor="product-parent-category">Parent Category <span style={{ color: '#ef4444' }}>*</span></label>
              <select
                id="product-parent-category"
                value={formData.parentCategoryId}
                onChange={handleParentCategoryChange}
                onBlur={handleParentCategoryBlur}
                disabled={!formData.categoryId || parentCategoriesLoading}
                className={fieldErrors.parentCategoryId ? 'input-error' : ''}
              >
                <option value="">
                  {!formData.categoryId
                    ? 'Select Category first'
                    : (parentCategoriesLoading
                      ? 'Loading parent categories...'
                      : (parentCategories.length === 0 ? 'No parent categories found' : 'Select Parent Category'))}
                </option>
                {parentCategories.map(pc => {
                  const pcId = String(pc._id || pc.id)
                  return (
                    <option key={pcId} value={pcId}>
                      {pc.name || pc.categoryName || pc.title}
                    </option>
                  )
                })}
              </select>
              {fieldErrors.parentCategoryId && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {fieldErrors.parentCategoryId}
                </span>
              )}
            </div>

            {/* Subcategory Dropdown */}
            <div className="form-field-item">
              <label htmlFor="product-sub-category">Subcategory <span style={{ color: '#ef4444' }}>*</span></label>
              <select
                id="product-sub-category"
                value={formData.subCategoryId}
                onChange={handleSubCategoryChange}
                onBlur={handleSubCategoryBlur}
                disabled={!formData.parentCategoryId || subcategoriesLoading}
                className={fieldErrors.subCategoryId ? 'input-error' : ''}
              >
                <option value="">
                  {!formData.parentCategoryId
                    ? 'Select Parent Category first'
                    : (subcategoriesLoading
                      ? 'Loading subcategories...'
                      : (subcategories.length === 0 ? 'No subcategories found' : 'Select Subcategory'))}
                </option>
                {subcategories.map(sc => {
                  const scId = String(sc._id || sc.id)
                  return (
                    <option key={scId} value={scId}>
                      {sc.name || sc.subcategoryName || sc.title}
                    </option>
                  )
                })}
              </select>
              {fieldErrors.subCategoryId && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {fieldErrors.subCategoryId}
                </span>
              )}
              {taxonomyError && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {taxonomyError}
                </span>
              )}
            </div>
            {/* Tags */}
            <div className="form-field-item">
              <label htmlFor="product-tag">Tags</label>
              <input
                id="product-tag"
                type="text"
                placeholder="Comma separated tags e.g. Wireless, Bluetooth"
                value={formData.tag}
                onChange={handleTagChange}
                onBlur={handleTagBlur}
                className={fieldErrors.tag ? 'input-error' : ''}
              />
              {fieldErrors.tag && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {fieldErrors.tag}
                </span>
              )}
            </div>

            {/* Return Policy Dropdown */}
            <div className="form-field-item">
              <label htmlFor="product-return-policy">Return Policy</label>
              <select
                id="product-return-policy"
                value={formData.returnPolicy}
                onChange={handleReturnPolicyChange}
                onBlur={handleReturnPolicyBlur}
                className={fieldErrors.returnPolicy ? 'input-error' : ''}
              >
                <option value="">Select Return Policy</option>
                {RETURN_POLICY_OPTIONS.map((policyOpt) => (
                  <option key={policyOpt} value={policyOpt}>
                    {policyOpt}
                  </option>
                ))}
                {formData.returnPolicy && !RETURN_POLICY_OPTIONS.includes(formData.returnPolicy) && (
                  <option value={formData.returnPolicy}>{formData.returnPolicy}</option>
                )}
              </select>
              {fieldErrors.returnPolicy && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {fieldErrors.returnPolicy}
                </span>
              )}
            </div>

            {/* Initial Rating Dropdown */}
            <div className="form-field-item">
              <label htmlFor="product-initial-rating">Initial Rating <span style={{ color: '#ef4444' }}>*</span></label>
              <select
                id="product-initial-rating"
                value={formData.initialRating}
                onChange={handleInitialRatingChange}
                onBlur={handleInitialRatingBlur}
                required
                className={fieldErrors.initialRating ? 'input-error' : ''}
              >
                <option value="">Select Initial Rating</option>
                {INITIAL_RATING_OPTIONS.map((ratingOpt) => (
                  <option key={ratingOpt} value={ratingOpt}>
                    {ratingOpt} ★
                  </option>
                ))}
              </select>
              {fieldErrors.initialRating && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {fieldErrors.initialRating}
                </span>
              )}
            </div>

            {/* Estimated Delivery Time */}
            <div className="form-field-item form-field-full">
              <label htmlFor="product-delivery-time">Estimated Delivery Time</label>
              <input
                id="product-delivery-time"
                type="text"
                placeholder="e.g. Delivery within 3–5 business days"
                value={formData.deliveryTime}
                onChange={handleDeliveryTimeChange}
              />
            </div>

            {/* Shipping Weight */}
            <div className="form-field-item">
              <label htmlFor="product-weight-kg">Shipping Weight (kg)</label>
              <input
                id="product-weight-kg"
                type="number"
                min="0.01"
                step="0.01"
                placeholder="e.g. 0.5"
                value={formData.weightKg}
                onChange={(e) => setFormData(prev => ({ ...prev, weightKg: e.target.value }))}
              />
            </div>

            {/* Shipping Dimensions */}
            <div className="form-field-item product-dimensions-field">
              <label>Package Dimensions L × B × H (cm)</label>
              <div className="product-dimensions-grid">
                <input
                  type="number"
                  min="1"
                  step="0.1"
                  placeholder="L (cm)"
                  aria-label="Package Length (cm)"
                  value={formData.lengthCm}
                  onChange={(e) => setFormData(prev => ({ ...prev, lengthCm: e.target.value }))}
                />
                <input
                  type="number"
                  min="1"
                  step="0.1"
                  placeholder="B (cm)"
                  aria-label="Package Breadth (cm)"
                  value={formData.breadthCm}
                  onChange={(e) => setFormData(prev => ({ ...prev, breadthCm: e.target.value }))}
                />
                <input
                  type="number"
                  min="1"
                  step="0.1"
                  placeholder="H (cm)"
                  aria-label="Package Height (cm)"
                  value={formData.heightCm}
                  onChange={(e) => setFormData(prev => ({ ...prev, heightCm: e.target.value }))}
                />
              </div>
            </div>

          </div>

          {/* Optional Product Variants Section */}
          <div className="form-section-card variant-section-card">
            <div className="variant-section-header">
              <div>
                <h3>Product Variants (Optional)</h3>
                <p>Enable sizes, colors, or size-color combinations with custom pricing, stock, and SKUs.</p>
              </div>
              <div className="variant-toggle-group">
                {editingProduct && isMongoObjectId(String(editingProduct._id || editingProduct.id || '')) && (
                  <button
                    type="button"
                    className="variant-secondary-btn"
                    onClick={() => syncEditingVariantsFromApi(editingProduct._id || editingProduct.id, { showSuccessToast: true })}
                    disabled={variantsSyncing}
                    title="Fetch latest sizes, colors & variants from server"
                  >
                    <RotateCw style={{ width: '13px', height: '13px', animation: variantsSyncing ? 'spin 1s linear infinite' : 'none' }} />
                    <span>{variantsSyncing ? 'Syncing…' : 'Sync Variants'}</span>
                  </button>
                )}
                <label className={`variant-toggle-pill ${variantState.enableSize ? 'active' : ''}`}>
                  <input
                    type="checkbox"
                    checked={variantState.enableSize}
                    onChange={(e) => handleToggleEnableSize(e.target.checked)}
                  />
                  <span>Enable Size</span>
                </label>
                <label className={`variant-toggle-pill ${variantState.enableColor ? 'active' : ''}`}>
                  <input
                    type="checkbox"
                    checked={variantState.enableColor}
                    onChange={(e) => handleToggleEnableColor(e.target.checked)}
                  />
                  <span>Enable Color</span>
                </label>
              </div>
            </div>

            {variantError && (
              <div className="variant-error-banner" role="alert">
                <AlertCircle style={{ width: '16px', height: '16px', flexShrink: 0 }} />
                <span>{variantError}</span>
              </div>
            )}

            {!variantState.enableSize && !variantState.enableColor && (
              <div className="variant-inactive-hint">
                Neither Size nor Color is enabled. Product will be saved as a standard single-SKU listing.
              </div>
            )}

            {/* 1. Size Options & Additional Pricing */}
            {variantState.enableSize && (
              <div className="variant-subpanel">
                <div className="variant-subpanel-header">
                  <h4>Size Options</h4>
                  <div className="variant-custom-size-bar">
                    <input
                      type="text"
                      placeholder="Add custom size (e.g. 3XL, UK 8, 256GB)"
                      value={customSizeInput}
                      onChange={(e) => setCustomSizeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleAddCustomSize()
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="variant-secondary-btn"
                      onClick={handleAddCustomSize}
                    >
                      <Plus style={{ width: '14px', height: '14px' }} />
                      <span>Add Size</span>
                    </button>
                  </div>
                </div>

                <div className="variant-size-checkboxes">
                  {variantState.availableSizes.map((sizeName) => {
                    const isChecked = variantState.selectedSizes.some(s => s.name === sizeName)
                    return (
                      <label
                        key={sizeName}
                        className={`variant-size-chip ${isChecked ? 'selected' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleSizeOption(sizeName)}
                        />
                        <span>{sizeName}</span>
                      </label>
                    )
                  })}
                </div>

                {variantState.selectedSizes.length > 0 && (
                  <div className="variant-size-pricing-grid">
                    {variantState.selectedSizes.map((sz) => (
                      <div key={sz.name} className="variant-size-price-card">
                        <span className="variant-size-tag">{sz.name}</span>
                        <div className="variant-addon-input-wrap">
                          <label htmlFor={`size-add-${sz.name}`}>Additional Price (+₹)</label>
                          <input
                            id={`size-add-${sz.name}`}
                            type="number"
                            min="0"
                            step="any"
                            value={sz.additionalPrice}
                            onChange={(e) => handleSizeAdditionalPriceChange(sz.name, e.target.value)}
                            placeholder="0"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 2. Color Options, Additional Pricing & Separate Images */}
            {variantState.enableColor && (
              <div className="variant-subpanel">
                <div className="variant-subpanel-header">
                  <h4>Color Options ({variantState.colors.length})</h4>
                  <button
                    type="button"
                    className="variant-secondary-btn"
                    onClick={handleAddColorVariant}
                  >
                    <Plus style={{ width: '14px', height: '14px' }} />
                    <span>Add Color</span>
                  </button>
                </div>

                <div className="variant-colors-list">
                  {variantState.colors.map((col, idx) => {
                    const isEditingExistingProduct = Boolean(editingProduct && isMongoObjectId(String(editingProduct._id || editingProduct.id || '')))
                    const isSavedColor = isMongoObjectId(String(col._id || col.id || ''))
                    const isColorBusy = colorActionId === col.id
                    return (
                    <div key={col.id} className={`variant-color-card ${col.isActive === false ? 'variant-color-inactive' : ''}`}>
                      <div className="variant-color-card-top">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span className="variant-color-index">Color #{idx + 1}</span>
                          {isSavedColor && (
                            <span className={`variant-status-badge ${col.isActive !== false ? 'active' : 'inactive'}`}>
                              {col.isActive !== false ? 'Active' : 'Inactive'}
                            </span>
                          )}
                        </div>
                        <div className="variant-color-card-actions">
                          {isEditingExistingProduct && (
                            <button
                              type="button"
                              className="variant-api-save-btn"
                              onClick={() => handleSaveColorApi(col)}
                              disabled={isColorBusy}
                              title={isSavedColor ? 'Update this color via API' : 'Add this color to product via API'}
                            >
                              <Check style={{ width: '13px', height: '13px' }} />
                              <span>{isColorBusy ? 'Saving…' : (isSavedColor ? 'Save Color' : 'Add Color')}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="variant-remove-color-btn"
                            onClick={() => (isEditingExistingProduct && isSavedColor ? handleDeleteColorApi(col) : handleRemoveColorVariant(col.id))}
                            disabled={isColorBusy}
                            title={isEditingExistingProduct && isSavedColor ? 'Deactivate / Delete color from product' : 'Remove Color'}
                          >
                            <Trash2 style={{ width: '14px', height: '14px' }} />
                            <span>{isEditingExistingProduct && isSavedColor ? 'Deactivate' : 'Remove'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="variant-color-fields">
                        <div className="form-field-item">
                          <label htmlFor={`color-name-${col.id}`}>Color Name <span style={{ color: '#ef4444' }}>*</span></label>
                          <input
                            id={`color-name-${col.id}`}
                            type="text"
                            placeholder="e.g. Midnight Black"
                            value={col.name}
                            onChange={(e) => handleColorVariantFieldChange(col.id, 'name', e.target.value)}
                          />
                        </div>

                        <div className="form-field-item">
                          <label htmlFor={`color-hex-${col.id}`}>Color Code</label>
                          <div className="variant-color-picker-row">
                            <input
                              type="color"
                              value={normalizeHexColor(col.code)}
                              onChange={(e) => handleColorVariantFieldChange(col.id, 'code', e.target.value)}
                              aria-label={`Pick color for ${col.name || `Color ${idx + 1}`}`}
                              className="variant-native-color-input"
                            />
                            <input
                              id={`color-hex-${col.id}`}
                              type="text"
                              value={col.code}
                              onChange={(e) => handleColorVariantFieldChange(col.id, 'code', e.target.value)}
                              onBlur={(e) => handleColorVariantFieldChange(col.id, 'code', normalizeHexColor(e.target.value))}
                              placeholder="#000000"
                              maxLength={7}
                            />
                          </div>
                        </div>

                        <div className="form-field-item">
                          <label htmlFor={`color-price-${col.id}`}>Additional Price (+₹)</label>
                          <input
                            id={`color-price-${col.id}`}
                            type="number"
                            min="0"
                            step="any"
                            placeholder="0"
                            value={col.additionalPrice}
                            onChange={(e) => handleColorVariantFieldChange(col.id, 'additionalPrice', e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="variant-color-images-row">
                        <div className="variant-color-upload-controls">
                          <label className="variant-color-upload-btn">
                            <Upload style={{ width: '14px', height: '14px' }} />
                            <span>Upload Color Images</span>
                            <input
                              type="file"
                              multiple
                              accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                              onChange={(e) => handleColorImagesUpload(col.id, e)}
                            />
                          </label>
                          <span className="variant-color-upload-hint">
                            JPG, JPEG, PNG, WebP (up to 5MB each) • Drag or use arrows to reorder
                          </span>
                        </div>

                        {colorImageErrors[col.id] && (
                          <span className="field-validation-error" role="alert">
                            <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                            {colorImageErrors[col.id]}
                          </span>
                        )}

                        {Array.isArray(col.images) && col.images.length > 0 ? (
                          <div className="variant-color-thumbs">
                            {col.images.map((imgUrl, imgIdx) => {
                              const displaySrc = getFullImageUrl(imgUrl) || imgUrl
                              const totalImgs = col.images.length
                              const isDraggingThis = colorDragInfo?.colorId === col.id && colorDragInfo?.fromIndex === imgIdx
                              return (
                              <div
                                key={`${col.id}-img-${imgIdx}`}
                                className={`variant-color-thumb-card ${imgIdx === 0 ? 'is-primary' : ''} ${isDraggingThis ? 'is-dragging' : ''}`}
                                draggable={totalImgs > 1}
                                onDragStart={() => setColorDragInfo({ colorId: col.id, fromIndex: imgIdx })}
                                onDragOver={(e) => {
                                  if (colorDragInfo?.colorId === col.id) {
                                    e.preventDefault()
                                  }
                                }}
                                onDrop={(e) => {
                                  e.preventDefault()
                                  if (colorDragInfo?.colorId === col.id && colorDragInfo.fromIndex !== imgIdx) {
                                    handleMoveColorImage(col.id, colorDragInfo.fromIndex, imgIdx)
                                  }
                                  setColorDragInfo(null)
                                }}
                                onDragEnd={() => setColorDragInfo(null)}
                              >
                                <div
                                  className="variant-color-thumb-img-wrap"
                                  onClick={() => handleOpenColorPreview(col.name || `Color #${idx + 1}`, col.code, col.images, imgIdx)}
                                  title="Click to preview full image"
                                >
                                  <img
                                    src={displaySrc}
                                    alt={`${col.name || 'Color'} preview ${imgIdx + 1}`}
                                  />
                                  <span className="variant-color-img-badge">
                                    {imgIdx === 0 ? 'Primary' : `#${imgIdx + 1}`}
                                  </span>
                                </div>
                                <div className="variant-color-thumb-toolbar">
                                  <button
                                    type="button"
                                    className="variant-thumb-tool-btn"
                                    onClick={() => handleOpenColorPreview(col.name || `Color #${idx + 1}`, col.code, col.images, imgIdx)}
                                    title="Preview image"
                                    aria-label={`Preview ${col.name || 'color'} image ${imgIdx + 1}`}
                                  >
                                    <Eye style={{ width: '12px', height: '12px' }} />
                                  </button>
                                  <button
                                    type="button"
                                    className="variant-thumb-tool-btn"
                                    disabled={imgIdx === 0}
                                    onClick={() => handleMoveColorImage(col.id, imgIdx, imgIdx - 1)}
                                    title="Move image left"
                                    aria-label={`Move image ${imgIdx + 1} left`}
                                  >
                                    <ChevronLeft style={{ width: '12px', height: '12px' }} />
                                  </button>
                                  <button
                                    type="button"
                                    className="variant-thumb-tool-btn"
                                    disabled={imgIdx === totalImgs - 1}
                                    onClick={() => handleMoveColorImage(col.id, imgIdx, imgIdx + 1)}
                                    title="Move image right"
                                    aria-label={`Move image ${imgIdx + 1} right`}
                                  >
                                    <ChevronRight style={{ width: '12px', height: '12px' }} />
                                  </button>
                                  <button
                                    type="button"
                                    className="variant-thumb-tool-btn danger"
                                    onClick={() => handleRemoveColorImage(col.id, imgIdx)}
                                    title="Remove image"
                                    aria-label={`Remove ${col.name || 'color'} image ${imgIdx + 1}`}
                                  >
                                    <Trash2 style={{ width: '12px', height: '12px' }} />
                                  </button>
                                </div>
                              </div>
                              )
                            })}
                          </div>
                        ) : (
                          <span className="variant-color-no-img">No separate images uploaded for this color (default product images will be used as fallback)</span>
                        )}
                      </div>
                    </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* 3. Variant Pricing & Combinations Table */}
            {variantRows.length > 0 && (() => {
              const isEditingExistingProduct = Boolean(editingProduct && isMongoObjectId(String(editingProduct._id || editingProduct.id || '')))
              return (
              <div className="variant-subpanel">
                <div className="variant-subpanel-header">
                  <h4>
                    {variantState.enableSize && variantState.enableColor
                      ? 'Variant Combinations (Size × Color)'
                      : (variantState.enableSize ? 'Size Variants' : 'Color Variants')}
                  </h4>
                  <span className="variant-count-badge">{variantRows.length} variant{variantRows.length === 1 ? '' : 's'}</span>
                </div>

                <div className="variant-table-scroll">
                  <table className="variant-pricing-table">
                    <thead>
                      <tr>
                        <th>Variant</th>
                        <th>Auto Price</th>
                        <th>Final Price (₹) <span style={{ color: '#ef4444' }}>*</span></th>
                        <th>Stock <span style={{ color: '#ef4444' }}>*</span></th>
                        <th>SKU <span style={{ color: '#ef4444' }}>*</span></th>
                        {isEditingExistingProduct && <th>Status</th>}
                        {isEditingExistingProduct && <th>Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {variantRows.map((row) => {
                        const rowErr = variantRowErrors[row.key] || {}
                        const isSavedVariant = isMongoObjectId(String(row.variantId || ''))
                        const isRowBusy = variantActionKey === row.key
                        const isRowActive = row.isActive !== false
                        return (
                          <tr key={row.key} className={!isRowActive ? 'variant-row-inactive' : ''}>
                            <td>
                              <div className="variant-label-cell">
                                {row.size && <span className="variant-size-tag">{row.size}</span>}
                                {row.colorName !== undefined && variantState.enableColor && (
                                  <span className="variant-color-tag">
                                    <span
                                      className="variant-color-dot"
                                      style={{ backgroundColor: normalizeHexColor(row.colorCode) }}
                                    />
                                    <span>{row.colorName || 'Unnamed Color'}</span>
                                  </span>
                                )}
                              </div>
                            </td>
                            <td>
                              <span className="variant-auto-price">₹{row.autoPrice}</span>
                            </td>
                            <td>
                              <div className="variant-cell-input-group">
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  value={row.finalPrice}
                                  onChange={(e) => handleVariantRowFieldChange(row.key, 'finalPrice', e.target.value)}
                                  className={rowErr.finalPrice ? 'input-error' : ''}
                                />
                                {row.priceOverridden && (
                                  <button
                                    type="button"
                                    className="variant-reset-auto-btn"
                                    onClick={() => handleResetVariantPriceToAuto(row.key)}
                                    title="Reset to Base + Additional Price"
                                  >
                                    Auto
                                  </button>
                                )}
                              </div>
                              {rowErr.finalPrice && <span className="variant-cell-error">{rowErr.finalPrice}</span>}
                            </td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={row.stock}
                                onChange={(e) => handleVariantRowFieldChange(row.key, 'stock', e.target.value)}
                                className={rowErr.stock ? 'input-error' : ''}
                              />
                              {rowErr.stock && <span className="variant-cell-error">{rowErr.stock}</span>}
                            </td>
                            <td>
                              <input
                                type="text"
                                value={row.sku}
                                onChange={(e) => handleVariantRowFieldChange(row.key, 'sku', e.target.value)}
                                className={rowErr.sku ? 'input-error' : ''}
                                maxLength={40}
                              />
                              {rowErr.sku && <span className="variant-cell-error">{rowErr.sku}</span>}
                            </td>
                            {isEditingExistingProduct && (
                              <td>
                                {isSavedVariant ? (
                                  <button
                                    type="button"
                                    className={`variant-status-toggle-btn ${isRowActive ? 'active' : 'inactive'}`}
                                    disabled={isRowBusy}
                                    onClick={() => handleUpdateSingleVariantApi(row, !isRowActive)}
                                    title="Toggle variant active/inactive status"
                                  >
                                    {isRowActive ? 'Active' : 'Inactive'}
                                  </button>
                                ) : (
                                  <span className="variant-status-badge new">Unsaved</span>
                                )}
                              </td>
                            )}
                            {isEditingExistingProduct && (
                              <td>
                                <div className="variant-row-actions">
                                  {isSavedVariant ? (
                                    <>
                                      <button
                                        type="button"
                                        className="variant-row-save-btn"
                                        onClick={() => handleUpdateSingleVariantApi(row)}
                                        disabled={isRowBusy}
                                        title="Save variant price, stock & SKU"
                                      >
                                        <Check style={{ width: '13px', height: '13px' }} />
                                        <span>{isRowBusy ? '…' : 'Save'}</span>
                                      </button>
                                      <button
                                        type="button"
                                        className="variant-row-delete-btn"
                                        onClick={() => handleDeleteSingleVariantApi(row)}
                                        disabled={isRowBusy}
                                        title="Delete or deactivate variant"
                                      >
                                        <Trash2 style={{ width: '13px', height: '13px' }} />
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      className="variant-row-save-btn"
                                      onClick={() => handleAddSingleVariantApi(row)}
                                      disabled={isRowBusy}
                                      title="Add this variant to product"
                                    >
                                      <Plus style={{ width: '13px', height: '13px' }} />
                                      <span>{isRowBusy ? '…' : 'Add'}</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            )}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              )
            })()}
          </div>

          {/* Description */}
          <div className="form-field-item product-description-field">
            <label htmlFor="product-desc">Product Description</label>
            <div
              id="product-desc"
              className={`product-desc-rte-wrap ${fieldErrors.desc ? 'input-error' : ''}`}
              onBlur={handleDescBlur}
            >
              <RichTextEditor
                value={formData.desc}
                onChange={handleDescChange}
                placeholder="Provide a detailed description of the product (features, specs, materials, care instructions)..."
                minHeight="240px"
                preserveRichStyles={false}
              />
            </div>
            {fieldErrors.desc && (
              <span className="field-validation-error">
                <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                {fieldErrors.desc}
              </span>
            )}
          </div>

          {/* Active Status toggle */}
          <div className="status-toggle-wrapper product-status-toggle-wrapper">
            <div
              className={`status-toggle-container ${formData.isActive ? 'active' : ''}`}
              onClick={() => setFormData(prev => ({ ...prev, isActive: !prev.isActive }))}
            >
              <div className="status-toggle-pill">
                <span className="status-toggle-text">
                  {formData.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
            </div>
          </div>

          {/* Form Actions */}
          <div className="form-actions-row product-form-actions">
            <button
              type="button"
              className="btn-reset-white"
              onClick={handleResetForm}
              disabled={formLoading}
            >
              Reset
            </button>
            <button
              type="submit"
              className="btn-save-green"
              disabled={formLoading}
            >
              {formLoading
                ? (editingProduct ? 'Saving Changes...' : 'Creating Product...')
                : (editingProduct ? 'Save Changes' : 'Save Product')}
            </button>
          </div>
        </form>
      </div>
    )
  }


  // 3. Default List View
  const totalCount = summary?.totalProducts ?? unfilteredProductStats?.totalProducts ?? '—'
  const activeCount = summary?.activeProducts ?? unfilteredProductStats?.activeProducts ?? '—'
  const inactiveCount = summary?.inactiveProducts ?? unfilteredProductStats?.inactiveProducts ?? '—'
  const outOfStockCount = summary?.outOfStockProducts ?? unfilteredProductStats?.outOfStockProducts ?? '—'
  const categoryCount = summary?.totalCategories ?? totalCategoryCount ?? '—'
  const activeCategoryCount = summary?.activeCategories ?? '—'
  const hasProductCounts = Boolean(summary || unfilteredProductStats)
  const topCategoryName = summary
    ? (summary.topCategory?.name || '—')
    : 'Unavailable'

  const stats = [
    {
      id: 'total',
      filterVal: 'all',
      label: 'Total Products',
      value: totalCount,
      icon: Package,
      background: '#dee0ff',
      pill: 'All Items ↗',
      subtitle: totalCount === '—' ? 'Count unavailable' : `${totalCount} items in catalogue`,
      color: '#1e1b4b',
      iconColor: '#8b5cf6'
    },
    {
      id: 'active',
      filterVal: 'active',
      label: 'Active Products',
      value: activeCount,
      icon: DollarSign,
      background: '#edf6de',
      pill: summary?.livePercentage == null ? 'Unavailable' : `${summary.livePercentage}% Live ↗`,
      subtitle: hasProductCounts ? `${activeCount} of ${totalCount} items selling` : 'Count unavailable',
      color: '#166534',
      iconColor: '#16a34a'
    },
    {
      id: 'inactive',
      filterVal: 'inactive',
      label: 'Inactive Products',
      value: inactiveCount,
      icon: EyeOff,
      background: '#e8eaf0',
      pill: 'Not Live ↗',
      subtitle: hasProductCounts ? 'Not currently available in your store' : 'Count unavailable',
      color: '#334155',
      iconColor: '#64748b'
    },
    {
      id: 'outofstock',
      filterVal: 'out-of-stock',
      label: 'Out Of Stock',
      value: outOfStockCount,
      icon: RotateCw,
      background: '#ffeaea',
      pill: 'Optimal ↗',
      subtitle: hasProductCounts ? `${outOfStockCount} items out of stock` : 'Count unavailable',
      color: '#991b1b',
      iconColor: '#ef4444'
    },
    {
      id: 'category',
      filterVal: 'category',
      label: 'Total Categories',
      value: categoryCount,
      icon: LayoutGrid,
      background: '#def7e8',
      pill: `Top: ${topCategoryName} ↗`,
      subtitle: summary
        ? `Across ${activeCategoryCount} active of ${categoryCount} categories`
        : (totalCategoryCount == null ? 'Category count unavailable' : `${categoryCount} categories`),
      color: '#065f46',
      iconColor: '#10b981'
    }
  ]

  return (
    <div className="product-management-view" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {renderToast()}
      {/* Title Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: '800', marginBottom: '2px', color: '#0f172a' }}>Products</h1>
        </div>
      </div>

      {/* Error Alert Banner */}
      {fetchError && (
        <div style={{
          backgroundColor: '#ffebee',
          color: '#c62828',
          padding: '12px 16px',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '14px',
          border: '1px solid #ffcdd2',
          flexWrap: 'wrap',
          gap: '8px'
        }}>
          <span><strong>Notice:</strong> {fetchError.includes('jwt expired') ? 'Login session expired. Please log in again to sync live data.' : fetchError}</span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setFetchError(null)}
              style={{
                backgroundColor: '#fff',
                color: '#c62828',
                border: '1px solid #c62828',
                padding: '6px 12px',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: '600'
              }}
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={() => {
                fetchProducts()
                fetchUnfilteredProductStats()
              }}
              style={{
                backgroundColor: '#c62828',
                color: '#fff',
                border: 'none',
                padding: '6px 12px',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: '600'
              }}
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Section Tracker: PRODUCT STATISTICS + Sync Stats */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
        <span style={{ fontSize: '12px', fontWeight: '800', letterSpacing: '0.6px', textTransform: 'uppercase', color: '#64748b' }}>
          PRODUCT STATISTICS
        </span>
        <button
          type="button"
          onClick={() => {
            fetchProducts()
            fetchUnfilteredProductStats()
            fetchCategories()
          }}
          disabled={loading}
          style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '13px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
          title="Sync Statistics"
        >
          <RotateCw style={{ width: '14px', height: '14px', animation: loading ? 'spin 1s linear infinite' : 'none' }} />
          <span>Sync Stats</span>
        </button>
      </div>

      {/* Stats Cards Row matching the ShopNow4u design */}
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))', gap: '18px' }}>
        {stats.map((stat) => {
          const Icon = stat.icon
          const isActive = stat.filterVal === 'category' ? false : statusFilter === stat.filterVal
          return (
            <div
              key={stat.id}
              className={`stat-card-shopnow clickable ${isActive ? 'active-filter' : ''}`}
              style={{
                backgroundColor: '#ffffff',
                border: isActive ? '1.5px solid #a36da6' : '1px solid #eef2f6',
                borderRadius: '18px',
                padding: '18px 22px',
                minHeight: '98px',
                display: 'flex',
                flexDirection: 'column',
                gap: '5px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: isActive ? '0 6px 16px rgba(163,109,166,0.15)' : '0 2px 8px rgba(0,0,0,0.02)'
              }}
              onClick={() => {
                if (stat.filterVal !== 'category') {
                  setStatusFilter(stat.filterVal)
                  setCurrentPage(1)
                }
              }}
              title={`Click to filter by ${stat.label}`}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: '2px' }}>
                <div style={{ backgroundColor: '#a36da6', color: '#ffffff', width: '54px', height: '54px', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 6px rgba(163,109,166,0.22)' }}>
                  <Icon style={{ width: '26px', height: '26px' }} />
                </div>
                {stat.pill && (
                  <span style={{ backgroundColor: '#f8fafc', color: '#64748b', fontSize: '11px', fontWeight: '600', padding: '3px 10px', borderRadius: '9999px', border: '1px solid #e2e8f0', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    {stat.pill}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '14px', fontWeight: '500', color: '#64748b', marginTop: '2px', textAlign: 'left' }}>
                {stat.label}
              </div>
              <div style={{ fontSize: '28px', fontWeight: '700', color: '#0f172a', lineHeight: 1.2, textAlign: 'left' }}>
                {stat.value}
              </div>
              {stat.subtitle && (
                <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textAlign: 'left' }}>
                  {stat.subtitle}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* All Products Header Row with Add Product Button */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: '800', color: '#0f172a' }}>All Products</h2>
        <button
          className="edit-profile-btn"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 22px',
            backgroundColor: '#8b5cf6',
            color: '#ffffff',
            borderRadius: '10px',
            fontWeight: '700',
            fontSize: '14px',
            border: 'none',
            cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(139, 92, 246, 0.3)'
          }}
          onClick={() => {
            setEditingProduct(null)
            handleResetForm()
            setIsAdding(true)
          }}
        >
          <Plus style={{ width: '16px', height: '16px', strokeWidth: 2.5 }} />
          Add Product
        </button>
      </div>

      {/* Products Table Card */}
      <div className="dashboard-card-panel products-table-card" style={{ borderRadius: '16px', padding: '24px', paddingBottom: selectedProductIds.size > 0 ? '80px' : '24px' }}>
        {/* Table Filters */}
        <div className="table-filter-bar" style={{ marginBottom: '20px' }}>
          <div className="table-search-wrapper">
            <Search />
            <input
              type="text"
              placeholder="Search product..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
            />
          </div>

          <div className="product-table-filters-right" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
            {/* Category Filter */}
            <div className="product-filter-select-wrapper" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <select
                className="status-select category-select-input"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value)
                  setCurrentPage(1)
                }}
                style={{
                  width: '165px',
                  maxWidth: '165px',
                  minWidth: '140px',
                  paddingRight: '30px',
                  textOverflow: 'ellipsis',
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  cursor: 'pointer'
                }}
                title="Filter by Category"
              >
                <option value="all">Select Category</option>
                {categoryFilterOptions.map(c => (
                  <option key={c.id} value={c.id} title={c.name}>
                    {c.name && c.name.length > 22 ? `${c.name.slice(0, 22)}...` : c.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="product-filter-chevron" style={{ position: 'absolute', right: '10px', pointerEvents: 'none', width: '14px', height: '14px', color: '#64748b' }} />
            </div>

            {/* Status Filter */}
            <div className="product-filter-select-wrapper" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <select
                className="status-select status-select-input"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setCurrentPage(1)
                }}
                style={{
                  width: '145px',
                  maxWidth: '145px',
                  minWidth: '130px',
                  paddingRight: '30px',
                  textTransform: 'capitalize',
                  textOverflow: 'ellipsis',
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  cursor: 'pointer'
                }}
                title="Filter by Status"
              >
                <option value="all">Select Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="out-of-stock">Out Of Stock</option>
              </select>
              <ChevronDown className="product-filter-chevron" style={{ position: 'absolute', right: '10px', pointerEvents: 'none', width: '14px', height: '14px', color: '#64748b' }} />
            </div>

            {/* Approval Filter */}
            {/* Product approval filter */}
            <div className="product-filter-select-wrapper" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <select
                className="status-select status-select-input"
                value={approvalFilter}
                onChange={(e) => {
                  setApprovalFilter(e.target.value)
                  setCurrentPage(1)
                }}
                style={{
                  width: '155px',
                  maxWidth: '155px',
                  minWidth: '140px',
                  paddingRight: '30px',
                  textTransform: 'capitalize',
                  textOverflow: 'ellipsis',
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  cursor: 'pointer'
                }}
                title="Filter by Approval Status"
              >
                <option value="all">All Approvals</option>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </select>
              <ChevronDown className="product-filter-chevron" style={{ position: 'absolute', right: '10px', pointerEvents: 'none', width: '14px', height: '14px', color: '#64748b' }} />
            </div>

            {/* Sort By Dropdown */}
            <div className="product-filter-select-wrapper" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <select
                className="status-select sort-select-input"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value)
                  setCurrentPage(1)
                }}
                aria-label="Sort products"
                title="Sort products"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="discount_desc">Highest Discount</option>
                <option value="stock_asc">Lowest Stock</option>
                <option value="name_asc">Name: A to Z</option>
              </select>
              <ChevronDown className="product-filter-chevron" style={{ position: 'absolute', right: '10px', pointerEvents: 'none', width: '14px', height: '14px', color: '#64748b' }} />
            </div>

            {/* Date Range Filter */}
            <div className="product-date-range-wrapper" ref={dateRangeRef}>
              <button
                type="button"
                className={`product-date-range-btn ${isDateRangeActive ? 'active' : ''}`}
                onClick={() => setShowDatePopover(prev => !prev)}
                title="Filter by Date Range"
              >
                <Calendar size={15} />
                <span>{getProductDateRangeLabel()}</span>
                {isDateRangeActive ? (
                  <span
                    className="product-date-clear-icon"
                    role="button"
                    aria-label="Clear date range"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleProductDatePreset('all')
                      setShowDatePopover(false)
                    }}
                  >
                    <X size={13} />
                  </span>
                ) : (
                  <ChevronDown size={14} style={{ color: '#64748b' }} />
                )}
              </button>

              {showDatePopover && (
                <div className="product-date-popover" onClick={(e) => e.stopPropagation()}>
                  <div className="product-date-presets">
                    {[
                      { id: 'all', label: 'All Dates' },
                      { id: 'today', label: 'Today' },
                      { id: 'last7', label: 'Last 7 Days' },
                      { id: 'thisMonth', label: 'This Month' }
                    ].map(p => (
                      <button
                        key={p.id}
                        type="button"
                        className={`product-date-chip ${datePreset === p.id ? 'active' : ''}`}
                        onClick={() => {
                          handleProductDatePreset(p.id)
                          if (p.id !== 'all') setShowDatePopover(false)
                        }}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <div className="product-date-inputs">
                    <label>
                      From
                      <input
                        type="date"
                        value={dateStart}
                        onChange={(e) => {
                          setDateStart(e.target.value)
                          setDatePreset('custom')
                          setCurrentPage(1)
                        }}
                      />
                    </label>
                    <label>
                      To
                      <input
                        type="date"
                        value={dateEnd}
                        onChange={(e) => {
                          setDateEnd(e.target.value)
                          setDatePreset('custom')
                          setCurrentPage(1)
                        }}
                      />
                    </label>
                  </div>
                  <div className="product-date-popover-footer">
                    <button
                      type="button"
                      className="product-date-reset-btn"
                      onClick={() => {
                        handleProductDatePreset('all')
                        setShowDatePopover(false)
                      }}
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      className="product-date-apply-btn"
                      onClick={() => setShowDatePopover(false)}
                    >
                      Apply
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <BulkDeleteBar
          selectedCount={selectedProductIds.size}
          itemLabel="product"
          pluralLabel="products"
          loading={bulkDeleteLoading}
          onDeleteConfirm={handleBulkDeleteProducts}
          onClear={() => setSelectedProductIds(new Set())}
        />

        {/* Products Table */}
        <div className="admins-table-wrapper products-table-wrapper">
          <table className="admins-table products-table">
            <thead>
              <tr>
                <th className="col-check">
                  <input
                    type="checkbox"
                    className="table-bulk-checkbox"
                    aria-label="Select all products on this page"
                    checked={paginatedProducts.length > 0 && paginatedProducts.every(p => selectedProductIds.has(String(p._id || p.id)))}
                    onChange={(e) => {
                      const checked = e.target.checked
                      setSelectedProductIds(prev => {
                        const next = new Set(prev)
                        paginatedProducts.forEach(p => {
                          const key = String(p._id || p.id || '')
                          if (!key) return
                          if (checked) next.add(key)
                          else next.delete(key)
                        })
                        return next
                      })
                    }}
                  />
                </th>
                <th className="col-sr">Sr.No.</th>
                <th className="col-img">Product Image</th>
                <th className="col-name">Product Name</th>
                <th className="col-vendor">Vendor</th>
                <th className="col-cat">Category</th>
                <th className="col-subcat">Sub-Category</th>
                <th className="col-price">Actual Price</th>
                <th className="col-disc-pct">Discount %</th>
                <th className="col-disc-price">Discount Price</th>
                <th className="col-stock">Stock</th>
                <th className="col-status">Status</th>
                <th className="col-approval">Approval</th>
                <th className="col-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="14" style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                      <RotateCw style={{ width: '18px', height: '18px', animation: 'spin 1s linear infinite' }} />
                      <span>Loading products...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedProducts.length > 0 ? (
                paginatedProducts.map((product) => {
                  const pricing = getProductPricingSummary(product)
                  const stockVal = product.stock !== '' && product.stock !== undefined && product.stock !== null ? Number(product.stock) : null
                  const prodRowKey = String(product._id || product.id || '')
                  return (
                  <tr key={product._id || product.id}>
                    <td className="col-check">
                      <input
                        type="checkbox"
                        className="table-bulk-checkbox"
                        aria-label={`Select ${product.productName || 'product'}`}
                        checked={selectedProductIds.has(prodRowKey)}
                        onChange={() => {
                          if (!prodRowKey) return
                          setSelectedProductIds(prev => {
                            const next = new Set(prev)
                            if (next.has(prodRowKey)) next.delete(prodRowKey)
                            else next.add(prodRowKey)
                            return next
                          })
                        }}
                      />
                    </td>
                    <td className="col-sr" style={{ fontWeight: '500', color: '#64748b' }}>{product.serialNumber ?? '—'}</td>
                    <td className="col-img">
                      <div className="product-thumb-box">
                        <div
                          className="product-thumbnail-img"
                          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}
                        >
                          <Package style={{ width: '20px', height: '20px' }} />
                        </div>
                        {product.image && (
                          <img
                            src={getFullImageUrl(product.image)}
                            alt={product.productName || 'Product'}
                            className="product-thumbnail-img"
                            style={{ position: 'absolute', inset: 0 }}
                            onError={(e) => { e.currentTarget.style.display = 'none' }}
                          />
                        )}
                      </div>
                    </td>
                    <td className="col-name">
                      <span
                        className="table-link-name product-name-cell-text"
                        onClick={() => handleViewProduct(product)}
                        title={product.productName || '—'}
                      >
                        {product.productName || '—'}
                      </span>
                    </td>
                    <td className="col-vendor" title={product.vendorName || ''}>{product.vendorName || '—'}</td>
                    <td className="col-cat" title={product.categoryName || ''}>{product.categoryName || '—'}</td>
                    <td className="col-subcat" title={resolveProductSubCategoryName(product) || ''}>{resolveProductSubCategoryName(product) || '—'}</td>
                    <td className="col-price" style={{ fontWeight: '700', color: 'var(--text-dark, #0f172a)' }}>
                      {pricing.actualPrice !== null ? `₹${pricing.actualPrice.toLocaleString('en-IN')}` : '—'}
                    </td>
                    <td className="col-disc-pct">
                      <span className={`product-discount-pct-badge ${pricing.discountPercent > 0 ? '' : 'none'}`}>
                        {pricing.discountPercent}%
                      </span>
                    </td>
                    <td className="col-disc-price" style={{ fontWeight: '700', color: 'var(--text-dark, #0f172a)' }}>
                      {pricing.discountPrice !== null ? `₹${pricing.discountPrice.toLocaleString('en-IN')}` : '—'}
                    </td>
                    <td className="col-stock" style={{ fontWeight: '600', color: stockVal === 0 ? '#dc2626' : 'var(--text-dark, #0f172a)' }}>
                      {stockVal !== null && !Number.isNaN(stockVal) ? stockVal : '—'}
                    </td>
                    <td className="col-status">
                      <button
                        type="button"
                        className={`admin-status-badge clickable ${product.status}`}
                        onClick={() => handleToggleProductStatus(product)}
                        disabled={statusUpdatingId === (product._id || product.id)}
                        title={`Click to ${product.status === 'active' ? 'Deactivate' : 'Activate'} Product`}
                        style={{
                          border: 'none',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 10px',
                          borderRadius: '6px',
                          fontSize: '12px',
                          fontWeight: '600',
                          textTransform: 'capitalize',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {statusUpdatingId === (product._id || product.id) ? (
                          <RotateCw style={{ width: '12px', height: '12px', animation: 'spin 1s linear infinite' }} />
                        ) : (
                          <span
                            style={{
                              display: 'inline-block',
                              width: '6px',
                              height: '6px',
                              borderRadius: '50%',
                              backgroundColor: product.status === 'active' ? '#2e7d32' : product.status === 'out-of-stock' ? '#c62828' : '#8e24aa',
                            }}
                          />
                        )}
                        <span>{product.status === 'out-of-stock' ? 'Out Of Stock' : product.status}</span>
                      </button>
                    </td>
                    <td className="col-approval">
                      <span
                        className={`admin-status-badge ${(product.approvalStatus || '').toLowerCase()}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          padding: '5px 10px',
                          borderRadius: '20px',
                          fontSize: '11px',
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                          backgroundColor: product.approvalStatus === 'APPROVED' ? '#e8f5e9' : product.approvalStatus === 'REJECTED' ? '#ffebee' : '#fff8e1',
                          color: product.approvalStatus === 'APPROVED' ? '#2e7d32' : product.approvalStatus === 'REJECTED' ? '#c62828' : '#8a6100'
                        }}
                      >
                        {product.approvalStatus === 'PENDING' ? 'Pending' : product.approvalStatus === 'APPROVED' ? 'Approved' : product.approvalStatus === 'REJECTED' ? 'Rejected' : '—'}
                      </span>
                    </td>
                    <td className="col-actions">
                      <div className="action-icon-group">
                        <button
                          type="button"
                          className="product-share-btn"
                          title="Share Product"
                          onClick={() => handleOpenShare(product)}
                        >
                          <Share2 size={14} />
                          <span>Share</span>
                        </button>
                        {(() => {
                          const approvalValue = String(product.approvalStatus || '').toLowerCase()
                          const productStatus = String(product.status || '').toLowerCase()
                          const approval = ['pending', 'approved', 'rejected'].includes(approvalValue)
                            ? approvalValue
                            : (['pending', 'approved', 'rejected'].includes(productStatus) ? productStatus : 'pending')
                          const isUpdating = approvalUpdatingId === (product._id || product.id)
                          return (
                            <select
                              className="product-review-select"
                              value={approval}
                              disabled={isUpdating}
                              aria-label={`Review ${product.name || 'product'}`}
                              onChange={event => {
                                const action = event.target.value
                                if (action === 'rejected') {
                                  setRejectionTarget(product)
                                  setRejectionReason('')
                                } else if (action === 'approved') {
                                  handleProductApproval(product, action)
                                }
                              }}
                            >
                              <option value="pending" disabled>{isUpdating ? 'Updating…' : 'Pending'}</option>
                              <option value="approved">{approval === 'approved' ? 'Approved' : 'Approve'}</option>
                              <option value="rejected">{approval === 'rejected' ? 'Rejected' : 'Reject'}</option>
                            </select>
                          )
                        })()}
                        {/* Eye View details icon */}
                        <button
                          className="btn-action-icon view-details"
                          title="View Product Details"
                          onClick={() => handleViewProduct(product)}
                        >
                          <Eye style={{ width: '16px', height: '16px' }} />
                        </button>

                        {/* Edit Product icon */}
                        <button
                          className="btn-action-icon view-details"
                          title="Edit Product"
                          onClick={() => handleOpenEdit(product)}
                        >
                          <Edit style={{ width: '16px', height: '16px' }} />
                        </button>

                        {/* Delete product trigger */}
                        <button
                          className="btn-action-icon delete-record"
                          title="Delete Product"
                          onClick={() => setDeletingProductId(product._id)}
                        >
                          <Trash2 style={{ width: '16px', height: '16px' }} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan="14" style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                      <Search style={{ width: '42px', height: '42px', color: '#94a3b8', strokeWidth: 1.5, marginBottom: '4px' }} />
                      <div style={{ fontSize: '16px', fontWeight: '700', color: '#1e293b' }}>{fetchError ? 'Products could not be loaded' : 'No products found'}</div>
                      <div style={{ fontSize: '13px', color: '#94a3b8' }}>{fetchError ? 'Please retry the request.' : 'Try a different search or filter.'}</div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>


        {/* Footer Entries and Pagination */}
        <TablePagination
          currentPage={displayedPage}
          totalPages={totalPages}
          totalItems={totalItems}
          itemsPerPage={pageLimit}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(nextLimit) => {
            setItemsPerPage(nextLimit)
            setCurrentPage(1)
          }}
          loading={loading}
          extraText={selectedProductIds.size > 0 ? `${selectedProductIds.size} selected` : ''}
        />
      </div>

      {rejectingProduct && (
        <div
          className="modal-overlay"
          onClick={() => {
            if (approvalLoadingId) return
            setRejectingProduct(null)
            setRejectionReason('')
            setRejectionError('')
          }}
        >
          <div className="delete-modal-box" onClick={(e) => e.stopPropagation()} style={{ width: 'min(440px, 92vw)', padding: '24px' }}>
            <div className="delete-modal-title">Reject Product</div>
            <div className="delete-modal-subtitle" style={{ marginBottom: '14px' }}>
              Provide a reason for rejecting {rejectingProduct.productName || 'this product'}.
            </div>
            <textarea
              value={rejectionReason}
              onChange={(e) => {
                setRejectionReason(e.target.value)
                if (e.target.value.trim()) setRejectionError('')
              }}
              rows={4}
              maxLength={1000}
              required
              placeholder="Enter rejection reason"
              aria-invalid={Boolean(rejectionError)}
              style={{ width: '100%', padding: '10px 12px', border: `1px solid ${rejectionError ? '#dc2626' : '#cbd5e1'}`, borderRadius: '8px', resize: 'vertical', boxSizing: 'border-box' }}
            />
            {rejectionError && <div style={{ color: '#c62828', fontSize: '12px', marginTop: '6px' }}>{rejectionError}</div>}
            <div className="delete-modal-buttons" style={{ marginTop: '18px' }}>
              <button
                type="button"
                className="btn-delete-cancel"
                onClick={() => {
                  setRejectingProduct(null)
                  setRejectionReason('')
                  setRejectionError('')
                }}
                disabled={Boolean(approvalLoadingId)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-delete-confirm"
                onClick={handleRejectProduct}
                disabled={Boolean(approvalLoadingId)}
              >
                {approvalLoadingId ? 'Rejecting...' : 'Reject Product'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal Overlay */}
      {deletingProductId && (
        <div className="modal-overlay" onClick={() => setDeletingProductId(null)}>
          <div className="delete-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="delete-modal-title">Delete</div>
            <div className="delete-modal-subtitle">Are You Sure Want To Delete?</div>
            <div className="delete-modal-buttons">
              <button
                type="button"
                className="btn-delete-cancel"
                onClick={() => setDeletingProductId(null)}
                disabled={deleteLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-delete-confirm"
                onClick={handleDeleteConfirm}
                disabled={deleteLoading}
              >
                {deleteLoading ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {rejectionTarget && (
        <div
          className="modal-overlay"
          onClick={() => {
            if (!approvalUpdatingId) {
              setRejectionTarget(null)
              setRejectionReason('')
            }
          }}
        >
          <form
            className="product-rejection-modal"
            onSubmit={handleRejectSubmit}
            onClick={event => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-rejection-title"
          >
            <h2 id="product-rejection-title">Rejection Reason</h2>
            <textarea
              autoFocus
              value={rejectionReason}
              onChange={event => setRejectionReason(event.target.value)}
              placeholder="Enter the reason for rejecting this product"
              aria-label="Rejection reason"
              required
              rows={4}
              disabled={Boolean(approvalUpdatingId)}
            />
            <div className="product-rejection-actions">
              <button
                type="button"
                className="product-rejection-cancel"
                onClick={() => {
                  setRejectionTarget(null)
                  setRejectionReason('')
                }}
                disabled={Boolean(approvalUpdatingId)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="product-rejection-submit"
                disabled={!rejectionReason.trim() || Boolean(approvalUpdatingId)}
              >
                {approvalUpdatingId ? 'Submitting…' : 'Submit'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Share Product Modal */}
      {sharingProduct && (() => {
        const shareUrl = getShareUrl(sharingProduct)
        const pricing = getProductPricingSummary(sharingProduct)
        const shareText = `${sharingProduct.productName || 'Product'}${pricing.discountPrice !== null ? ` — ₹${pricing.discountPrice.toLocaleString('en-IN')}` : ''}${pricing.discountPercent > 0 ? ` (${pricing.discountPercent}% OFF)` : ''} ${shareUrl}`
        return (
          <div className="modal-overlay" onClick={() => setSharingProduct(null)}>
            <div className="product-share-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="product-share-title">
              <div className="product-share-modal-header">
                <h3 id="product-share-title">
                  <Share2 size={18} style={{ color: 'var(--primary-color, #8b5cf6)' }} />
                  <span>Share Product</span>
                </h3>
                <button type="button" className="btn-modal-close" onClick={() => setSharingProduct(null)} aria-label="Close share dialog">
                  <X size={16} />
                </button>
              </div>

              <div className="product-share-preview">
                <img
                  src={getFullImageUrl(sharingProduct.image)}
                  alt={sharingProduct.productName || 'Product'}
                  onError={(e) => { e.currentTarget.style.display = 'none' }}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-dark, #0f172a)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {sharingProduct.productName || 'Product'}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', marginTop: '2px' }}>
                    {sharingProduct.categoryName || 'General'}
                    {pricing.discountPrice !== null && ` • ₹${pricing.discountPrice.toLocaleString('en-IN')}`}
                    {pricing.discountPercent > 0 && ` (${pricing.discountPercent}% OFF)`}
                  </div>
                </div>
              </div>

              <div className="product-share-link-box">
                <Link2 size={15} style={{ color: 'var(--primary-color, #8b5cf6)', flexShrink: 0 }} />
                <input type="text" readOnly value={shareUrl} aria-label="Product share link" onClick={(e) => e.currentTarget.select()} />
                <button type="button" className="product-share-copy-btn" onClick={() => handleCopyShareLink(sharingProduct)}>
                  {shareCopied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{shareCopied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <div className="product-share-channels">
                <a
                  className="product-share-channel-btn"
                  href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink size={14} />
                  <span>WhatsApp</span>
                </a>
                <a
                  className="product-share-channel-btn"
                  href={`mailto:?subject=${encodeURIComponent(sharingProduct.productName || 'Product')}&body=${encodeURIComponent(shareText)}`}
                >
                  <Mail size={14} />
                  <span>Email</span>
                </a>
                <button type="button" className="product-share-channel-btn" onClick={() => handleNativeShare(sharingProduct)}>
                  <Share2 size={14} />
                  <span>More Apps</span>
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Color Gallery Image Preview Modal */}
      {colorPreviewModal && (
        <div className="product-lightbox-overlay" onClick={() => setColorPreviewModal(null)} role="dialog" aria-modal="true" aria-label="Color image preview">
          <div className="product-lightbox-content" onClick={(e) => e.stopPropagation()}>
            <div className="product-lightbox-header">
              <div className="product-lightbox-title-info" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span
                  className="variant-color-dot"
                  style={{ backgroundColor: colorPreviewModal.colorCode, width: '14px', height: '14px', borderColor: '#ffffff' }}
                />
                <span>{colorPreviewModal.colorName}</span>
                <span style={{ opacity: 0.75, fontSize: '12px' }}>
                  ({colorPreviewModal.index + 1} / {colorPreviewModal.images.length})
                </span>
              </div>
              <div className="product-lightbox-actions">
                <button
                  type="button"
                  className="lightbox-action-btn"
                  onClick={() => setColorPreviewModal(prev => prev ? { ...prev, zoom: prev.zoom >= 2 ? 1 : prev.zoom + 0.5 } : null)}
                  title={colorPreviewModal.zoom > 1 ? 'Reset Zoom' : 'Zoom In'}
                >
                  {colorPreviewModal.zoom > 1 ? <ZoomOut style={{ width: '18px', height: '18px' }} /> : <ZoomIn style={{ width: '18px', height: '18px' }} />}
                  <span style={{ fontSize: '12px', marginLeft: '4px' }}>{Math.round(colorPreviewModal.zoom * 100)}%</span>
                </button>
                <button
                  type="button"
                  className="lightbox-action-btn close-btn"
                  onClick={() => setColorPreviewModal(null)}
                  aria-label="Close color image preview"
                >
                  <X style={{ width: '18px', height: '18px' }} />
                </button>
              </div>
            </div>

            <div className="product-lightbox-stage">
              {colorPreviewModal.images.length > 1 && (
                <button
                  type="button"
                  className="lightbox-nav-btn prev"
                  onClick={() => setColorPreviewModal(prev => prev ? {
                    ...prev,
                    index: (prev.index - 1 + prev.images.length) % prev.images.length,
                    zoom: 1,
                  } : null)}
                  aria-label="Previous color image"
                >
                  <ChevronLeft style={{ width: '24px', height: '24px' }} />
                </button>
              )}

              <div className="product-lightbox-image-box">
                <img
                  src={colorPreviewModal.images[colorPreviewModal.index]}
                  alt={`${colorPreviewModal.colorName} ${colorPreviewModal.index + 1}`}
                  className="product-lightbox-image"
                  style={{
                    transform: `scale(${colorPreviewModal.zoom})`,
                    cursor: colorPreviewModal.zoom > 1 ? 'zoom-out' : 'zoom-in',
                  }}
                  onClick={() => setColorPreviewModal(prev => prev ? { ...prev, zoom: prev.zoom === 1 ? 1.8 : 1 } : null)}
                />
              </div>

              {colorPreviewModal.images.length > 1 && (
                <button
                  type="button"
                  className="lightbox-nav-btn next"
                  onClick={() => setColorPreviewModal(prev => prev ? {
                    ...prev,
                    index: (prev.index + 1) % prev.images.length,
                    zoom: 1,
                  } : null)}
                  aria-label="Next color image"
                >
                  <ChevronRight style={{ width: '24px', height: '24px' }} />
                </button>
              )}
            </div>

            {colorPreviewModal.images.length > 1 && (
              <div className="product-lightbox-bottom-thumbnails">
                {colorPreviewModal.images.map((thumbUrl, tIdx) => (
                  <button
                    key={tIdx}
                    type="button"
                    className={`lightbox-thumbnail-box ${tIdx === colorPreviewModal.index ? 'active' : ''}`}
                    onClick={() => setColorPreviewModal(prev => prev ? { ...prev, index: tIdx, zoom: 1 } : null)}
                  >
                    <img src={thumbUrl} alt={`Thumbnail ${tIdx + 1}`} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default ProductManagement
