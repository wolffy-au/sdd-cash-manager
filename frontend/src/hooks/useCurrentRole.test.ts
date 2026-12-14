import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { useCurrentRole } from './useCurrentRole';

const base64url = (value: string) => btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const makeToken = (payload: object) => `${base64url('{"alg":"none"}')}.${base64url(JSON.stringify(payload))}.sig`;

afterEach(() => {
  localStorage.clear();
});

describe('useCurrentRole', () => {
  test('returns no roles and isOperator=false when no token is stored', () => {
    const { result } = renderHook(() => useCurrentRole());
    expect(result.current.roles).toEqual([]);
    expect(result.current.isOperator).toBe(false);
  });

  test('returns no roles when the token is malformed', () => {
    localStorage.setItem('auth-token', 'not-a-jwt');
    const { result } = renderHook(() => useCurrentRole());
    expect(result.current.roles).toEqual([]);
    expect(result.current.isOperator).toBe(false);
  });

  test('decodes roles from a valid token and recognises OPERATOR', () => {
    localStorage.setItem('auth-token', makeToken({ sub: 'user-1', roles: ['OPERATOR'] }));
    const { result } = renderHook(() => useCurrentRole());
    expect(result.current.roles).toEqual(['OPERATOR']);
    expect(result.current.isOperator).toBe(true);
  });

  test('recognises ADMIN as able to adjust balances too', () => {
    localStorage.setItem('auth-token', makeToken({ sub: 'user-1', roles: ['ADMIN'] }));
    const { result } = renderHook(() => useCurrentRole());
    expect(result.current.isOperator).toBe(true);
  });

  test('VIEWER role cannot adjust balances', () => {
    localStorage.setItem('auth-token', makeToken({ sub: 'user-1', roles: ['VIEWER'] }));
    const { result } = renderHook(() => useCurrentRole());
    expect(result.current.isOperator).toBe(false);
  });

  /* Role.OPERATOR.value is "operator" (lib/auth.py), so real tokens carry
     lowercase role strings — not the uppercase literals used above. */
  test('recognises the lowercase roles the backend actually issues', () => {
    localStorage.setItem('auth-token', makeToken({ sub: 'user-1', roles: ['operator'] }));
    const { result } = renderHook(() => useCurrentRole());
    expect(result.current.isOperator).toBe(true);
  });
});
