import { currentBrand, type BrandId } from '../core/brand/brand'

// Λογότυπο (ίδιο σχέδιο με public/favicon.svg και public/favicon-isowise.svg).
// Limoxis Observer: L με πράσινη κουκκίδα. ISOWISE (ΙΑΣΩ): I πράσινο και L στο ίδιο ναυτικό μπλε.
interface BrandMarkProps { size?: number; className?: string; tone?: 'dark' | 'light'; brand?: BrandId }

export function BrandMark({size=40,className='',tone='dark',brand}: BrandMarkProps){
  const current=brand?brand:currentBrand().id
  const bg=tone==='light'?'#ffffff':'#173a63',fg=tone==='light'?'#173a63':'#ffffff'
  return <svg className={`brand-mark-svg ${className}`.trim()} width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={current==='isowise'?'ISOWISE Limoxis':'Limoxis Observer'}>
    <rect width="64" height="64" rx="15" fill={bg}/>
    {current==='isowise'
      ?<><rect x="15" y="14" width="8" height="36" rx="1" fill="#8fc7bd"/><path d="M28 14h8v28h15v8H28z" fill={fg}/></>
      :<><path d="M18 14h9v27h19v9H18z" fill={fg}/><circle cx="43" cy="21" r="7" fill="#8fc7bd"/></>}
  </svg>
}

// Το όνομα δίπλα στο λογότυπο: «ISOWISE» με το «Limoxis» μικρότερο, δεξιά και λίγο πιο χαμηλά.
// Το «Limoxis» στο πράσινο του λογότυπου: ανοιχτό σε σκούρο φόντο, σκούρο σε ανοιχτό (tone="light").
export function BrandName({className='',tone='dark'}: {className?: string; tone?: 'dark' | 'light'}){
  const brand=currentBrand()
  if(!brand.suffix) return <strong className={className||undefined}>{brand.word}</strong>
  return <strong className={`brand-name-split ${className}`.trim()} aria-label={brand.name}>{brand.word}<small aria-hidden="true" style={{color:tone==='light'?'#3d8a7e':'#8fc7bd'}}>{brand.suffix}</small></strong>
}
