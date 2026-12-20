import { type SubmitEvent, useState } from "react";
import { type Claim, type Handler, postJson } from "./api";
import { money } from "./format";

export function SignOff({
  claim,
  handlers,
  onSignedOff,
}: Readonly<{
  claim: Claim;
  handlers: Handler[];
  onSignedOff: (claim: Claim) => void;
}>) {
  const [handlerId, setHandlerId] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const payout = money(claim.payout ?? 0);

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSending(true);
    postJson<Claim>(`/api/claims/${claim.claim_id}/sign-off`, {
      handler_id: handlerId,
    }).then(onSignedOff, (reason: unknown) => {
      setError(String(reason));
      setSending(false);
    });
  };

  return (
    <section className="panel" aria-label="Sign-off">
      <h2>Sign-off</h2>
      <p>
        The payout of {payout} is over the approval limit, so the payment waits
        until a handler signs it off.
      </p>
      <form className="sign-off" onSubmit={submit}>
        <label htmlFor="handler">Handler</label>
        <select
          id="handler"
          value={handlerId}
          onChange={(event) => {
            setHandlerId(event.target.value);
          }}
        >
          <option value="">Choose a handler</option>
          {handlers
            .filter((handler) => handler.can_approve_over_limit)
            .map((handler) => (
              <option key={handler.handler_id} value={handler.handler_id}>
                {handler.name}, {handler.role}
              </option>
            ))}
        </select>
        <button type="submit" disabled={!handlerId || sending}>
          Sign off and pay {payout}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
