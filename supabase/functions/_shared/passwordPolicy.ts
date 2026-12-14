// The one password policy of the platform (the same as src/features/auth/passwordStrength.ts and
// SurgiTrack): 10–72 characters with a letter (of any alphabet) and a number. 72 is the most the
// sign-in service keeps.
export const PASSWORD_MIN=10
export const PASSWORD_MAX=72
export const passwordOk=(p:unknown)=>typeof p==='string'&&p.length>=PASSWORD_MIN&&p.length<=PASSWORD_MAX&&/\p{L}/u.test(p)&&/\d/.test(p)
