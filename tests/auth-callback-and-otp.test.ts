import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  buildAuthRedirectUrl,
  hasAuthCallbackParams,
  parseAuthCallbackUrl,
} from '../src/lib/auth/authCallback';

const mockSignUp = vi.fn();
const mockVerifyOtp = vi.fn();
const mockResend = vi.fn();
const mockGetSession = vi.fn();
const mockSetSession = vi.fn();
const mockExchangeCodeForSession = vi.fn();
const mockOnAuthStateChange = vi.fn();

const mockSingle = vi.fn();
const mockEq = vi.fn(() => ({ single: mockSingle }));
const mockSelect = vi.fn(() => ({ eq: mockEq }));
const mockUpsert = vi.fn(async () => ({ data: null, error: null }));

vi.mock('../src/lib/supabase/client', () => ({
  isSupabaseConfigured: () => true,
  getSupabaseUrl: () => 'https://ucaavthzcmobobilbmqu.supabase.co',
  getSupabaseAnonKey: () => 'test-publishable-key-placeholder-value',
  getSupabaseClient: () => ({
    auth: {
      signUp: mockSignUp,
      verifyOtp: mockVerifyOtp,
      resend: mockResend,
      getSession: mockGetSession,
      setSession: mockSetSession,
      exchangeCodeForSession: mockExchangeCodeForSession,
      onAuthStateChange: mockOnAuthStateChange,
    },
    from: () => ({
      select: mockSelect,
      upsert: mockUpsert,
    }),
  }),
}));

