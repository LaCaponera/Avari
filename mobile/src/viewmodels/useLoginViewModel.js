import { useState } from 'react';
import { useOnline } from '../data/network';
import { useAuth } from '../lib/auth';

export function useLoginViewModel() {
  const { login, expired, lastEmail } = useAuth();
  const online = useOnline();
  const [email, setEmail] = useState(lastEmail || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const canSubmit = Boolean(email.trim() && password) && !loading;

  async function submit() {
    if (!canSubmit) return;
    if (!online) {
      setError('Necesitás conexión para iniciar sesión.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await login(email.trim().toLowerCase(), password);
    } catch (e) {
      setError(e.message);
      setPassword('');
      setLoading(false);
    }
  }

  return { email, setEmail, password, setPassword, error, loading, canSubmit, online, submit, expired };
}
