import { describe, expect, it } from 'vitest'
import { verificationInput } from './VerifyEmailPage'

describe('verificationInput', () => {
  it('reads a complete email verification challenge', () => {
    expect(verificationInput('#challenge=019fb000-0000-7000-8000-000000000001&token=abcdefghijklmnopqrstuvwxyz123456')).toEqual({
      challengeId: '019fb000-0000-7000-8000-000000000001',
      token: 'abcdefghijklmnopqrstuvwxyz123456',
    })
  })

  it('rejects missing and truncated verification data', () => {
    expect(verificationInput('#challenge=019fb000-0000-7000-8000-000000000001')).toBeNull()
    expect(verificationInput('#challenge=019fb000-0000-7000-8000-000000000001&token=short')).toBeNull()
  })
})
