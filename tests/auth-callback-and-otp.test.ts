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

  it('builds redirect URLs with /nafas-iraq/ basePath for gh-pages', () => {
    const prevDeployTarget = process.env.DEPLOY_TARGET;
    process.env.DEPLOY_TARGET = 'gh-pages';
    try {
      expect(buildAuthRedirectUrl()).toBe('https://mahamadfared1029-spec.github.io/nafas-iraq/');
      expect(buildAuthRedirectUrl('#reset-password')).toBe(
        'https://mahamadfared1029-spec.github.io/nafas-iraq/#reset-password'
      );
    } finally {
      process.env.DEPLOY_TARGET = prevDeployTarget;
    }
  });

  it('supports instant signup login when Confirm email is OFF (data.session present)', async () => {
    const prevDeployTarget = process.env.DEPLOY_TARGET;
    process.env.DEPLOY_TARGET = 'gh-pages';
    try {
      const fakeSession = {
        access_token: 'instant-jwt-token',
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: {
          id: 'user-1',
          email: 'citizen@example.com',
          user_metadata: { full_name: 'أحمد العراقي', governorate_id: 'baghdad' },
          created_at: '2026-12-11T00:00:00.000Z',
        },
      };
      mockSignUp.mockResolvedValueOnce({
        data: { user: fakeSession.user, session: fakeSession },
        error: null,
      });

      const { nafasAuth } = await import('../src/lib/auth/authService');
      const res = await nafasAuth.signUp({
        email: 'citizen@example.com',
        password: 'StrongPassword123',
        fullName: 'أحمد العراقي',
        governorateId: 'baghdad',
      });

      expect(mockSignUp).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'citizen@example.com',
          options: expect.objectContaining({
            emailRedirectTo: 'https://mahamadfared1029-spec.github.io/nafas-iraq/',
          }),
        })
      );
      expect(res.hasSession).toBe(true);
      expect(nafasAuth.isAuthenticated()).toBe(true);
      await nafasAuth.signOut();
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
