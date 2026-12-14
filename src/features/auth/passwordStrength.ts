// The one password policy of the platform (owner, 14/12/2026, the same as SurgiTrack): 10–72
// characters with a letter (of any alphabet) and a number. Wherever a password is set (activation,
// first sign-in, reset, «Ο λογαριασμός μου», «Τον ορίζω εγώ»); the server checks the same
// (supabase/functions/_shared/passwordPolicy.ts). 72 is the most the sign-in service keeps.
export const PASSWORD_MIN = 10
export const PASSWORD_MAX = 72

export const passwordOk = (password: unknown) =>
  typeof password === 'string' && password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX && /\p{L}/u.test(password) && /\d/.test(password)

// The rules as the screens tick them off while the person types, with the match of the repeat field.
export function passwordRules(password = '', confirm = '') {
  return {
    length: password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX,
    letter: /\p{L}/u.test(password),
    number: /\d/.test(password),
    match: password === confirm && password.length > 0,
  }
}

export const passwordRuleLabels = (en: boolean): Record<keyof ReturnType<typeof passwordRules>, string> => ({
  length: en ? `At least ${PASSWORD_MIN} characters` : `Τουλάχιστον ${PASSWORD_MIN} χαρακτήρες`,
  letter: en ? 'A letter' : 'Ένα γράμμα',
  number: en ? 'A number' : 'Ένας αριθμός',
  match: en ? 'Both passwords match' : 'Οι δύο κωδικοί ταιριάζουν',
})

// One line for forms that state the policy in text.
export const passwordPolicyText = (en: boolean) =>
  en ? `At least ${PASSWORD_MIN} characters, with a letter and a number.` : `Τουλάχιστον ${PASSWORD_MIN} χαρακτήρες, με ένα γράμμα και έναν αριθμό.`
