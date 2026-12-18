// Change password: checks on the phone first (length, both new ones match),
// then the server checks the current password and ends every other session.
import { useState } from 'react';
import { useOnline } from '../data/network';
import { useAuth } from '../lib/auth';

export const PASSWORD_MIN = 8;

export function useChangePasswordViewModel() {
  const { changePassword } = useAuth();
  const online = useOnline();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const tooShort = next.length > 0 && next.length < PASSWORD_MIN;
  const mismatch = repeat.length > 0 && next !== repeat;
  const canSave = Boolean(current && next.length >= PASSWORD_MIN && next === repeat) && !saving;

  async function save() {
    if (!canSave) return false;
    if (!online) {
      setError('Necesitás conexión para cambiar la contraseña.');
      return false;
    }
    if (next === current) {
      setError('La contraseña nueva tiene que ser distinta de la actual.');
      return false;
    }
    setSaving(true);
    setError(null);
    try {
      await changePassword(current, next);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setSaving(false);
    }
  }

  return { current, setCurrent, next, setNext, repeat, setRepeat, error, saving, canSave, tooShort, mismatch, online, save };
}
