import type { SupabaseClient } from '@supabase/supabase-js'

export function passwordError(password: string, repeat: string) {
  if (password.trim().length < 10 || new TextEncoder().encode(password).length > 72)
    return '비밀번호는 10자 이상, 72바이트 이하로 입력해 주세요.'
  return password === repeat ? '' : '비밀번호가 일치하지 않습니다.'
}

export async function changePassword(
  auth: SupabaseClient['auth'],
  user: { id: string; email: string },
  current: string,
  password: string,
  repeat: string,
) {
  const error = passwordError(password, repeat)
  if (error) return error
  if (!current || current === password) return '현재 비밀번호와 다른 새 비밀번호를 입력해 주세요.'
  // Use a separate, non-persistent client so another tab cannot switch the target.
  const login = await auth.signInWithPassword({ email: user.email, password: current })
  if (login.error) return login.error.status === 429
    ? '잠시 후 다시 시도해 주세요.'
    : '현재 비밀번호를 확인해 주세요.'
  try {
    if (login.data.user.id !== user.id) return '계정이 변경되었습니다. 다시 로그인해 주세요.'
    const result = await auth.updateUser({ current_password: current, password })
    if (result.error) return '변경하지 못했습니다. 새 비밀번호를 확인해 주세요.'
    return ''
  } finally {
    await auth.signOut({ scope: 'local' })
  }
}
