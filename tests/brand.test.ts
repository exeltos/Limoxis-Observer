import { describe, expect, it } from 'vitest'
import { brandForHost } from '../src/core/brand/brand'
import { readSource } from './helpers/readSource'

describe('όνομα και λογότυπο ανά διεύθυνση', () => {
  it('το ΙΑΣΩ στη δική του διεύθυνση είναι ISOWISE Limoxis', () => {
    const brand = brandForHost('isowise-iaso.limoxis.gr')
    expect(brand.id).toBe('isowise')
    expect(brand.name).toBe('ISOWISE Limoxis')
    expect(brand.favicon).toBe('/favicon-isowise.svg')
    expect(brandForHost('ISOWISE-IASO.limoxis.gr').id).toBe('isowise')
  })

  it('όλες οι άλλες διευθύνσεις μένουν Limoxis Observer', () => {
    for (const host of ['www.limoxis.com', 'limoxis-observer.netlify.app', 'localhost', '', null]) {
      expect(brandForHost(host).name).toBe('Limoxis Observer')
    }
  })

  it('οι οθόνες σύνδεσης και το μενού παίρνουν το όνομα από μία πηγή', () => {
    for (const file of ['src/app/AppShell', 'src/features/auth/LoginPage', 'src/features/auth/ResetPasswordPage', 'src/features/auth/ForgotAccessPage', 'src/features/auth/ActivateAccountPage', 'src/features/auth/ForcePasswordChangePage']) {
      const source = readSource(file + '.tsx')
      expect(source, file).toContain('<BrandName/>')
      expect(source, file).not.toContain('<strong>Limoxis Observer</strong>')
    }
    expect(readSource('src/core/auth/ProtectedRoute.tsx')).toContain("currentBrand().id === 'limoxis'")
  })
})
