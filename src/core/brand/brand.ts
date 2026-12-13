// Όνομα και λογότυπο ανά διεύθυνση: το ΙΑΣΩ ανοίγει την εφαρμογή μόνο από τη δική του διεύθυνση
// (organization_network_policies.app_origin) και εκεί φαίνεται ως «ISOWISE Limoxis» με το λογότυπο Γ.
// Όλες οι άλλες διευθύνσεις μένουν «Limoxis Observer». Κρίνεται πριν τη σύνδεση, από τη διεύθυνση.
export type BrandId = 'limoxis' | 'isowise'

export interface Brand {
  id: BrandId
  // Το πλήρες όνομα ως απλό κείμενο (τίτλος καρτέλας, μηνύματα, υποσέλιδα).
  name: string
  // Η μεγάλη λέξη του λογότυπου και η μικρή δεξιά της (κενή για το Limoxis Observer).
  word: string
  suffix: string
  favicon: string
}

const BRANDS: Record<BrandId, Brand> = {
  limoxis: { id: 'limoxis', name: 'Limoxis Observer', word: 'Limoxis Observer', suffix: '', favicon: '/favicon.svg' },
  isowise: { id: 'isowise', name: 'ISOWISE Limoxis', word: 'ISOWISE', suffix: 'Limoxis', favicon: '/favicon-isowise.svg' },
}

const HOST_BRANDS: Record<string, BrandId> = {
  'isowise-iaso.limoxis.gr': 'isowise',
}

export function brandForHost(hostname: string | null | undefined): Brand {
  return BRANDS[HOST_BRANDS[String(hostname || '').toLowerCase()] || 'limoxis']
}

// Στην ανάπτυξη (και στις εικόνες ελέγχου) το «?brand=isowise» δείχνει το λογότυπο χωρίς τη διεύθυνση.
function previewBrand(): BrandId | null {
  if (!import.meta.env?.DEV || typeof window === 'undefined') return null
  const value = new URLSearchParams(window.location.search).get('brand')
  return value === 'isowise' || value === 'limoxis' ? value : null
}

// The open hospital's brand (organizations.product_brand), set by the app shell while a hospital is open
// (owner, 13/12/2026): IASO shows «ISOWISE Limoxis» from any address, the Platform Owner inside it included.
// Without an open hospital (sign-in, the platform) the address decides.
let tenantBrand: BrandId | null = null
export function setTenantBrand(id: string | null | undefined): boolean {
  const next: BrandId | null = id === 'isowise' || id === 'limoxis' ? id : null
  if (next === tenantBrand) return false
  tenantBrand = next
  return true
}

export function currentBrand(): Brand {
  const preview = previewBrand()
  if (preview) return BRANDS[preview]
  if (tenantBrand) return BRANDS[tenantBrand]
  return brandForHost(typeof window === 'undefined' ? '' : window.location.hostname)
}

// Τίτλος καρτέλας και εικονίδιο, μία φορά στην εκκίνηση.
export function applyDocumentBrand(brand: Brand = currentBrand()) {
  if (typeof document === 'undefined') return
  document.title = brand.name
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (icon && icon.getAttribute('href') !== brand.favicon) icon.setAttribute('href', brand.favicon)
}
