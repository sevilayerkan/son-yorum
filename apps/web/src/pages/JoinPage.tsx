import { useState, type SubmitEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useGame } from '../game/GameContext';
import { FormFrame } from '../site/FormFrame';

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
    <FormFrame title="Masaya katıl">
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold" htmlFor="nickname">
          Takma ad
          <input
            id="nickname"
            className="field"
            value={nickname}
            maxLength={32}
            required
            onChange={(event) => {
              setNickname(event.target.value);
            }}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold" htmlFor="code">
          Oda kodu
          <input
            id="code"
            className="field uppercase"
            value={code}
            maxLength={6}
            required
            onChange={(event) => {
              setCode(event.target.value);
            }}
          />
        </label>
        {notice ? <p className="text-sm text-warning">{notice}</p> : null}
        <button className="btn-primary" type="submit" disabled={pending}>
          {pending ? 'Katılıyor…' : 'Katıl'}
        </button>
      </form>
    </FormFrame>
  );
}
