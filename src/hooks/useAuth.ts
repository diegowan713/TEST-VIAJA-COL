import { useState } from 'react';

interface User {
  email: string;
  role: string;
}

export const useAuth = () => {
  const [user] = useState<User | null>({
    email: 'admin@viajacol.com',
    role: 'admin',
  });

  const signOut = () => {
    console.log('Sign out');
    // In a real app, this would call an API and redirect
  };

  return {
    user,
    signOut,
  };
};
