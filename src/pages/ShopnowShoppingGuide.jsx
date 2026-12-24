import React, { useState, useEffect, useRef, useMemo } from 'react'
import {
  BookOpen,
  Plus,
  Search,
  Trash2,
  Edit3,
  Eye,
  Upload,
  X,
  Check,
  CheckCircle2,
  Calendar,
  Clock,
  Tag,
  RotateCw,
  LayoutGrid,
  List,
  Sparkles,
  TrendingUp,
  FileText
} from 'lucide-react'
import './ShopnowShoppingGuide.css'
import { createBlog, getAllBlogs, getBlogById, updateBlog, updateBlogStatus, deleteBlog, extractBlogCoverImage } from '../services/superAdminService'
import RichTextEditor from '../components/RichTextEditor'
import TablePagination from '../components/TablePagination'
import BulkDeleteBar from '../components/BulkDeleteBar'

const stripEmbeddedCoverComment = (text) => {
  if (!text || typeof text !== 'string') return ''
  return text.replace(/<!--\s*coverImage:[^>]*-->/gi, '').trim()
}

const stripEmbeddedCoverFromContent = (html) => {
  if (!html || typeof html !== 'string') return ''
  return html
    .replace(/<!--\s*coverImage:[^>]*-->\s*/gi, '')
    .replace(/<div[^>]*class=["'][^"']*blog-lead-cover-wrap[^"']*["'][^>]*>[\s\S]*?<\/div>\s*/gi, '')
    .trim()
}

// Helper to strip HTML tags for clean text previews & card excerpts
const stripHtml = (html) => {
  if (!html || typeof html === 'object') return ''
  return String(html)
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Helper to format blog content for display in reader preview
const formatBlogContentForDisplay = (content) => {
  if (!content) return ''
  const raw = typeof content === 'string'
    ? content
    : (typeof content === 'object' ? (content.html || content.body || content.text || '') : String(content))
  const trimmed = String(raw || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .trim()
  if (!trimmed) return ''
  if (/<[a-z][\s\S]*>/i.test(trimmed)) {
    return trimmed
  }
  return trimmed
    .split(/\n\s*\n/)
    .map(para => `<p>${para.replace(/\n/g, '<br/>')}</p>`)
    .join('')
}

// Import asset images
import blog1Img from '../assets/Blog 1.jpeg'
import blog2Img from '../assets/Blog 2.jpeg'
import blog3Img from '../assets/Blog 3.jpeg'
import blog4Img from '../assets/Blog 4.jpeg'
import blog5Img from '../assets/Blog 5.jpeg'

// Blog 1: 10 Smart Tips for a Better Online Shopping Experience
export const BLOG_1 = {
  id: 'blog-1',
  title: '10 Smart Tips for a Better Online Shopping Experience',
  slug: '10-smart-tips-for-a-better-online-shopping-experience',
  category: 'Shopping Tips',
  author: 'Shopnow4u Team',
  authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150&h=150',
  coverImage: blog1Img,
  readTime: '4 min read',
  publishedDate: '2026-10-23',
  createdAt: 1729677600000,
  status: 'Published',
  featured: true,
  views: 3120,
  excerpt: 'Online shopping makes it easy to explore products and shop from the comfort of your home. However, making informed decisions is important to enjoy a smooth and convenient shopping experience.',
  content: `Introduction

Online shopping makes it easy to explore products and shop from the comfort of your home. However, making informed decisions is important to enjoy a smooth and convenient shopping experience.

1. Make a Shopping List
Identify the products you need before browsing. This helps you focus on your requirements and manage your budget.

2. Compare Products
Review product features, specifications, sizes, and prices before making a purchase.

3. Read Product Descriptions
Check the available product details carefully to understand what you are buying.

4. Check the Final Price
Review applicable delivery charges, taxes, discounts, and the total payable amount before checkout.

5. Choose the Right Payment Method
Select an available payment method that suits your needs. Review the payment details before confirming your order.

6. Enter the Correct Address
Provide accurate delivery information to help avoid unnecessary delays.

7. Review Your Cart
Check the product, quantity, size, and price before placing your order.

8. Track Your Orders
Keep your order ID and use the tracking facility if it is available on the website.

9. Understand Return Policies
Review the applicable cancellation, return, and refund conditions before purchasing.

10. Shop Safely
Never share your OTP or confidential banking credentials with anyone. Use official website channels for shopping and support.

Conclusion

Smart shopping starts with careful product selection, secure payment practices, and accurate order information. Follow these tips to make more informed online shopping decisions.

Explore the available products at Shopnow4u.com.`,
  tags: ['Shopping Tips', 'Online Shopping', 'Smart Shopping', 'Shopnow4u', 'Buying Guide']
}

// Blog 2: How to Shop Safely Online
export const BLOG_2 = {
  id: 'blog-2',
  title: 'How to Shop Safely Online: A Customer Guide',
  slug: 'how-to-shop-safely-online-a-customer-guide',
  category: 'Online Safety',
  author: 'Shopnow4u Team',
  authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150&h=150',
  coverImage: blog2Img,
  readTime: '3 min read',
  publishedDate: '2026-10-23',
  createdAt: 1729692000000,
  status: 'Published',
  featured: true,
  views: 2840,
  excerpt: 'Online shopping is convenient, but protecting your personal information is essential. A few basic precautions can help you reduce the risk of fraud and unauthorized account access.',
  content: `Introduction

Online shopping is convenient, but protecting your personal information is essential. A few basic precautions can help you reduce the risk of fraud and unauthorized account access.

Verify the Website

Always check the website address before entering personal information or making a payment. Avoid unfamiliar links sent through suspicious messages.

Protect Your OTP

OTPs are used to verify your identity during login or other transactions. Never share an OTP with another person, even if they claim to represent customer support.

Use Secure Payment Methods

Use the payment options provided through the website's official checkout process. Never share your banking password or confidential payment credentials through messages or calls.

Check Order Details

Review the product, quantity, delivery address, and payable amount before confirming your order.

Avoid Suspicious Offers

Be cautious of messages promising unrealistic discounts or asking you to pay through unknown links.

Keep Your Account Secure

Log out when using a shared device and report suspicious account activity through the official support channel.

Conclusion

Safe online shopping depends on awareness, careful verification, and responsible handling of personal information. Make security a priority whenever you shop online.

Visit Shopnow4u.com to explore the website.`,
  tags: ['Online Safety', 'Account Security', 'Safe Shopping', 'Shopnow4u', 'Customer Guide']
}

// Blog 3: How to Choose the Right Product When Shopping Online
export const BLOG_3 = {
  id: 'blog-3',
  title: 'How to Choose the Right Product When Shopping Online',
  slug: 'how-to-choose-the-right-product-when-shopping-online',
  category: 'Product Guides',
  author: 'Shopnow4u Team',
  authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150&h=150',
  coverImage: blog3Img,
  readTime: '3 min read',
  publishedDate: '2026-10-24',
  createdAt: 1729764300000,
  status: 'Published',
  featured: true,
  views: 2650,
  excerpt: 'With so many products available online, choosing the right one can sometimes feel confusing. Comparing important details before purchasing helps you select products that match your needs.',
  content: `Introduction

With so many products available online, choosing the right one can sometimes feel confusing. Comparing important details before purchasing helps you select products that match your needs.

Understand Your Requirements

Start by identifying the purpose of the product and the features you need.

Compare Specifications

Check dimensions, materials, compatibility, size, colour, and other relevant specifications depending on the product category.

Set a Budget

Decide how much you want to spend and compare products within your budget.

Read Available Reviews

If customer reviews are available, read them to understand other buyers' experiences. Consider both positive and negative feedback.

Check Delivery and Return Conditions

Review delivery information and the applicable return or replacement policy before placing an order.

Review Before Purchasing

Make sure the selected product and variant match your requirements.

Conclusion

A little research before purchasing can help you make more confident decisions. Focus on your needs, compare relevant features, and review the product information carefully.

Browse the available product categories on Shopnow4u.com.`,
  tags: ['Product Guides', 'Smart Shopping', 'Shopnow4u', 'Buying Guide', 'Product Comparison']
}

// Blog 4: Understanding Online Orders, Delivery and Returns
export const BLOG_4 = {
  id: 'blog-4',
  title: 'A Simple Guide to Online Orders, Delivery and Returns',
  slug: 'a-simple-guide-to-online-orders-delivery-and-returns',
  category: 'Orders & Delivery',
  author: 'Shopnow4u Team',
  authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150&h=150',
  coverImage: blog4Img,
  readTime: '4 min read',
  publishedDate: '2026-10-24',
  createdAt: 1729764600000,
  status: 'Published',
  featured: true,
  views: 2430,
  excerpt: 'Understanding the online ordering process helps customers know what to expect after making a purchase. From checkout to delivery, each step plays an important role in a smooth shopping experience.',
  content: `Introduction

Understanding the online ordering process helps customers know what to expect after making a purchase. From checkout to delivery, each step plays an important role in a smooth shopping experience.

Step 1: Select Your Product

Choose the product you want and review its description, price, and available options.

Step 2: Complete Checkout

Enter your delivery information, review the order total, and select an available payment method.

Step 3: Save Your Order Details

Keep the order confirmation and order ID for future reference.

Step 4: Check the Order Status

Use the website's order tracking facility if available. Delivery updates may depend on the order status and logistics provider.

Step 5: Contact Support if Needed

If your order is delayed or you receive an incorrect or damaged product, contact the official customer support team and provide the relevant order details.

Step 6: Review the Return Policy

Before requesting a return or refund, check the product's eligibility, applicable deadlines, and required procedure.

Conclusion

Knowing the ordering and return process helps you manage purchases more effectively. Always keep your order details and review the applicable policies when you need assistance.`,
  tags: ['Orders & Delivery', 'Order Tracking', 'Delivery Guide', 'Returns & Refunds', 'Shopnow4u']
}

// Blog 5: Why Product Information Matters Before Buying
export const BLOG_5 = {
  id: 'blog-5',
  title: 'Why You Should Always Read Product Details Before Buying',
  slug: 'why-you-should-always-read-product-details-before-buying',
  category: 'Shopping Guide',
  author: 'Shopnow4u Team',
  authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150&h=150',
  coverImage: blog5Img,
  readTime: '3 min read',
  publishedDate: '2026-10-24',
  createdAt: 1729764840000,
  status: 'Published',
  featured: true,
  views: 2180,
  excerpt: 'When shopping online, customers cannot always inspect a product physically before purchasing it. This makes product descriptions and specifications especially important.',
  content: `Introduction

When shopping online, customers cannot always inspect a product physically before purchasing it. This makes product descriptions and specifications especially important.

Understand the Product's Features

Read the description to learn about its functionality, materials, dimensions, and intended use.

Check Size and Compatibility

For clothing, furniture, electronics, and accessories, check the relevant size charts or compatibility details where available.

Review Images Carefully

Product images can help you understand appearance and design, but always refer to the written description for exact specifications.

Check What Is Included

Review whether accessories, batteries, installation services, or other items are included, where relevant.

Understand the Applicable Policies

Check warranty information, delivery conditions, and return eligibility where provided.

Make an Informed Decision

Compare the available information with your requirements before completing the purchase.

Conclusion

Reading product details helps set realistic expectations and reduces the chances of choosing an unsuitable item. Take a few moments to review the information before placing an order.`,
  tags: ['Shopping Guide', 'Product Details', 'Smart Buying', 'Online Shopping', 'Shopnow4u']
}

// Default Shopping Guides Library for Shopnow4u (ordered newest-first)
export const DEFAULT_SHOPPING_GUIDES = [
  BLOG_5,
  BLOG_4,
  BLOG_3,
  BLOG_2,
  BLOG_1,
  {
    id: 'guide-1',
    title: 'The Ultimate Smartphone Buying Guide 2026: Budget to Flagship',
    slug: 'the-ultimate-smartphone-buying-guide-2026',
    category: 'Electronics & Gadgets',
    author: 'Shopnow4u Tech Desk',
    authorAvatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150&h=150',
    coverImage: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&q=80&w=800&h=500',
    readTime: '6 min read',
    publishedDate: '2026-10-20',
    status: 'Published',
    featured: true,
    views: 14250,
    excerpt: 'Looking for a new phone? Discover our handpicked recommendations across processor speeds, AMOLED displays, 5G bands, and camera setups for every budget on Shopnow4u.',
    content: `Choosing the right smartphone in 2026 comes down to balancing performance, battery life, camera optics, and long-term software support.

### Key Factors to Evaluate:
1. **Processor & RAM**: For seamless multitasking and gaming, look for at least 8GB RAM paired with modern 4nm or 3nm chipsets.
2. **Display Quality**: Opt for 120Hz FHD+ AMOLED panels with high peak nits brightness for crisp outdoor visibility.
3. **Camera Systems**: Don't just chase megapixel numbers. Prioritize Optical Image Stabilization (OIS) and versatile ultrawide or telephoto lenses.
4. **Fast Charging & Battery**: A 5,000mAh battery coupled with 45W+ fast charging ensures you never run out of juice during demanding workdays.

Browse verified vendors on Shopnow4u with genuine warranties and express doorstep delivery!`,
    tags: ['Smartphones', 'Gadgets', 'Buying Guide', 'Tech Deals']
  },
  {
    id: 'guide-2',
    title: 'Top 10 Festive Fashion Trends: Elevate Your Wardrobe with Style',
    slug: 'top-10-festive-fashion-trends-season',
    category: 'Fashion & Style',
    author: 'Priya Sharma (Fashion Stylist)',
    authorAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=150&h=150',
    coverImage: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&q=80&w=800&h=500',
    readTime: '4 min read',
    publishedDate: '2026-10-18',
    status: 'Published',
    featured: true,
    views: 18920,
    excerpt: 'From pastel ethnic ensembles to contemporary Indo-Western fusion wear, explore the seasonal fashion guide curated specifically for Shopnow4u shoppers.',
    content: `The festive season calls for effortless elegance. This year, the fashion world embraces breezy natural fabrics, subtle metallic embroideries, and versatile silhouettes.

### Trending Styles This Season:
- **Pastel Chanderi & Organza Kurtas**: Breathable yet royal, pastel tones like sage green, blush pink, and powder blue dominate festive celebrations.
- **Indo-Western Co-ords**: Perfect for house parties and casual festive evenings where comfort meets chic sophistication.
- **Statement Accessories**: Pair minimalist outfits with bold oxidised or polki earrings from Shopnow4u's jewellery marketplace.

Explore the curated festive collection today with special coupon discounts!`,
    tags: ['Fashion', 'Ethnic Wear', 'Style Guide', 'Festive Offers']
  },
  {
    id: 'guide-3',
    title: 'Smart Shopping Hacks: How to Stack Coupons & Save Up to 40% on Shopnow4u',
    slug: 'smart-shopping-hacks-stack-coupons',
    category: 'Smart Shopping Tips',
    author: 'Shopnow4u Savings Team',
    authorAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=150&h=150',
    coverImage: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?auto=format&fit=crop&q=80&w=800&h=500',
    readTime: '5 min read',
    publishedDate: '2026-10-15',
    status: 'Published',
    featured: false,
    views: 22410,
    excerpt: 'Unlock hidden savings on your cart. Master the art of combining seasonal discounts, vendor vouchers, and payment gateway cashbacks on Shopnow4u.',
    content: `Why pay full price when you can optimize your cart with smart savings strategies? Here is your insider guide:

### Pro Tips for Maximum Discounts:
1. **Combine Vendor Vouchers with Platform Coupons**: Always check the product page for instant vendor-level coupons before applying sitewide promo codes at checkout.
2. **Preferred Payment Cashbacks**: Look out for bank tie-ups and UPI offers that give instant 5% to 10% direct statement credits.
3. **Add to Wishlist for Price Drop Alerts**: Shopnow4u notifies you in real-time when items in your wishlist go on flash sale.
4. **Bundle Orders for Free Shipping**: Save on delivery fees by consolidating your daily essentials into one single dispatch order.`,
    tags: ['Savings', 'Coupon Codes', 'Cashback', 'Smart Shopping']
  },
  {
    id: 'guide-4',
    title: 'Best Smart Home Appliances for Modern Indian Kitchens in 2026',
    slug: 'best-smart-home-appliances-kitchen',
    category: 'Home & Living',
    author: 'Amit Verma',
    authorAvatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=150&h=150',
    coverImage: 'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&q=80&w=800&h=500',
    readTime: '7 min read',
    publishedDate: '2026-10-12',
    status: 'Published',
    featured: false,
    views: 9840,
    excerpt: 'Upgrade your culinary space with energy-efficient air fryers, intelligent dishwashers, and app-controlled multi-cookers reviewed by our home experts.',
    content: `Modern kitchens are smarter, cleaner, and significantly faster thanks to next-gen appliances designed for everyday Indian cooking.

### Essential Appliances to Consider:
- **Digital Dual-Zone Air Fryers**: Cook crispy snacks with up to 85% less oil without compromising on authentic taste.
- **Smart BLDC Inverter Mixers**: Powerful copper motors with silent operations and overload protection for wet and dry grinding.
- **Intelligent Water Purifiers with Mineral Retention**: IoT-enabled alerts when filter cartridges need replacement.

All featured appliances come with brand warranty and official technician installation through Shopnow4u.`,
    tags: ['Kitchen Appliances', 'Home Improvement', 'Air Fryer', 'Smart Home']
  },
  {
    id: 'guide-5',
    title: 'Complete Guide to Choosing the Right Running Shoes: Comfort, Fit & Grip',
    slug: 'guide-to-choosing-running-shoes',
    category: 'Fitness & Sports',
    author: 'Rohan Sen',
    authorAvatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=150&h=150',
    coverImage: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&q=80&w=800&h=500',
    readTime: '5 min read',
    publishedDate: '2026-10-08',
    status: 'Draft',
    featured: false,
    views: 0,
    excerpt: 'Prevent running injuries and enhance your athletic stamina. Understand pronation, arch support, and cushioning foams before clicking buy.',
    content: `Finding the perfect running shoe is not just about aesthetics—it directly impacts knee safety, joint longevity, and endurance.

### What to Look For:
1. **Pronation Analysis**: Determine whether you have neutral arches, flat feet (overpronation), or high arches (supination).
2. **Cushioning vs Ground Feel**: Daily trainers need plush nitrogen-infused foam, whereas racing flats prioritize snappy energy return.
3. **Breathable Mesh Upper**: Ensures airflow during high-intensity training sessions.`,
    tags: ['Fitness', 'Running Shoes', 'Sports Gear', 'Health']
  }
]

const CATEGORIES_LIST = [
  'All Categories',
  'Health',
  'Shopping Guide',
  'Shopping Tips',
  'Online Safety',
  'Product Guides',
  'Orders & Delivery',
  'Electronics & Gadgets',
  'Fashion & Style',
  'Smart Shopping Tips',
  'Home & Living',
  'Fitness & Sports',
  'Beauty & Personal Care',
  'Gift Guides'
]

// Helper to calculate exact chronological timestamp so latest blogs are always on top
export const getGuideTimestamp = (item) => {
  const createdVal = item?.createdAt
  if (typeof createdVal === 'number' && Number.isFinite(createdVal)) return createdVal
  if (createdVal) {
    const parsedCreated = new Date(createdVal).getTime()
    if (Number.isFinite(parsedCreated)) return parsedCreated
  }
  const parsed = new Date(item?.publishedDate || 0).getTime()
  const numId = parseInt(String(item?.id || '').replace(/\D/g, '') || '0', 10)
  return (Number.isFinite(parsed) ? parsed : 0) + (Number.isFinite(numId) ? numId : 0)
}

const resolveTextField = (val, fallback = '') => {
  if (val === null || val === undefined) return fallback
  if (typeof val === 'string') return val.trim() || fallback
  if (typeof val === 'number' || typeof val === 'boolean') return String(val)
  if (typeof val === 'object') {
    const picked = val.name ?? val.fullName ?? val.title ?? val.label ?? val.text ?? val.value ?? val.email ?? val.slug ?? val.url
    if (picked !== null && picked !== undefined && typeof picked !== 'object') {
      return String(picked).trim() || fallback
    }
  }
  return fallback
}

const resolveDateOnly = (val, fallback = '') => {
  if (!val) return fallback
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? fallback : val.toISOString().split('T')[0]
  }
  if (typeof val === 'number') {
    const d = new Date(val)
    return Number.isNaN(d.getTime()) ? fallback : d.toISOString().split('T')[0]
  }
  const str = String(val).trim()
  if (!str) return fallback
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10)
  const parsed = new Date(str)
  return Number.isNaN(parsed.getTime()) ? str : parsed.toISOString().split('T')[0]
}

const safeParseTags = (rawTags, fallback = []) => {
  const normalizeList = (list) => {
    const seen = new Set()
    const out = []
    list.forEach((entry) => {
      const clean = resolveTextField(entry, '').replace(/^#/, '').trim()
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase())
        out.push(clean)
      }
    })
    return out
  }

  if (Array.isArray(rawTags)) return normalizeList(rawTags)
  if (typeof rawTags === 'string') {
    const trimmed = rawTags.trim()
    if (!trimmed) return Array.isArray(fallback) ? normalizeList(fallback) : []
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed)) return normalizeList(parsed)
      } catch {
        // Fallback to comma-separated tags below
      }
    }
    return normalizeList(trimmed.split(','))
  }
  return Array.isArray(fallback) ? normalizeList(fallback) : []
}