describe('NAFAS Auth Callback, Implicit Flow, Instant Signup & 6-Digit OTP', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: () => {} } },
    });
    mockSingle.mockResolvedValue({
      data: {
        id: 'user-1',
        email: 'citizen@example.com',
        full_name: 'أحمد العراقي',
        role: 'citizen',
        governorate_id: 'baghdad',
        points: 0,
        is_verified_volunteer: false,
        mfa_enabled: false,
        is_suspended: false,
        created_at: '2026-12-11T00:00:00.000Z',
        updated_at: '2026-12-11T00:00:00.000Z',
      },
      error: null,
    });
  });

  it('configures implicit flow with detectSessionInUrl and persistSession in supabase client', () => {
    const clientSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/lib/supabase/client.ts'),
      'utf8'
    );
    expect(clientSrc).toContain("flowType: 'implicit'");
    expect(clientSrc).toContain('detectSessionInUrl: true');
    expect(clientSrc).toContain('persistSession: true');
  });

  it('parses #access_token, ?code, ?token_hash, and error callbacks accurately before cleanup', () => {
    const implicit = parseAuthCallbackUrl(
      '',
      '#access_token=tok_abc&refresh_token=ref_xyz&type=signup'
    );
    expect(implicit).toEqual({
      kind: 'implicit_tokens',
      accessToken: 'tok_abc',
      refreshToken: 'ref_xyz',
      authType: 'signup',
    });

    const pkce = parseAuthCallbackUrl('?code=pkce-code-777', '');
    expect(pkce).toEqual({
      kind: 'pkce_code',
      code: 'pkce-code-777',
    });

    const tokenHash = parseAuthCallbackUrl('?token_hash=th_999&type=signup', '');
    expect(tokenHash).toEqual({
      kind: 'token_hash',
      tokenHash: 'th_999',
      otpType: 'signup',
    });

    const expiredErr = parseAuthCallbackUrl(
      '',
      '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'
    );
    expect(expiredErr.kind).toBe('error');
    if (expiredErr.kind === 'error') {
      expect(expiredErr.errorCode).toBe('otp_expired');
      expect(expiredErr.messageAr).toContain('انتهت صلاحية رابط التأكيد');
    }

    const pkceVerifierErr = parseAuthCallbackUrl(
      '?error=invalid_request&error_description=both+auth+code+and+code+verifier+should+be+non-empty',
      ''
    );
    expect(pkceVerifierErr.kind).toBe('error');
    if (pkceVerifierErr.kind === 'error') {
      expect(pkceVerifierErr.messageAr).toContain('متصفح مختلف');
    }

    expect(hasAuthCallbackParams('', '#workshops')).toBe(false);
    expect(hasAuthCallbackParams('', '#error=access_denied')).toBe(true);
  });

  it('builds redirect URLs with /nafas-iraq/ basePath and optional NEXT_PUBLIC_SITE_URL without localhost', () => {
    const prevDeployTarget = process.env.DEPLOY_TARGET;
    const prevSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    process.env.DEPLOY_TARGET = 'gh-pages';
    delete process.env.NEXT_PUBLIC_SITE_URL;
    try {
      expect(buildAuthRedirectUrl()).toBe('https://mahamadfared1029-spec.github.io/nafas-iraq/');
      expect(buildAuthRedirectUrl('#reset-password')).toBe(
        'https://mahamadfared1029-spec.github.io/nafas-iraq/#reset-password'
      );

      process.env.NEXT_PUBLIC_SITE_URL = 'https://custom.nafas-iraq.example';
      expect(buildAuthRedirectUrl()).toBe('https://custom.nafas-iraq.example/');
      expect(buildAuthRedirectUrl('#reset-password')).toBe('https://custom.nafas-iraq.example/#reset-password');

      const authSvcSrc = fs.readFileSync(path.resolve(__dirname, '../src/lib/auth/authService.ts'), 'utf8');
      const authCbSrc = fs.readFileSync(path.resolve(__dirname, '../src/lib/auth/authCallback.ts'), 'utf8');
      expect(authSvcSrc).not.toMatch(/localhost:3000/);
      expect(authCbSrc).not.toMatch(/localhost:3000/);
    } finally {
      process.env.DEPLOY_TARGET = prevDeployTarget;
      if (prevSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
      else process.env.NEXT_PUBLIC_SITE_URL = prevSiteUrl;
    }
  });

  it('handles all 4 Supabase signup return cases accurately without false email-sent claims', async () => {
    const prevDeployTarget = process.env.DEPLOY_TARGET;
    process.env.DEPLOY_TARGET = 'gh-pages';
    try {
      const { nafasAuth } = await import('../src/lib/auth/authService');

      // Case A: 429 / over_email_send_rate_limit error
      mockSignUp.mockResolvedValueOnce({
        data: { user: null, session: null },
        error: { status: 429, code: 'over_email_send_rate_limit', message: 'Email rate limit exceeded' },
      });
      await expect(
        nafasAuth.signUp({
          email: 'rate@example.com',
          password: 'StrongPassword123',
          fullName: 'أحمد العراقي',
          governorateId: 'baghdad',
        })
      ).rejects.toThrow('تم تجاوز حد إرسال رسائل التفعيل مؤقتاً، يرجى المحاولة بعد قليل أو التواصل مع الدعم.');

      // Case B: Instant session returned (Confirm email OFF)
      const fakeSession = {
        access_token: 'instant-jwt-token',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: {
          id: 'user-1',
          email: 'citizen@example.com',
          identities: [{ id: 'id-1' }],
          user_metadata: { full_name: 'أحمد العراقي', governorate_id: 'baghdad' },
          created_at: '2026-12-11T00:00:00.000Z',
        },
      };
      mockSignUp.mockResolvedValueOnce({
        data: { user: fakeSession.user, session: fakeSession },
        error: null,
      });
      const instantRes = await nafasAuth.signUp({
        email: 'citizen@example.com',
        password: 'StrongPassword123',
        fullName: 'أحمد العراقي',
        governorateId: 'baghdad',
      });
      expect(mockSignUp).toHaveBeenLastCalledWith(
        expect.objectContaining({
          email: 'citizen@example.com',
          options: expect.objectContaining({
            emailRedirectTo: 'https://mahamadfared1029-spec.github.io/nafas-iraq/',
          }),
        })
      );
      expect(instantRes.hasSession).toBe(true);
      expect(instantRes.emailSent).toBe(false);
      expect(instantRes.messageAr).toBe('تم إنشاء حسابك وتسجيل الدخول بنجاح');
      expect(nafasAuth.isAuthenticated()).toBe(true);
      await nafasAuth.signOut();

      // Case C: Already registered in Supabase (empty identities + session === null)
      mockSignUp.mockResolvedValueOnce({
        data: {
          user: {
            id: 'user-existing',
            email: 'existing@example.com',
            identities: [],
          },
          session: null,
        },
        error: null,
      });
      const existingRes = await nafasAuth.signUp({
        email: 'existing@example.com',
        password: 'StrongPassword123',
        fullName: 'أحمد العراقي',
        governorateId: 'baghdad',
      });
      expect(existingRes.success).toBe(false);
      expect(existingRes.hasSession).toBe(false);
      expect(existingRes.alreadyRegistered).toBe(true);
      expect(existingRes.emailSent).toBe(false);
      expect(existingRes.messageAr).toBe(
        'هذا البريد الإلكتروني مسجّل مسبقاً. يرجى تسجيل الدخول أو استخدام خيار استعادة كلمة المرور.'
      );
      expect(nafasAuth.isAuthenticated()).toBe(false);

      // Case D: Brand new signup with identities and no session (email genuinely sent)
      mockSignUp.mockResolvedValueOnce({
        data: {
          user: {
            id: 'user-new',
            email: 'newuser@example.com',
            identities: [{ id: 'identity-1' }],
          },
          session: null,
        },
        error: null,
      });
      const sentRes = await nafasAuth.signUp({
        email: 'newuser@example.com',
        password: 'StrongPassword123',
        fullName: 'أحمد العراقي',
        governorateId: 'baghdad',
      });
      expect(sentRes.success).toBe(true);
      expect(sentRes.hasSession).toBe(false);
      expect(sentRes.alreadyRegistered).toBe(false);
      expect(sentRes.emailSent).toBe(true);
      expect(sentRes.messageAr).toBe(
        'تم إرسال رابط التفعيل إلى بريدك الإلكتروني (يرجى تفقد مجلد الرسائل غير المرغوب فيها Spam أيضاً)'
      );
    } finally {
      process.env.DEPLOY_TARGET = prevDeployTarget;
    }
  });

  it('supports 6-digit email OTP verification and 1-click resend when Confirm email is ON', async () => {
    const { nafasAuth } = await import('../src/lib/auth/authService');

    const fakeSession = {
      access_token: 'otp-verified-jwt',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: {
        id: 'user-1',
        email: 'citizen@example.com',
        user_metadata: { full_name: 'أحمد العراقي', governorate_id: 'baghdad' },
        created_at: '2026-12-11T00:00:00.000Z',
      },
    };
    mockVerifyOtp.mockResolvedValueOnce({
      data: { user: fakeSession.user, session: fakeSession },
      error: null,
    });
    mockResend.mockResolvedValueOnce({ data: {}, error: null });

    const otpRes = await nafasAuth.verifyEmailOtp('citizen@example.com', '123456');
    expect(mockVerifyOtp).toHaveBeenCalledWith({
      email: 'citizen@example.com',
      token: '123456',
      type: 'signup',
    });
    expect(otpRes.success).toBe(true);
    expect(nafasAuth.isAuthenticated()).toBe(true);

    const resendRes = await nafasAuth.resendSignupConfirmation('citizen@example.com');
    expect(mockResend).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'signup',
        email: 'citizen@example.com',
      })
    );
    expect(resendRes.success).toBe(true);
    await nafasAuth.signOut();

    const overlaySrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/intro/NafasIntroOverlay.tsx'),
      'utf8'
    );
    expect(overlaySrc).toContain('nafasAuth.didReturnFromAuthCallback()');
  });
});
