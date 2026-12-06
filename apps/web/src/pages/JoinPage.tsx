import { useState, type SubmitEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useGame } from '../game/GameContext';

export function JoinPage() {
  const { joinRoom, notice, clearNotice } = useGame();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [code, setCode] = useState(params.get('code') ?? '');
  const [nickname, setNickname] = useState('');
  const [pending, setPending] = useState(false);

  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    clearNotice();
    setPending(true);
    void joinRoom(code, nickname).then((session) => {
      setPending(false);
      if (session) void navigate(`/room/${session.roomCode}`);
    });
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6">
      <Link to="/" className="text-sm text-neutral-400">
        ← Ana sayfa
      </Link>
      <h1 className="text-3xl font-bold">Odaya katıl</h1>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label className="text-sm text-neutral-300" htmlFor="code">
          Oda kodu
        </label>
        <input
          id="code"
          className="field uppercase"
          value={code}
          maxLength={6}
          required
          onChange={(e) => {
            setCode(e.target.value);
          }}
        />
        <label className="text-sm text-neutral-300" htmlFor="nickname">
          Takma ad
        </label>
        <input
          id="nickname"
          className="field"
          value={nickname}
          maxLength={32}
          required
          onChange={(e) => {
            setNickname(e.target.value);
          }}
        />
        {notice ? <p className="text-sm text-red-300">{notice}</p> : null}
        <button className="btn-primary" type="submit" disabled={pending}>
          {pending ? 'Katılıyor…' : 'Katıl'}
        </button>
      </form>
    </main>
  );
}