const resolveAuthorName = (author) => resolveTextField(author, 'Admin')

const resolveCategoryName = (category, categoryId) =>
  resolveTextField(category, '') || resolveTextField(categoryId, '') || 'Health'

const resolveStatusDisplay = (statusVal, fallback = 'Draft') =>
  String(statusVal ?? fallback).trim().toUpperCase() === 'PUBLISHED' ? 'Published' : 'Draft'

const resolveCoverImageValue = (blog = {}, fallback = '') => {
  const extracted = extractBlogCoverImage(blog)
  if (extracted) return extracted
  const direct = blog?.coverImage || blog?.image || blog?.thumbnail
  if (typeof direct === 'string' && direct.trim()) return direct.trim()
  if (direct && typeof direct === 'object') {
    const objUrl = String(direct.url || direct.secure_url || direct.imageUrl || '').trim()
    if (objUrl) return objUrl
  }
  return typeof fallback === 'string' ? fallback : ''
}

const extractBlogsList = (res) => {
  const candidates = [
    res?.data?.data?.blogs,
    res?.data?.blogs,
    res?.message?.blogs,
    res?.blogs,
    res?.data?.data?.items,
    res?.data?.items,
    res?.items,
    res?.data?.data,
    res?.data,
    res,
  ]
  const found = candidates.find(Array.isArray)
  return found ? found.filter((item) => item && typeof item === 'object') : []
}

