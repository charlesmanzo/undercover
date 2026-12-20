import { REFRESH_MS, type Status, type Step, useJson } from "./api";

const REFUSED = "Refused: ";

function pretty(reply: string): string {
  if (reply.startsWith(REFUSED)) return reply;
  return JSON.stringify(JSON.parse(reply) as unknown, null, 2);
}

function StepItem({ step }: Readonly<{ step: Step }>) {
  if (step.kind === "message") {
    return (
      <li className="step">
        <span className="step-kind">The agent says</span>
        <p>{step.text}</p>
      </li>
    );
  }
  if (step.kind === "call") {
    return (
      <li className="step">
        <span className="step-kind">The agent calls</span>
        <code>{step.text}</code>
      </li>
    );
  }
  const split = step.text.indexOf(": ");
  const tool = step.text.slice(0, split);
  const reply = step.text.slice(split + 2);
  return (
    <li className="step">
      <details>
        <summary>
          <span className="step-kind">The backend replies to</span>{" "}
          <code>{tool}</code>
          {reply.startsWith(REFUSED) && (
            <>
              {" "}
              <span className="badge refused">Refused</span>
            </>
          )}
        </summary>
        <pre>{pretty(reply)}</pre>
      </details>
    </li>
  );
}

export function Steps({
  claimId,
  status,
}: Readonly<{ claimId: string; status: Status }>) {
  const working = status === "waiting" || status === "in_progress";
  const { data: steps } = useJson<Step[]>(
    `/api/claims/${claimId}/steps`,
    working ? REFRESH_MS : 0,
  );

  return (
    <section className="panel" aria-label="The agent's work">
      <h2>The agent's work</h2>
      {status === "in_progress" && (
        <p className="working">The agent is working on this claim.</p>
      )}
      {steps?.length ? (
        <ol className="steps">
          {steps.map((step) => (
            <StepItem key={step.step_id} step={step} />
          ))}
        </ol>
      ) : (
        <p className="muted">No steps yet.</p>
      )}
    </section>
  );
}
