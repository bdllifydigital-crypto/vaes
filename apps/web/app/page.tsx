'use client';

import { LoginGate } from '../components/LoginGate';
import { Chat } from '../components/Chat';

export default function Page() {
  return <LoginGate>{(user) => <Chat user={user} />}</LoginGate>;
}