const normalizeBlogRecord = (b = {}, index = 0, prev = null) => {
  const id = String(b._id || b.id || prev?.id || `blog-${index}`)
  const rawContentStr = typeof b.content === 'string'
    ? b.content
    : (typeof b.content === 'object' && b.content !== null ? (b.content.html || b.content.body || b.content.text || '') : (prev?.content || ''))
  const contentStr = stripEmbeddedCoverFromContent(rawContentStr)
  const rawShortDesc = stripEmbeddedCoverComment(resolveTextField(b.shortDescription ?? b.excerpt, prev?.excerpt || ''))
  const computedExcerpt = rawShortDesc || (contentStr ? `${stripHtml(contentStr).slice(0, 160)}...` : '')
  const rawViews = Number(b.views ?? b.viewCount ?? prev?.views ?? 0)
  const createdMs = b.createdAt ? new Date(b.createdAt).getTime() : (prev?.createdAt || Date.now())

  return {
    id,
    _id: b._id ? String(b._id) : (prev?._id || id),
    title: resolveTextField(b.title, prev?.title || 'Untitled Blog'),
    slug: resolveTextField(b.slug, prev?.slug || ''),
    category: resolveCategoryName(b.category ?? prev?.category, b.categoryId),
    author: resolveAuthorName(b.author ?? prev?.author),
    authorAvatar: resolveTextField(b.authorAvatar ?? prev?.authorAvatar, ''),
    readTime: resolveTextField(b.readTime, prev?.readTime || '4 min read'),
    coverImage: resolveCoverImageValue(b, prev?.coverImage || ''),
    coverImageKey: b.coverImageKey ?? prev?.coverImageKey,
    excerpt: computedExcerpt,
    shortDescription: stripEmbeddedCoverComment(resolveTextField(b.shortDescription, prev?.shortDescription || '')),
    content: contentStr,
    status: resolveStatusDisplay(b.status, prev?.status || 'Draft'),
    tags: safeParseTags(b.tags, prev?.tags || []),
    seoTitle: resolveTextField(b.seoTitle ?? b.title, prev?.seoTitle || ''),
    seoDescription: stripEmbeddedCoverComment(resolveTextField(b.seoDescription ?? b.shortDescription, prev?.seoDescription || '')),
    createdAt: Number.isFinite(createdMs) ? createdMs : Date.now(),
    publishedDate: resolveDateOnly(b.publishedAt || b.createdAt, prev?.publishedDate || new Date().toISOString().split('T')[0]),
    backendData: b,
    views: Number.isFinite(rawViews) ? rawViews : 0,
    featured: Boolean(b.featured ?? prev?.featured),
  }
}

