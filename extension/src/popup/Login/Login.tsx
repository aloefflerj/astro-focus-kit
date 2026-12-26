import { useState } from 'react';
import star from '@src/assets/img/star.svg';
import { Card } from '@src/components/Card/Card';
import { Option } from '@src/components/Card/Option';
import { useKeyDown } from '@src/hooks/useKeyDown';
import { askWorker, openWebApp } from '../worker';
import styles from './Login.module.scss';

const errorMessages = {
  'invalid-credentials': 'Invalid email or password',
  network: 'Could not connect. Try again.',
  unknown: 'Something went wrong. Try again.',
};

export const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { handleOnEnter } = useKeyDown();

  const handleLogin = async () => {
    if (loading) return;
    setLoading(true);
    const response = await askWorker({ type: 'sign-in', email, password });
    setLoading(false);
    if (response.ok) openWebApp('/tasks');
    else alert(errorMessages[response.error]);
  };

  return (
    <div className={styles.login}>
      <Card type="logoLogin">
        <img src={star} alt="astro-focus-kit-logo" />
        <h1>ASTRO FOCUS KIT</h1>
        <img src={star} alt="astro-focus-kit-logo" />
      </Card>
      <div className={styles.form}>
        <input
          type="text"
          value={email}
          placeholder="Type your email"
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => handleOnEnter(e, handleLogin)}
        />
        <input
          type="password"
          value={password}
          placeholder="Type your password"
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => handleOnEnter(e, handleLogin)}
        />
      </div>
      <button
        onClick={handleLogin}
        className={styles.loginButton}
        disabled={loading}
      >
        <Option type="small" title="LOGIN" />
      </button>
      <button
        onClick={() => openWebApp('/register')}
        className={styles.registerLink}
      >
        Create an account
      </button>
    </div>
  );
};
