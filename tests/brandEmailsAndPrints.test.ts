import { describe, expect, it } from 'vitest'
import { readSource } from './helpers/readSource'
import { EMAIL_BRAND, emailBrandFor, emailBrandForOrigin, type EmailBrand } from '../supabase/functions/_shared/emailBrand.ts'
import { demoAccessEmail, invitationEmail, passwordResetEmail, usernameReminderEmail } from '../supabase/functions/_shared/emailTemplates.ts'
import { accountAccessAddedEmail, accountBatchSummaryEmail, accountCreatedEmail, accountReadyEmail } from '../supabase/functions/_shared/accountCreatedEmail.ts'
import { committeeMinutesApprovalEmail, committeeMinutesExternalApprovalEmail } from '../supabase/functions/_shared/committeeApprovalEmail.ts'
import { supplierCertificateRenewalEmail, supplierCertificateSubmittedEmail } from '../supabase/functions/_shared/supplierCertificateEmail.ts'
import { trainingInvitationEmail } from '../supabase/functions/_shared/trainingInvitationEmail.ts'

const ISOWISE: EmailBrand = { name: 'ISOWISE Limoxis', appUrl: 'https://isowise-iaso.limoxis.gr' }
const actionUrl = 'https://www.limoxis.com/activate'
const NOW = new Date('2026-10-20T09:00:00Z')

type Mail = { subject?: string, html: string, text?: string }
const asMail = (value: string | Mail): Mail => typeof value === 'string' ? { html: value } : value
const all = (mail: Mail) => [mail.subject || '', mail.html, mail.text || ''].join('\n')

// Each template, rendered with an optional brand.
const TEMPLATES: Record<string, (brand?: EmailBrand) => string | Mail> = {
  invitation: brand => invitationEmail({ fullName: 'Μαρία', orgName: 'ΙΑΣΩ', username: 'MP12345', activationUrl: actionUrl, brand }),
  passwordReset: brand => passwordResetEmail({ fullName: 'Μαρία', actionUrl, brand }),
  usernameReminder: brand => usernameReminderEmail({ fullName: 'Μαρία', username: 'MP12345', brand }),
  demoAccess: brand => demoAccessEmail({ label: 'Demo', username: 'MP12345', validFrom: '01/12/2026', validUntil: '31/12/2026', actionUrl, brand }),
  accountCreated: brand => accountCreatedEmail({ organizationName: 'ΙΑΣΩ', username: 'MP12345', actionUrl, brand }),
  accountAccessAdded: brand => accountAccessAddedEmail({ organizationName: 'ΙΑΣΩ', username: 'MP12345', actionUrl, brand }),
  accountReady: brand => accountReadyEmail({ organizationName: 'ΙΑΣΩ', username: 'MP12345', actionUrl, brand }),
  accountBatchSummary: brand => accountBatchSummaryEmail({ organizationName: 'ΙΑΣΩ', people: [{ name: 'Μαρία', outcome: 'created' }], actionUrl, brand }),
  committeeApproval: brand => committeeMinutesApprovalEmail({ committeeName: 'ΕΝΛ', meetingTitle: 'Συνεδρίαση', actionUrl, brand }),
  committeeExternal: brand => committeeMinutesExternalApprovalEmail({ memberName: 'Μαρία', organizationName: 'ΙΑΣΩ', committeeName: 'ΕΝΛ', meetingTitle: 'Συνεδρίαση', actionUrl, brand }),
  supplierRenewal: brand => supplierCertificateRenewalEmail({ organizationName: '', supplierName: 'Προμηθευτής', certificates: [{ type: 'ISO 22000', number: 'FS-1', expiresOn: '2026-09-01' }], actionUrl, now: NOW, brand }),
  supplierSubmitted: brand => supplierCertificateSubmittedEmail({ organizationName: '', certificates: [{ supplier: 'Προμηθευτής', type: 'ISO 22000' }], actionUrl, brand }),
  trainingInvitation: brand => trainingInvitationEmail({ programTitle: 'Υγιεινή χεριών', employeeName: 'Μαρία', actionUrl, brand }),
}