export default function ShopnowShoppingGuide() {
  const [guides, setGuides] = useState([])
  const blogFetchSeqRef = useRef(0)
  const editFetchSeqRef = useRef(0)

  // Helper to trigger global toast
  const triggerToast = (text, type = 'success') => {
    const safeText = resolveTextField(text, '')
    if (!safeText) return
    window.dispatchEvent(
      new CustomEvent('app:toast', {
        detail: { text: safeText, type }
      })
    )
  }

  // 2. Filter & View States
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All Categories')
  const [selectedStatus, setSelectedStatus] = useState('All Status')
  const [sortBy, setSortBy] = useState('newest')
  const [viewMode, setViewMode] = useState('grid') // 'grid' or 'table'

  // 3. Modal States
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [editingGuideId, setEditingGuideId] = useState(null)
  const [previewGuide, setPreviewGuide] = useState(null)
  const [isLoadingBlogDetail, setIsLoadingBlogDetail] = useState(false)
  const [isLoadingEditBlog, setIsLoadingEditBlog] = useState(false)
  const [deleteConfirmGuide, setDeleteConfirmGuide] = useState(null)
  const [isDeletingBlog, setIsDeletingBlog] = useState(false)

  // 4. Form State for Upload / Edit
  const [formTitle, setFormTitle] = useState('')
  const [formCategory, setFormCategory] = useState('Health')
  const [formAuthor, setFormAuthor] = useState('Admin')
  const [formReadTime, setFormReadTime] = useState('4 min read')
  const [formCoverImage, setFormCoverImage] = useState('')
  const [formCoverFile, setFormCoverFile] = useState(null)
  const [formExcerpt, setFormExcerpt] = useState('')
  const [formContent, setFormContent] = useState('')
  const [formStatus, setFormStatus] = useState('DRAFT')
  const [formSeoTitle, setFormSeoTitle] = useState('')
  const [formSeoDescription, setFormSeoDescription] = useState('')
  const [formFeatured, setFormFeatured] = useState(false)
  const [formTagInput, setFormTagInput] = useState('')
  const [formTags, setFormTags] = useState([])
  const [isSubmittingBlog, setIsSubmittingBlog] = useState(false)
  const [isLoadingBlogs, setIsLoadingBlogs] = useState(false)
  const [fetchError, setFetchError] = useState('')

  // 5. Pagination State for Blogs (/api/super-admin/blogs?page=1&limit=10)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [totalPages, setTotalPages] = useState(1)
  const [totalBlogs, setTotalBlogs] = useState(0)

  const fileInputRef = useRef(null)

  // Fetch blogs from backend with pagination
  const fetchRemoteBlogs = async (page = 1, limit = 10, isSilent = false, editedOverride = null) => {
    const seq = ++blogFetchSeqRef.current
    try {
      if (!isSilent) setIsLoadingBlogs(true)
      setFetchError('')
      const res = await getAllBlogs({ page, limit })
      if (seq !== blogFetchSeqRef.current) return
      const rawBlogs = extractBlogsList(res)
      const pagination = res?.data?.data?.pagination || res?.data?.pagination || res?.pagination

      if (pagination && typeof pagination === 'object') {
        const total = Number(pagination.total ?? rawBlogs.length)
        const safeTotal = Number.isFinite(total) ? total : rawBlogs.length
        setTotalBlogs(safeTotal)
        setCurrentPage(Number(pagination.page) || page)
        const pages = Number(pagination.totalPages) || Math.ceil(safeTotal / limit) || 1
        setTotalPages(Math.max(1, pages))
      } else {
        setTotalBlogs(rawBlogs.length)
        setTotalPages(Math.max(1, Math.ceil(rawBlogs.length / limit)))
      }

      const mappedRemote = rawBlogs.map((b, idx) => {
        const isEditedMatch = editedOverride && (
          String(b?._id || '') === String(editedOverride._id || '') ||
          String(b?.id || '') === String(editedOverride.id || '')
        )
        return normalizeBlogRecord(b, idx, isEditedMatch ? editedOverride : null)
      })
      mappedRemote.sort((a, b) => getGuideTimestamp(b) - getGuideTimestamp(a))
      setGuides(mappedRemote)
    } catch (err) {
      if (seq !== blogFetchSeqRef.current) return
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to load blogs from server.'
      console.warn('Could not load remote blogs:', errMsg)
      if (!isSilent) {
        setFetchError(errMsg)
        triggerToast(errMsg, 'error')
        setGuides([])
        setTotalBlogs(0)
        setTotalPages(1)
      }
    } finally {
      if (seq === blogFetchSeqRef.current && !isSilent) {
        setIsLoadingBlogs(false)
      }
    }
  }

  // Load blogs when page/pageSize changes
  useEffect(() => {
    fetchRemoteBlogs(currentPage, pageSize)
  }, [currentPage, pageSize])

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, selectedCategory, selectedStatus])

  // Reset form
  const resetForm = () => {
    editFetchSeqRef.current += 1
    setIsLoadingEditBlog(false)
    setFormTitle('')
    setFormCategory('Health')
    setFormAuthor('Admin')
    setFormReadTime('4 min read')
    setFormCoverImage('')
    setFormCoverFile(null)
    setFormExcerpt('')
    setFormContent('')
    setFormStatus('DRAFT')
    setFormSeoTitle('')
    setFormSeoDescription('')
    setFormFeatured(false)
    setFormTagInput('')
    setFormTags([])
    setIsEditMode(false)
    setEditingGuideId(null)
  }

  const handleCloseUploadModal = () => {
    editFetchSeqRef.current += 1
    setIsLoadingEditBlog(false)
    setIsUploadModalOpen(false)
  }

  // Open Upload Modal
  const handleOpenUploadModal = () => {
    resetForm()
    setIsUploadModalOpen(true)
  }

  // Open Preview Modal with fresh backend data (/api/super-admin/blogs/:id)
  const handleOpenPreviewModal = async (guide) => {
    setPreviewGuide(guide)
    const blogId = guide?._id || guide?.id
    if (blogId && (guide?._id || String(blogId).length >= 24)) {
      try {
        setIsLoadingBlogDetail(true)
        const res = await getBlogById(blogId)
        const blogDetail = res?.data?.blog || res?.data || res?.blog || (res?._id ? res : null)
        if (blogDetail && typeof blogDetail === 'object') {
          setPreviewGuide((prev) => normalizeBlogRecord(blogDetail, 0, prev))
        }
      } catch (err) {
        console.warn('Could not fetch blog detail by id for preview:', err?.message)
      } finally {
        setIsLoadingBlogDetail(false)
      }
    }
  }

  // Open Edit Modal with fresh backend data (/api/super-admin/blogs/:id)
  const handleOpenEditModal = async (guide) => {
    if (!guide || typeof guide !== 'object') return
    const seq = ++editFetchSeqRef.current
    const targetId = guide?._id || guide?.id
    const initialCategory = resolveCategoryName(guide?.category, guide?.categoryId) || 'Health'
    const initialTitle = resolveTextField(guide?.title, '')
    const initialShortDesc = stripEmbeddedCoverComment(resolveTextField(guide?.shortDescription ?? guide?.excerpt, ''))
    const initialRawContent = typeof guide?.content === 'string'
      ? guide.content
      : (typeof guide?.content === 'object' && guide?.content !== null
          ? (guide.content.html || guide.content.body || guide.content.text || '')
          : '')

    setFormTitle(initialTitle)
    setFormCategory(initialCategory)
    setFormAuthor(resolveAuthorName(guide?.author))
    setFormReadTime(resolveTextField(guide?.readTime, '4 min read'))
    setFormCoverImage(resolveCoverImageValue(guide, ''))
    setFormCoverFile(null)
    setFormExcerpt(initialShortDesc)
    setFormContent(stripEmbeddedCoverFromContent(initialRawContent))
    setFormStatus(String(guide?.status || 'DRAFT').trim().toUpperCase() === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT')
    setFormSeoTitle(resolveTextField(guide?.seoTitle ?? guide?.title, ''))
    setFormSeoDescription(stripEmbeddedCoverComment(resolveTextField(guide?.seoDescription ?? guide?.shortDescription ?? guide?.excerpt, '')))
    setFormFeatured(Boolean(guide?.featured))
    setFormTags(safeParseTags(guide?.tags, []))
    setFormTagInput('')
    setIsEditMode(true)
    setEditingGuideId(targetId ? String(targetId) : null)
    setIsLoadingEditBlog(false)
    setIsUploadModalOpen(true)

    // Sync latest details from backend if it's a backend blog
    if (targetId && (guide?._id || String(targetId).length >= 24)) {
      try {
        setIsLoadingEditBlog(true)
        const res = await getBlogById(targetId)
        if (seq !== editFetchSeqRef.current) return
        const blogDetail = res?.data?.blog || res?.data?.data || res?.data || res?.blog || (res?._id ? res : null)
        if (blogDetail && typeof blogDetail === 'object' && !Array.isArray(blogDetail)) {
          const normalized = normalizeBlogRecord(blogDetail, 0, guide)
          setFormTitle(normalized.title)
          setFormCategory(normalized.category)
          setFormAuthor(normalized.author)
          setFormReadTime(normalized.readTime)
          if (normalized.coverImage) setFormCoverImage(normalized.coverImage)
          setFormExcerpt(normalized.shortDescription || normalized.excerpt)
          if (normalized.content) setFormContent(stripEmbeddedCoverFromContent(normalized.content))
          setFormStatus(normalized.status === 'Published' ? 'PUBLISHED' : 'DRAFT')
          setFormSeoTitle(normalized.seoTitle)
          setFormSeoDescription(stripEmbeddedCoverComment(normalized.seoDescription))
          setFormFeatured(normalized.featured)
          setFormTags(normalized.tags)
        }
      } catch (err) {
        console.warn('Failed to fetch blog by id for edit:', err?.message)
      } finally {
        if (seq === editFetchSeqRef.current) {
          setIsLoadingEditBlog(false)
        }
      }
    }
  }

  // Handle Image Upload from disk (FileReader -> Base64 data URL and save File object)
  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        triggerToast('Image file size must be less than 10MB', 'error')
        return
      }
      setFormCoverFile(file)
      const reader = new FileReader()
      reader.onload = (event) => {
        setFormCoverImage(event.target.result)
        triggerToast('Image selected successfully', 'success')
      }
      reader.readAsDataURL(file)
    }
  }

  // Add Tag
  const handleAddTag = () => {
    const trimmed = String(formTagInput || '').trim().replace(/^#/, '')
    if (trimmed && !(Array.isArray(formTags) ? formTags : []).includes(trimmed)) {
      setFormTags([...(Array.isArray(formTags) ? formTags : []), trimmed])
      setFormTagInput('')
    }
  }

  const handleRemoveTag = (tagToRemove) => {
    setFormTags((Array.isArray(formTags) ? formTags : []).filter(t => t !== tagToRemove))
  }

  const extractSaveErrorMessage = (err, fallback = 'Failed to save blog guide') => {
    const respData = err?.response?.data
    const errList = Array.isArray(respData?.errors)
      ? respData.errors
      : (Array.isArray(respData?.data) ? respData.data : null)
    if (errList && errList.length > 0) {
      const details = errList
        .map((item) => {
          if (typeof item === 'string') return item
          if (item && typeof item === 'object') {
            return item.message || item.msg || (item.field ? `${item.field}: invalid value` : '')
          }
          return ''
        })
        .filter(Boolean)
      if (details.length > 0) return details.join(', ')
    }
    return respData?.message || err?.message || fallback
  }

  // Handle Form Submit (Create or Update with Backend Integration)
  const handleSaveGuide = async (e) => {
    e.preventDefault()

    const cleanTitle = String(formTitle || '').trim()
    const rawContent = typeof formContent === 'string' ? formContent : ''
    const plainContent = stripHtml(rawContent)
    const hasRichContent = Boolean(plainContent) || /<(img|video|iframe|svg|ul|ol)\b/i.test(rawContent)

    if (!cleanTitle) {
      triggerToast('Please provide a blog title', 'error')
      return
    }

    if (!hasRichContent) {
      triggerToast('Please provide blog content', 'error')
      return
    }

    setIsSubmittingBlog(true)

    const slugStr = cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
    const blogStatus = String(formStatus || 'DRAFT').trim().toUpperCase() === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT'
    const finalAuthor = String(formAuthor || '').trim() || 'Admin'
    const finalCategory = String(formCategory || '').trim() || 'Health'
    const finalReadTime = String(formReadTime || '').trim() || '4 min read'
    const finalCoverUrl = String(formCoverImage || '').trim()
    const finalShortDesc = String(formExcerpt || '').trim() || (plainContent ? `${plainContent.slice(0, 160)}...` : cleanTitle)
    const finalSeoTitle = String(formSeoTitle || '').trim() || cleanTitle
    const finalSeoDesc = String(formSeoDescription || '').trim() || finalShortDesc
    const finalTags = Array.isArray(formTags) && formTags.length > 0 ? formTags : ['Shopping Tips', 'Guide']

    try {
      if (isEditMode && editingGuideId) {
        // Update existing blog
        const updatePayload = {
          title: cleanTitle,
          shortDescription: finalShortDesc,
          content: rawContent.trim(),
          category: finalCategory,
          tags: finalTags,
          author: finalAuthor,
          readTime: finalReadTime,
          featured: Boolean(formFeatured),
          status: blogStatus,
          seoTitle: finalSeoTitle,
          seoDescription: finalSeoDesc,
          coverImage: formCoverFile || finalCoverUrl
        }

        const apiRes = await updateBlog(editingGuideId, updatePayload)
        const rawUpdated = apiRes?.data?.blog || apiRes?.data?.data || apiRes?.data || apiRes?.blog || null
        const updatedBackendBlog = rawUpdated && typeof rawUpdated === 'object' && !Array.isArray(rawUpdated) ? rawUpdated : null
        const existingGuide = guides.find((g) => String(g._id || g.id) === String(editingGuideId)) || null

        const localFallbackGuide = {
          ...(existingGuide || {}),
          id: String(editingGuideId),
          _id: String(updatedBackendBlog?._id || existingGuide?._id || editingGuideId),
          title: cleanTitle,
          slug: updatedBackendBlog?.slug || slugStr,
          category: finalCategory,
          author: finalAuthor,
          readTime: finalReadTime,
          coverImage: resolveCoverImageValue(updatedBackendBlog || {}, finalCoverUrl),
          excerpt: finalShortDesc,
          shortDescription: finalShortDesc,
          content: rawContent.trim(),
          status: resolveStatusDisplay(updatedBackendBlog?.status || blogStatus),
          featured: updatedBackendBlog?.featured !== undefined ? Boolean(updatedBackendBlog.featured) : Boolean(formFeatured),
          tags: finalTags,
          seoTitle: finalSeoTitle,
          seoDescription: finalSeoDesc,
          updatedAt: updatedBackendBlog?.updatedAt || new Date().toISOString(),
        }

        const normalizedUpdated = normalizeBlogRecord(
          updatedBackendBlog || localFallbackGuide,
          0,
          localFallbackGuide
        )
        normalizedUpdated.readTime = resolveTextField(updatedBackendBlog?.readTime, finalReadTime)
        normalizedUpdated.featured = updatedBackendBlog?.featured !== undefined
          ? Boolean(updatedBackendBlog.featured)
          : Boolean(formFeatured)
        if (!finalCoverUrl && !formCoverFile) {
          normalizedUpdated.coverImage = ''
        } else if (!normalizedUpdated.coverImage && finalCoverUrl) {
          normalizedUpdated.coverImage = finalCoverUrl
        }

        setGuides(prev =>
          prev.map((g) => (
            String(g._id || g.id) === String(editingGuideId) ? normalizedUpdated : g
          ))
        )
        setPreviewGuide((prev) => (
          prev && String(prev._id || prev.id) === String(editingGuideId) ? normalizedUpdated : prev
        ))

        triggerToast(apiRes?.message || 'Blog updated successfully.', 'success')
        await fetchRemoteBlogs(currentPage, pageSize, true, normalizedUpdated)
      } else {
        // Create Blog on Backend (POST /api/super-admin/blogs)
        const blogPayload = {
          title: cleanTitle,
          shortDescription: finalShortDesc,
          content: rawContent.trim(),
          category: finalCategory,
          tags: finalTags,
          author: finalAuthor,
          readTime: finalReadTime,
          featured: Boolean(formFeatured),
          status: blogStatus,
          seoTitle: finalSeoTitle,
          seoDescription: finalSeoDesc,
          coverImage: formCoverFile || finalCoverUrl
        }

        const apiRes = await createBlog(blogPayload)
        triggerToast(apiRes?.message || 'Blog created successfully.', 'success')
        await fetchRemoteBlogs(1, pageSize, true)
      }

      setIsUploadModalOpen(false)
      resetForm()
    } catch (err) {
      console.error('Error saving blog guide:', err)
      triggerToast(extractSaveErrorMessage(err), 'error')
    } finally {
      setIsSubmittingBlog(false)
    }
  }

  const [selectedGuideIds, setSelectedGuideIds] = useState(new Set())
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false)

  const handleBulkDeleteGuides = async () => {
    const ids = Array.from(selectedGuideIds)
    if (!ids.length) return
    setBulkDeleteLoading(true)
    let count = 0
    const deletedSet = new Set()
    try {
      for (const id of ids) {
        const guide = guides.find(g => String(g._id || g.id) === id)
        try {
          if (guide?._id || String(id).length >= 24) {
            await deleteBlog(guide?._id || id)
          }
        } catch {
          // Local deletion fallback mirrors single delete behavior
        }
        deletedSet.add(String(id))
        count++
      }
      if (deletedSet.size > 0) {
        setGuides(prev => prev.filter(g => !deletedSet.has(String(g._id || g.id))))
        setTotalBlogs(prev => Math.max(0, prev - count))
        setSelectedGuideIds(new Set())
        triggerToast(`Deleted ${count} guide${count === 1 ? '' : 's'} successfully`, 'success')
      }
    } finally {
      setBulkDeleteLoading(false)
    }
  }

  // Handle Delete with Backend Integration (DELETE /api/super-admin/blogs/:id)
  const handleConfirmDelete = async () => {
    if (!deleteConfirmGuide) return
    const guideId = deleteConfirmGuide._id || deleteConfirmGuide.id
    try {
      setIsDeletingBlog(true)
      if (deleteConfirmGuide._id || String(guideId).length >= 24) {
        const res = await deleteBlog(guideId)
        if (res?.status || res?.success) {
          triggerToast(`Deleted "${deleteConfirmGuide.title}" successfully`, 'success')
        } else {
          triggerToast(`Deleted "${deleteConfirmGuide.title}" successfully`, 'success')
        }
      } else {
        triggerToast(`Deleted "${deleteConfirmGuide.title}" successfully`, 'success')
      }
      setGuides(prev => prev.filter(g => (g.id !== guideId && g._id !== guideId)))
      setTotalBlogs(prev => Math.max(0, prev - 1))
      setDeleteConfirmGuide(null)
    } catch (err) {
      console.warn('Backend deleteBlog failed, deleting locally:', err?.message)
      setGuides(prev => prev.filter(g => (g.id !== guideId && g._id !== guideId)))
      triggerToast(`Deleted "${deleteConfirmGuide.title}" successfully`, 'success')
      setDeleteConfirmGuide(null)
    } finally {
      setIsDeletingBlog(false)
    }
  }

  // Toggle Published/Draft status (PATCH /api/super-admin/blogs/:id/status)
  const handleToggleStatus = async (guideId) => {
    const target = guides.find(g => g.id === guideId || g._id === guideId)
    if (!target) return

    const currentStatus = (target.status || 'DRAFT').toUpperCase()
    const newStatusBackend = currentStatus === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED'
    const newStatusDisplay = newStatusBackend === 'PUBLISHED' ? 'Published' : 'Draft'

    const blogId = target._id || target.id
    let updatedData = null

    if (blogId && (target._id || String(blogId).length >= 24)) {
      try {
        const res = await updateBlogStatus(blogId, newStatusBackend)
        if (res?.data) {
          updatedData = res.data
        }
        triggerToast(res?.message || `Blog status updated to ${newStatusBackend}.`, 'success')
      } catch (err) {
        console.warn('Backend updateBlogStatus failed, updating locally:', err?.message)
        triggerToast(`Guide status changed to ${newStatusDisplay}`, 'info')
      }
    } else {
      triggerToast(`Guide status changed to ${newStatusDisplay}`, 'success')
    }

    setGuides(prev => {
      const updated = prev.map(g => {
        if (g.id === guideId || g._id === guideId) {
          return {
            ...g,
            status: newStatusDisplay,
            publishedAt: updatedData?.publishedAt || (newStatusBackend === 'PUBLISHED' ? new Date().toISOString() : null),
            publishedDate: updatedData?.publishedAt
              ? resolveDateOnly(updatedData.publishedAt, g.publishedDate)
              : (newStatusBackend === 'PUBLISHED' ? new Date().toISOString().split('T')[0] : g.publishedDate),
            backendData: updatedData || g.backendData
          }
        }
        return g
      })
      try {
        localStorage.setItem('shopnow4u_shopping_guides', JSON.stringify(updated))
        localStorage.setItem('shopnow4u_backend_blogs', JSON.stringify(updated.filter(u => u.status === 'Published')))
        window.dispatchEvent(new Event('storage'))
      } catch {
        // Ignore storage quota errors
      }
      return updated
    })
  }

  // Reset to live server blogs
  const handleResetDefaults = () => {
    setCurrentPage(1)
    fetchRemoteBlogs(1, pageSize)
    triggerToast('Shopping guides refreshed from server', 'success')
  }

  // Filter & Search Logic
  const filteredGuides = useMemo(() => {
    return guides.filter(guide => {
      // Search matches
      const query = String(searchQuery || '').toLowerCase().trim()
      const titleStr = String(guide?.title || '').toLowerCase()
      const excerptStr = String(guide?.excerpt || '').toLowerCase()
      const authorStr = String(guide?.author || '').toLowerCase()
      const categoryStr = String(guide?.category || '').toLowerCase()
      const matchesSearch =
        !query ||
        titleStr.includes(query) ||
        excerptStr.includes(query) ||
        authorStr.includes(query) ||
        categoryStr.includes(query) ||
        (Array.isArray(guide?.tags) && guide.tags.some(t => String(t || '').toLowerCase().includes(query)))

      // Category matches
      const matchesCategory =
        selectedCategory === 'All Categories' || guide?.category === selectedCategory

      // Status matches
      const matchesStatus =
        selectedStatus === 'All Status' || guide?.status === selectedStatus

      return matchesSearch && matchesCategory && matchesStatus
    }).sort((a, b) => {
      if (sortBy === 'newest') {
        return getGuideTimestamp(b) - getGuideTimestamp(a)
      }
      if (sortBy === 'oldest') {
        return getGuideTimestamp(a) - getGuideTimestamp(b)
      }
      if (sortBy === 'views') {
        return (b?.views || 0) - (a?.views || 0)
      }
      if (sortBy === 'title') {
        return String(a?.title || '').localeCompare(String(b?.title || ''))
      }
      return 0
    })
  }, [guides, searchQuery, selectedCategory, selectedStatus, sortBy])

  // Current server page filtered view (do not double-slice server-paginated results)
  const displayedGuides = filteredGuides

  // Metrics counts
  const totalCount = Math.max(totalBlogs, guides.length)
  const publishedCount = guides.filter(g => g.status === 'Published').length
  const draftCount = guides.filter(g => g.status === 'Draft').length
  const totalViews = guides.reduce((acc, curr) => acc + (curr.views || 0), 0)

  return (
    <div className="shopping-guide-page">
      {/* ─────────────────────────────────────────
          Header Section
      ───────────────────────────────────────── */}
      <div className="sg-header-wrapper">
        <div className="sg-title-group">
          <h1>
            <BookOpen size={28} color="#84cc16" />
            Shopnow4u Shopping Guide
            <span className="sg-badge-brand">Blog & Guides</span>
          </h1>
          <p>
            Create, manage, and publish shopping guides, product reviews, and blog articles for Shopnow4u customers.
          </p>
        </div>

        <div className="sg-header-actions">
          <button
            className="sg-btn-secondary"
            onClick={() => {
              fetchRemoteBlogs(currentPage, pageSize)
              triggerToast('Blogs refreshed from server', 'success')
            }}
            title="Refresh Blogs from Server"
            disabled={isLoadingBlogs}
          >
            <RotateCw size={16} className={isLoadingBlogs ? 'animate-spin' : ''} />
            {isLoadingBlogs ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            className="sg-btn-secondary"
            onClick={handleResetDefaults}
            title="Refresh default library"
          >
            <RotateCw size={16} />
            Reset Data
          </button>
          <button
            className="sg-btn-primary"
            onClick={handleOpenUploadModal}
          >
            <Plus size={18} />
            Upload New Blog
          </button>
        </div>
      </div>

      {fetchError && (
        <div
          style={{
            marginBottom: '16px',
            padding: '12px 16px',
            borderRadius: '10px',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            fontSize: '13px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px'
          }}
        >
          <span>{fetchError}</span>
          <button
            type="button"
            className="sg-btn-secondary"
            onClick={() => fetchRemoteBlogs(currentPage, pageSize)}
            style={{ padding: '6px 12px', fontSize: '12px' }}
          >
            Retry
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────
          Metrics Overview Cards
      ───────────────────────────────────────── */}
      <div className="sg-metrics-grid">
        <div className="sg-metric-card">
          <div className="sg-metric-icon total">
            <BookOpen size={24} />
          </div>
          <div className="sg-metric-info">
            <span className="sg-metric-label">Total Guides</span>
            <span className="sg-metric-value">{totalCount}</span>
          </div>
        </div>

        <div className="sg-metric-card">
          <div className="sg-metric-icon published">
            <CheckCircle2 size={24} />
          </div>
          <div className="sg-metric-info">
            <span className="sg-metric-label">Published Blogs</span>
            <span className="sg-metric-value">{publishedCount}</span>
          </div>
        </div>

        <div className="sg-metric-card">
          <div className="sg-metric-icon draft">
            <Clock size={24} />
          </div>
          <div className="sg-metric-info">
            <span className="sg-metric-label">Draft Guides</span>
            <span className="sg-metric-value">{draftCount}</span>
          </div>
        </div>

        <div className="sg-metric-card">
          <div className="sg-metric-icon views">
            <TrendingUp size={24} />
          </div>
          <div className="sg-metric-info">
            <span className="sg-metric-label">Total Reader Views</span>
            <span className="sg-metric-value">{totalViews.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────
          Controls Toolbar (Search & Filter)
      ───────────────────────────────────────── */}
      <div className="sg-controls-bar">
        <div className="sg-search-box">
          <Search size={16} className="sg-search-icon" />
          <input
            type="text"
            placeholder="Search guides by title, category, author, tags..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="sg-filter-group">
          {/* Category Dropdown */}
          <select
            className="sg-select"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
          >
            {CATEGORIES_LIST.map(cat => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>

          {/* Status Dropdown */}
          <select
            className="sg-select"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
          >
            <option value="All Status">All Status</option>
            <option value="Published">Published Only</option>
            <option value="Draft">Drafts Only</option>
          </select>

          {/* Sort Dropdown */}
          <select
            className="sg-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="views">Most Views</option>
            <option value="title">Title (A-Z)</option>
          </select>

          {/* View Mode Toggle */}
          <div className="sg-view-toggle">
            <button
              className={`sg-view-btn ${viewMode === 'grid' ? 'active' : ''}`}
              onClick={() => setViewMode('grid')}
              title="Grid Card View"
            >
              <LayoutGrid size={17} />
            </button>
            <button
              className={`sg-view-btn ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => setViewMode('table')}
              title="List Table View"
            >
              <List size={17} />
            </button>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────
          Content: Grid View or Table View
      ───────────────────────────────────────── */}
      {isLoadingBlogs && guides.length === 0 ? (
        <div className="sg-empty-state">
          <div className="sg-empty-icon">
            <RotateCw size={32} className="animate-spin" />
          </div>
          <h3>Loading Shopping Guides...</h3>
          <p>Fetching available blogs and guide information from the server.</p>
        </div>
      ) : filteredGuides.length === 0 ? (
        <div className="sg-empty-state">
          <div className="sg-empty-icon">
            <FileText size={32} />
          </div>
          <h3>No Shopping Guides Found</h3>
          <p>Try refining your search query or filters, or upload your first shopping guide blog post.</p>
          <button className="sg-btn-primary" onClick={handleOpenUploadModal} style={{ marginTop: '12px' }}>
            <Plus size={16} />
            Upload New Blog
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="sg-cards-grid">
          {displayedGuides.map(guide => (
            <div key={guide.id} className="sg-card">
              <div className="sg-card-thumbnail-wrap">
                <img
                  src={guide.coverImage || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="250" viewBox="0 0 400 250" fill="%23f1f5f9"><rect width="400" height="250" fill="%23f1f5f9"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="%2394a3b8" font-family="sans-serif" font-size="14">No Image</text></svg>'}
                  alt={guide.title}
                  className="sg-card-img"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="250" viewBox="0 0 400 250" fill="%23f1f5f9"><rect width="400" height="250" fill="%23f1f5f9"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="%2394a3b8" font-family="sans-serif" font-size="14">No Image</text></svg>';
                  }}
                />
                <div className="sg-card-badges">
                  <span className="sg-category-badge">{guide.category}</span>
                  <button
                    className={`sg-status-badge ${guide.status.toLowerCase()}`}
                    onClick={() => handleToggleStatus(guide.id)}
                    title="Click to toggle status"
                    style={{ pointerEvents: 'auto', cursor: 'pointer', border: 'none' }}
                  >
                    {guide.status === 'Published' ? <Check size={12} /> : <Clock size={12} />}
                    {guide.status}
                  </button>
                </div>

                {guide.featured && (
                  <div className="sg-featured-ribbon">
                    <Sparkles size={12} />
                    Featured
                  </div>
                )}
              </div>

              <div className="sg-card-body">
                <div className="sg-card-meta">
                  <span className="sg-card-meta-item">
                    <Calendar size={13} />
                    {guide.publishedDate}
                  </span>
                  <span>•</span>
                  <span className="sg-card-meta-item">
                    <Clock size={13} />
                    {guide.readTime}
                  </span>
                  <span>•</span>
                  <span className="sg-card-meta-item">
                    <Eye size={13} />
                    {(guide.views || 0).toLocaleString()}
                  </span>
                </div>

                <h3 className="sg-card-title" title={guide.title}>
                  {guide.title}
                </h3>

                <p className="sg-card-excerpt">
                  {guide.excerpt}
                </p>

                {Array.isArray(guide.tags) && guide.tags.length > 0 && (
                  <div className="sg-card-tags">
                    {guide.tags.map((t, idx) => (
                      <span key={`${t}-${idx}`} className="sg-tag-pill">#{t}</span>
                    ))}
                  </div>
                )}

                <div className="sg-card-footer">
                  <div className="sg-author-info">
                    <img
                      src={guide.authorAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150&h=150'}
                      alt={guide.author}
                      className="sg-author-avatar"
                    />
                    <span className="sg-author-name">{guide.author}</span>
                  </div>

                  <div className="sg-card-actions">
                    <button
                      className="sg-action-icon-btn view"
                      title="Preview Article"
                      onClick={() => handleOpenPreviewModal(guide)}
                    >
                      <Eye size={16} />
                    </button>
                    <button
                      className="sg-action-icon-btn edit"
                      title="Edit Guide"
                      onClick={() => handleOpenEditModal(guide)}
                    >
                      <Edit3 size={16} />
                    </button>
                    <button
                      className="sg-action-icon-btn delete"
                      title="Delete Guide"
                      onClick={() => setDeleteConfirmGuide(guide)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Table View */
        <div>
          <BulkDeleteBar
            selectedCount={selectedGuideIds.size}
            itemLabel="guide"
            pluralLabel="guides"
            loading={bulkDeleteLoading}
            onDeleteConfirm={handleBulkDeleteGuides}
            onClear={() => setSelectedGuideIds(new Set())}
          />
          <div className="sg-table-container">
            <div className="sg-table-responsive">
              <table className="sg-table">
                <thead>
                  <tr>
                    <th style={{ width: '48px', textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        className="table-bulk-checkbox"
                        aria-label="Select all guides on this page"
                        checked={displayedGuides.length > 0 && displayedGuides.every(g => selectedGuideIds.has(String(g._id || g.id)))}
                        onChange={(e) => {
                          const checked = e.target.checked
                          setSelectedGuideIds(prev => {
                            const next = new Set(prev)
                            displayedGuides.forEach(g => {
                              const key = String(g._id || g.id || '')
                              if (!key) return
                              if (checked) next.add(key)
                              else next.delete(key)
                            })
                            return next
                          })
                        }}
                      />
                    </th>
                    <th>Blog / Guide Title</th>
                  <th>Category</th>
                  <th>Author</th>
                  <th>Date</th>
                  <th>Read Time</th>
                  <th>Views</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {displayedGuides.map(guide => {
                  const guideKey = String(guide._id || guide.id || '')
                  return (
                  <tr key={guide.id}>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        className="table-bulk-checkbox"
                        aria-label={`Select ${guide.title || 'guide'}`}
                        checked={selectedGuideIds.has(guideKey)}
                        onChange={() => {
                          if (!guideKey) return
                          setSelectedGuideIds(prev => {
                            const next = new Set(prev)
                            if (next.has(guideKey)) next.delete(guideKey)
                            else next.add(guideKey)
                            return next
                          })
                        }}
                      />
                    </td>
                    <td>
                      <div className="sg-table-blog-cell">
                        <img
                          src={guide.coverImage || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100" fill="%23f1f5f9"><rect width="100" height="100" fill="%23f1f5f9"/></svg>'}
                          alt={guide.title}
                          className="sg-table-thumbnail"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100" fill="%23f1f5f9"><rect width="100" height="100" fill="%23f1f5f9"/></svg>';
                          }}
                        />
                        <div>
                          <div className="sg-table-title">{guide.title}</div>
                          <div className="sg-table-excerpt">{guide.excerpt}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="sg-category-badge" style={{ background: '#e2e8f0', color: '#1e293b' }}>
                        {guide.category}
                      </span>
                    </td>
                    <td>
                      <span style={{ fontWeight: 500 }}>{guide.author}</span>
                    </td>
                    <td>{guide.publishedDate}</td>
                    <td>{guide.readTime}</td>
                    <td>{(guide.views || 0).toLocaleString()}</td>
                    <td>
                      <button
                        className={`sg-status-badge ${guide.status.toLowerCase()}`}
                        onClick={() => handleToggleStatus(guide.id)}
                        title="Click to toggle status"
                        style={{ cursor: 'pointer', border: 'none' }}
                      >
                        {guide.status === 'Published' ? <Check size={12} /> : <Clock size={12} />}
                        {guide.status}
                      </button>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="sg-card-actions" style={{ justifyContent: 'flex-end' }}>
                        <button
                          className="sg-action-icon-btn view"
                          title="Preview Article"
                          onClick={() => handleOpenPreviewModal(guide)}
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          className="sg-action-icon-btn edit"
                          title="Edit Guide"
                          onClick={() => handleOpenEditModal(guide)}
                        >
                          <Edit3 size={16} />
                        </button>
                        <button
                          className="sg-action-icon-btn delete"
                          title="Delete Guide"
                          onClick={() => setDeleteConfirmGuide(guide)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
        </div>
      )}

      {/* ─────────────────────────────────────────
          Pagination Controls (/api/super-admin/blogs?page=1&limit=10)
      ───────────────────────────────────────── */}
      <div className="dashboard-card-panel" style={{ padding: '12px 20px', borderRadius: '14px', marginTop: '20px' }}>
        <TablePagination
          currentPage={currentPage}
          totalPages={Math.max(totalPages || 1, 1)}
          totalItems={Math.max(totalBlogs, filteredGuides.length)}
          itemsPerPage={pageSize}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(nextLimit) => {
            setPageSize(nextLimit)
            setCurrentPage(1)
          }}
          loading={isLoadingBlogs}
          itemLabel="Blogs"
          extraText={selectedGuideIds.size > 0 ? `${selectedGuideIds.size} selected` : ''}
          style={{ borderTop: 'none', paddingTop: 0 }}
        />
      </div>

      {/* ─────────────────────────────────────────
          Modal 1: Upload / Edit Shopping Guide
      ───────────────────────────────────────── */}
      {isUploadModalOpen && (
        <div className="sg-modal-overlay" onClick={handleCloseUploadModal}>
          <div className="sg-modal-container extra-large" onClick={(e) => e.stopPropagation()}>
            <div className="sg-modal-header">
              <h2>
                <BookOpen size={22} color="#84cc16" />
                {isEditMode ? 'Edit Shopping Guide Blog' : 'Upload New Shopping Guide Blog'}
                {isEditMode && isLoadingEditBlog && (
                  <span style={{ fontSize: '12px', fontWeight: 500, color: '#64748b', marginLeft: '10px' }}>
                    (Syncing latest...)
                  </span>
                )}
              </h2>
              <button
                type="button"
                className="sg-modal-close-btn"
                onClick={handleCloseUploadModal}
              >
                <X size={18} />
              </button>
            </div>

            <form noValidate onSubmit={handleSaveGuide} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
              <div className="sg-modal-body">
                <div className="sg-form-grid">
                  {/* Blog Title */}
                  <div className="sg-form-group full">
                    <label className="sg-label">
                      <span>Guide / Blog Title <span className="required">*</span></span>
                    </label>
                    <input
                      type="text"
                      className="sg-input"
                      placeholder="e.g. 10 Smart Tips for a Better Online Shopping Experience"
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      required
                    />
                  </div>

                  {/* Category */}
                  <div className="sg-form-group">
                    <label className="sg-label">Category</label>
                    <select
                      className="sg-form-select"
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value)}
                    >
                      {formCategory && !CATEGORIES_LIST.includes(formCategory) && (
                        <option value={formCategory}>{formCategory}</option>
                      )}
                      {CATEGORIES_LIST.filter(c => c !== 'All Categories').map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  {/* Read Time */}
                  <div className="sg-form-group">
                    <label className="sg-label">Read Time</label>
                    <input
                      type="text"
                      className="sg-input"
                      placeholder="e.g. 4 min read"
                      value={formReadTime}
                      onChange={(e) => setFormReadTime(e.target.value)}
                    />
                  </div>

                  {/* Author Name */}
                  <div className="sg-form-group">
                    <label className="sg-label">Author / Publisher</label>
                    <input
                      type="text"
                      className="sg-input"
                      placeholder="e.g. Shopnow4u Team"
                      value={formAuthor}
                      onChange={(e) => setFormAuthor(e.target.value)}
                    />
                  </div>

                  {/* Status */}
                  <div className="sg-form-group">
                    <label className="sg-label">Publishing Status</label>
                    <select
                      className="sg-form-select"
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value)}
                    >
                      <option value="DRAFT">DRAFT (Saved privately)</option>
                      <option value="PUBLISHED">PUBLISHED (Live for customers)</option>
                    </select>
                  </div>

                  {/* Cover Image Uploader */}
                  <div className="sg-form-group full">
                    <label className="sg-label">Cover Banner Image</label>

                    {formCoverImage ? (
                      <div className="sg-upload-preview-wrap">
                        <img
                          src={formCoverImage}
                          alt="Cover Preview"
                          className="sg-upload-preview-img"
                          onError={(e) => {
                            e.currentTarget.onerror = null
                            e.currentTarget.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160" viewBox="0 0 320 160" fill="%23f1f5f9"><rect width="320" height="160" fill="%23f1f5f9"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="%2394a3b8" font-family="sans-serif" font-size="13">Image preview unavailable</text></svg>'
                          }}
                        />
                        <button
                          type="button"
                          className="sg-preview-remove-btn"
                          onClick={() => {
                            setFormCoverImage('')
                            setFormCoverFile(null)
                            if (fileInputRef.current) fileInputRef.current.value = ''
                          }}
                        >
                          <X size={14} /> Remove Image
                        </button>
                      </div>
                    ) : (
                      <div
                        className="sg-upload-dropzone"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <div className="sg-upload-icon-circle">
                          <Upload size={22} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '14px', color: '#0f172a' }}>
                            Click to upload image from computer
                          </div>
                          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                            PNG, JPG, WEBP up to 5MB
                          </div>
                        </div>
                        <input
                          type="file"
                          ref={fileInputRef}
                          style={{ display: 'none' }}
                          accept="image/*"
                          onChange={handleFileChange}
                        />
                      </div>
                    )}

                    <div style={{ marginTop: '12px' }}>
                      <label style={{ fontSize: '12px', fontWeight: 600, color: '#64748b', display: 'block', marginBottom: '4px' }}>
                        Or enter direct image URL:
                      </label>
                      <input
                        type="text"
                        className="sg-input"
                        placeholder="https://images.unsplash.com/... or S3 image URL"
                        value={formCoverImage}
                        onChange={(e) => {
                          setFormCoverImage(e.target.value)
                          setFormCoverFile(null)
                        }}
                      />
                    </div>
                  </div>

                  {/* Excerpt / Summary */}
                  <div className="sg-form-group full">
                    <label className="sg-label">
                      <span>Short Excerpt / Summary (Shown on cards)</span>
                    </label>
                    <textarea
                      className="sg-textarea"
                      placeholder="A short, catchy summary that introduces the blog guide..."
                      rows={2}
                      value={formExcerpt}
                      onChange={(e) => setFormExcerpt(e.target.value)}
                    />
                  </div>

                  {/* Full Article Content with RichText Editor */}
                  <div className="sg-form-group full">
                    <label className="sg-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>Full Blog Content <span className="required">*</span></span>
                      <span style={{ fontSize: '11px', fontWeight: 500, color: '#64748b' }}>
                        Rich Text Editor &bull; Exact spaces, fonts &amp; colors preserved
                      </span>
                    </label>
                    <RichTextEditor
                      value={formContent}
                      onChange={setFormContent}
                      placeholder="Write your shopping advice, tips, recommendations, and reviews here..."
                      minHeight="320px"
                    />
                  </div>

                  {/* Tags */}
                  <div className="sg-form-group full">
                    <label className="sg-label">Tags / Keywords</label>
                    <div className="sg-tags-input-container">
                      {(Array.isArray(formTags) ? formTags : []).map(tag => (
                        <span key={tag} className="sg-tag-chip">
                          #{tag}
                          <button
                            type="button"
                            className="sg-tag-chip-remove"
                            onClick={() => handleRemoveTag(tag)}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                      <input
                        type="text"
                        className="sg-tag-inline-input"
                        placeholder="Type tag and press Enter or add..."
                        value={formTagInput}
                        onChange={(e) => setFormTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            handleAddTag()
                          }
                        }}
                      />
                      {formTagInput && (
                        <button
                          type="button"
                          className="sg-btn-secondary"
                          onClick={handleAddTag}
                          style={{ padding: '4px 10px', fontSize: '12px' }}
                        >
                          Add
                        </button>
                      )}
                    </div>
                  </div>

                  {/* SEO Meta Title */}
                  <div className="sg-form-group">
                    <label className="sg-label">
                      <span>SEO Meta Title</span>
                    </label>
                    <input
                      type="text"
                      className="sg-input"
                      placeholder="e.g. Benefits of Milk"
                      value={formSeoTitle}
                      onChange={(e) => setFormSeoTitle(e.target.value)}
                    />
                  </div>

                  {/* SEO Meta Description */}
                  <div className="sg-form-group">
                    <label className="sg-label">
                      <span>SEO Meta Description</span>
                    </label>
                    <input
                      type="text"
                      className="sg-input"
                      placeholder="e.g. Milk health benefits"
                      value={formSeoDescription}
                      onChange={(e) => setFormSeoDescription(e.target.value)}
                    />
                  </div>

                  {/* Featured Toggle */}
                  <div className="sg-form-group full" style={{ flexDirection: 'row', alignItems: 'center', gap: '10px' }}>
                    <input
                      type="checkbox"
                      id="featured-checkbox"
                      checked={formFeatured}
                      onChange={(e) => setFormFeatured(e.target.checked)}
                      style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                    />
                    <label htmlFor="featured-checkbox" style={{ fontSize: '14px', fontWeight: 600, cursor: 'pointer' }}>
                      Mark as Featured Guide (Highlighted on banners and top lists)
                    </label>
                  </div>
                </div>
              </div>

              <div className="sg-modal-footer">
                <button
                  type="button"
                  className="sg-btn-secondary"
                  onClick={handleCloseUploadModal}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="sg-btn-primary"
                  disabled={isSubmittingBlog}
                  style={{ opacity: isSubmittingBlog ? 0.7 : 1, cursor: isSubmittingBlog ? 'not-allowed' : 'pointer' }}
                >
                  {isSubmittingBlog ? (isEditMode ? 'Saving...' : 'Publishing...') : (isEditMode ? 'Save Changes' : 'Publish Blog Guide')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────
          Modal 2: Preview / Article Reader View
      ───────────────────────────────────────── */}
      {previewGuide && (
        <div className="sg-modal-overlay" onClick={() => setPreviewGuide(null)}>
          <div className="sg-modal-container large" onClick={(e) => e.stopPropagation()}>
            <div className="sg-modal-header">
              <h2>
                <BookOpen size={20} color="#84cc16" />
                Blog Reader Preview
                {isLoadingBlogDetail && (
                  <span style={{ fontSize: '12px', fontWeight: 500, color: '#64748b', marginLeft: '10px' }}>
                    (Syncing details...)
                  </span>
                )}
              </h2>
              <button
                className="sg-modal-close-btn"
                onClick={() => setPreviewGuide(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="sg-modal-body" style={{ padding: 0 }}>
              <div className="sg-preview-hero">
                <img
                  src={previewGuide.coverImage || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300" viewBox="0 0 600 300" fill="%23f1f5f9"><rect width="600" height="300" fill="%23f1f5f9"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="%2394a3b8" font-family="sans-serif" font-size="16">No Image</text></svg>'}
                  alt={previewGuide.title}
                  className="sg-preview-hero-img"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300" viewBox="0 0 600 300" fill="%23f1f5f9"><rect width="600" height="300" fill="%23f1f5f9"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="%2394a3b8" font-family="sans-serif" font-size="16">No Image</text></svg>';
                  }}
                />
              </div>

              <div className="sg-preview-article-body">
                <div className="sg-preview-meta">
                  <span className="sg-category-badge">{previewGuide.category}</span>
                  <span className="sg-card-meta-item">
                    <Calendar size={14} />
                    {previewGuide.publishedDate}
                  </span>
                  <span className="sg-card-meta-item">
                    <Clock size={14} />
                    {previewGuide.readTime}
                  </span>
                  <span className="sg-card-meta-item">
                    <Eye size={14} />
                    {(previewGuide.views || 0).toLocaleString()} Views
                  </span>
                  <span className={`sg-status-badge ${previewGuide.status.toLowerCase()}`}>
                    {previewGuide.status}
                  </span>
                </div>

                <h1 className="sg-preview-title">{previewGuide.title}</h1>

                {previewGuide.excerpt && (
                  <p className="sg-preview-excerpt">{previewGuide.excerpt}</p>
                )}

                <div
                  className="sg-preview-content customer-blog-render"
                  dangerouslySetInnerHTML={{ __html: formatBlogContentForDisplay(previewGuide.content) }}
                />

                {Array.isArray(previewGuide.tags) && previewGuide.tags.length > 0 && (
                  <div className="sg-preview-tags-section">
                    <Tag size={16} color="#64748b" />
                    {previewGuide.tags.map((t, idx) => (
                      <span key={`${t}-${idx}`} className="sg-tag-pill">#{t}</span>
                    ))}
                  </div>
                )}

                {/* SEO Meta Display */}
                {(previewGuide.seoTitle || previewGuide.seoDescription) && (
                  <div style={{ marginTop: '18px', padding: '12px 16px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: '6px' }}>
                      SEO Meta Details
                    </div>
                    {previewGuide.seoTitle && (
                      <div style={{ fontSize: '13px', color: '#0f172a', fontWeight: 600, marginBottom: '3px' }}>
                        {previewGuide.seoTitle}
                      </div>
                    )}
                    {previewGuide.seoDescription && (
                      <div style={{ fontSize: '12px', color: '#64748b' }}>
                        {previewGuide.seoDescription}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="sg-modal-footer">
              <button
                type="button"
                className="sg-btn-secondary"
                onClick={() => setPreviewGuide(null)}
              >
                Close Preview
              </button>
              <button
                type="button"
                className="sg-btn-primary"
                onClick={() => {
                  const toEdit = previewGuide
                  setPreviewGuide(null)
                  handleOpenEditModal(toEdit)
                }}
              >
                <Edit3 size={16} />
                Edit This Guide
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────
          Modal 3: Delete Confirmation
      ───────────────────────────────────────── */}
      {deleteConfirmGuide && (
        <div className="sg-modal-overlay" onClick={() => setDeleteConfirmGuide(null)}>
          <div className="sg-modal-container small" onClick={(e) => e.stopPropagation()}>
            <div className="sg-modal-header">
              <h2 style={{ color: '#dc2626' }}>
                <Trash2 size={20} />
                Delete Shopping Guide
              </h2>
              <button
                className="sg-modal-close-btn"
                onClick={() => setDeleteConfirmGuide(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="sg-modal-body">
              <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.5, color: '#334155' }}>
                Are you sure you want to permanently delete <strong>"{deleteConfirmGuide.title}"</strong>?
              </p>
              <p style={{ margin: '8px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
                This action cannot be undone. Customers will no longer be able to read this shopping guide.
              </p>
            </div>

            <div className="sg-modal-footer">
              <button
                type="button"
                className="sg-btn-secondary"
                onClick={() => setDeleteConfirmGuide(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="sg-btn-primary"
                style={{
                  background: '#dc2626',
                  color: '#ffffff',
                  boxShadow: '0 4px 12px rgba(220, 38, 38, 0.3)',
                  opacity: isDeletingBlog ? 0.7 : 1,
                  cursor: isDeletingBlog ? 'not-allowed' : 'pointer'
                }}
                onClick={handleConfirmDelete}
                disabled={isDeletingBlog}
              >
                {isDeletingBlog ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