describe('email brand per hospital', () => {
  it('maps only the ΙΑΣΩ address to ISOWISE Limoxis and its own link', () => {
    expect(emailBrandForOrigin('https://isowise-iaso.limoxis.gr')).toEqual(ISOWISE)
    expect(emailBrandForOrigin('https://ISOWISE-IASO.limoxis.gr/')).toEqual(ISOWISE)
    expect(emailBrandForOrigin(null, 'https://app.example/')).toEqual({ name: 'Limoxis Observer', appUrl: 'https://app.example' })
    expect(emailBrandForOrigin('https://other.limoxis.gr', 'https://www.limoxis.com')).toEqual(EMAIL_BRAND)
    expect(emailBrandForOrigin('not a url')).toEqual(EMAIL_BRAND)
  })

  it('reads organization_network_policies.app_origin of the organization and falls back on errors', async () => {
    const calls: string[] = []
    const admin = (origin: string | null, fail = false) => ({ from: (table: string) => { calls.push(table); return { select: () => ({ eq: () => ({ maybeSingle: async () => { if (fail) throw new Error('down'); return { data: origin ? { app_origin: origin } : null } } }) }) } } })
    expect(await emailBrandFor(admin('https://isowise-iaso.limoxis.gr'), 'org-1')).toEqual(ISOWISE)
    expect(calls).toEqual(['organization_network_policies'])
    expect(await emailBrandFor(admin(null), 'org-2', 'https://www.limoxis.com')).toEqual(EMAIL_BRAND)
    expect(await emailBrandFor(admin(null, true), 'org-3')).toEqual(EMAIL_BRAND)
    expect(await emailBrandFor(admin('https://isowise-iaso.limoxis.gr'), null)).toEqual(EMAIL_BRAND)
  })

  for (const [name, render] of Object.entries(TEMPLATES)) {
    it(`${name}: unchanged by default, ISOWISE Limoxis with the ΙΑΣΩ brand`, () => {
      const plain = asMail(render())
      expect(all(plain)).toContain('Limoxis Observer')
      expect(asMail(render(EMAIL_BRAND))).toEqual(plain)
      const branded = all(asMail(render(ISOWISE)))
      expect(branded).toContain('ISOWISE Limoxis')
      expect(branded).not.toContain('Limoxis Observer')
      expect(branded).not.toContain('${')
    })
  }

  it('the sign-in instructions name the hospital’s own address', () => {
    expect(accountCreatedEmail({ username: 'MP12345', actionUrl }).text).toContain('Συνδεθείτε από το www.limoxis.com')
    expect(accountCreatedEmail({ username: 'MP12345', actionUrl, brand: ISOWISE }).text).toContain('Συνδεθείτε από το isowise-iaso.limoxis.gr')
    expect(accountReadyEmail({ username: 'MP12345', actionUrl, brand: ISOWISE }).html).toContain('isowise-iaso.limoxis.gr')
  })

  it('the senders read the brand of the hospital and build links on its address', () => {
    const outbox = readSource('supabase/functions/process-notification-outbox/index.ts')
    expect(outbox).toContain('const brand=await emailBrandFor(admin,organizationId,appUrl)')
    expect(outbox).toContain('const actionUrl=`${brand.appUrl}${payload.path||\'/\'}`')
    expect(outbox).toContain('from:`${brand.name} <${smtpUser}>`')
    const scheduled = readSource('supabase/functions/platform-scheduled-tasks/index.ts')
    expect(scheduled).toContain("select('id,organization_id,notification_type,recipient_email,subject,payload,attempts')")
    expect(scheduled).toContain('const brand=await brandFor(row.organization_id)')
    expect(scheduled).toContain('from:`${brand.name} <${smtpUser}>`')
    expect(readSource('supabase/functions/platform-bulk-create-accounts/index.ts')).toContain('const brand=await emailBrandFor(admin,org.id,appUrl)')
    expect(readSource('supabase/functions/create-organization-user/index.ts')).toContain('await emailBrandFor(admin,organizationId,')
    expect(readSource('supabase/functions/manage-organization-user/index.ts').match(/await emailBrandFor\(admin,organizationId,/g)).toHaveLength(3)
  })
})

describe('print footers and product messages use the brand of the address', () => {
  it('every print or export footer takes the name from currentBrand()', () => {
    for (const file of ['src/features/controls/controlExpiryPrint.ts', 'src/features/controls/controlStructured.ts', 'src/features/library/libraryModel.ts', 'src/features/surveillance/clinicalRecordLabels.ts', 'src/features/training/trainingCertificate.ts', 'src/features/analysis/AnalysisPage.tsx', 'src/core/errors/AppErrorBoundary.tsx', 'src/features/quality/resources/SupplierCertificatePage.tsx', 'src/features/training/TrainingAccessPage.tsx', 'src/features/committees/MinutesApprovalPage.tsx']) {
      const source = readSource(file)
      expect(source, file).toContain('currentBrand().name')
      // Only console messages may still name the product literally.
      expect(source.split('\n').filter(line => line.includes('Limoxis Observer') && !line.includes('console')), file).toEqual([])
    }
  })

  it('the logout confirmation names the brand of the address', () => {
    expect(readSource('src/app/AppShell.tsx')).toContain("t('logoutConfirmMessage').replace('Limoxis Observer',currentBrand().name)")
  })
})
